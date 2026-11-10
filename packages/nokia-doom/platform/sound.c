// The engine's sound interface (its i_sound.c, which the build leaves out) over the phone's
// one-voice sounder (plan 34 D10). Effects are the WAD's PC speaker lumps (DP*): a tone index per
// 1/140 s. An effect becomes `nokia.notes` cues of (hz, ms) pairs. There is no music.
//
// A cue has no rest: every note sounds. So an effect is cut into parts at its rests, and each
// part is its own cue, sent in the tic it is due. A tic is four samples, so a part can be due up
// to three samples before the tic that sends it: that much is taken off its front, and the effect
// ends when it should. A rest shorter than a tic cannot be kept this way; the tone before it is
// held through it, so the effect is not shortened.
#include "sound.h"

#include <stddef.h>

#include "doomgeneric.h"
#include "i_sound.h"
#include "nokia.h"
#include "w_wad.h"
#include "z_zone.h"

// --- samples to notes ------------------------------------------------------------------------

#define SAMPLES_PER_SECOND 140
// The shortest rest that is kept: one tic (35 per second).
#define REST_SAMPLES 4
// More than the longest effect of the WAD has samples (146); a longer one is cut here.
#define MAX_NOTES 1024

// The PC timer's divisor for each tone index (index 0 is silence), as DMX had them and Chocolate
// Doom's i_pcsound.c lists them: the tone is 1 193 181 Hz over the divisor.
#define TIMER_HZ 1193181
static const uint16_t DIVISORS[] = {
    0,    6818, 6628, 6449, 6279, 6087, 5906, 5736, 5575, 5423, 5279, 5120, 4971, 4830, 4697, 4554,
    4435, 4307, 4186, 4058, 3950, 3836, 3728, 3615, 3519, 3418, 3323, 3224, 3131, 3043, 2960, 2875,
    2794, 2711, 2633, 2560, 2485, 2415, 2348, 2281, 2213, 2153, 2089, 2032, 1975, 1918, 1864, 1810,
    1757, 1709, 1659, 1612, 1565, 1521, 1478, 1435, 1395, 1355, 1316, 1280, 1242, 1207, 1173, 1140,
    1107, 1075, 1045, 1015, 986,  959,  931,  905,  879,  854,  829,  806,  783,  760,  739,  718,
    697,  677,  658,  640,  621,  604,  586,  570,  553,  538,  522,  507,  493,  479,  465,  452,
    439,  427,  415,  403,  391,  380,  369,  359,  348,  339,  329,  319,  310,  302,  293,  285,
    276,  269,  261,  253,  246,  239,  232,  226,  219,  213,  207,  201,  195,  190,  184,  179,
};
#define TONES ((int)(sizeof(DIVISORS) / sizeof(DIVISORS[0])))

// The effect playing. `sent` samples of it have gone to the host or were rests. It starts at the
// `sound_update` after `sound_start`: the same call, for an effect the engine starts in a tic.
static const uint8_t *samples;
static int count;
static int sent;
static int fresh;
static int32_t started_ms;

static uint32_t pairs[MAX_NOTES * 2];

// 0: silence.
static uint32_t tone_hz(uint8_t tone) {
  return tone > 0 && tone < TONES ? TIMER_HZ / DIVISORS[tone] : 0;
}

// When sample `index` starts, in ms from the effect's start, to the nearest ms. Notes are
// measured between these, so their lengths add up to the effect's.
static int32_t sample_ms(int index) {
  return (int32_t)(((int64_t)index * 2000 + SAMPLES_PER_SECOND) / (2 * SAMPLES_PER_SECOND));
}

// The samples of silence from `from` on.
static int rest_length(int from) {
  int end = from;
  while (end < count && !tone_hz(samples[end])) end++;
  return end - from;
}

// The notes of the part that starts at sample `from` (a tone): equal neighbours are one note, and
// a rest shorter than a tic belongs to the note before it. Each note goes to `pairs` as its hz
// and the sample it ends at. Returns the note count and, in `end`, the sample the part stops at
// (a kept rest, or the effect's end).
static int part_notes(int from, int *end) {
  int notes = 0;
  int at = from;
  while (at < count) {
    uint32_t hz = tone_hz(samples[at]);
    if (!hz) {
      int rest = rest_length(at);
      if (rest >= REST_SAMPLES || at + rest == count) break;
      at += rest;
    } else if (notes > 0 && pairs[notes * 2 - 2] == hz) {
      at++;
    } else if (notes == MAX_NOTES) {
      at = count;
      break;
    } else {
      pairs[notes++ * 2] = hz;
      at++;
    }
    pairs[notes * 2 - 1] = (uint32_t)at;
  }
  *end = at;
  return notes;
}

void sound_start(const uint8_t *effect, int length) {
  samples = effect;
  count = length;
  sent = 0;
  fresh = 1;
}

void sound_update(int32_t now_ms) {
  if (fresh) started_ms = now_ms;
  fresh = 0;
  // The effect's time in samples, to the nearest: a tic is four of them, and its ms is rounded.
  int now = (int)(((int64_t)(now_ms - started_ms) * SAMPLES_PER_SECOND + 500) / 1000);
  while (sent < count) {
    sent += rest_length(sent);
    if (sent == count || now < sent) return;

    int notes = part_notes(sent, &sent);
    // End samples to lengths in ms, without the samples already past.
    int first = 0;
    int from = now;
    for (int i = 0; i < notes; i++) {
      int end = (int)pairs[i * 2 + 1];
      if (end <= from) {
        first = i + 1;
        continue;
      }
      pairs[i * 2 + 1] = (uint32_t)(sample_ms(end) - sample_ms(from));
      from = end;
    }
    if (first < notes) {
      nokia_notes(pairs + first * 2, notes - first);
      return;
    }
  }
}

// --- the engine's interface ------------------------------------------------------------------

int snd_sfxdevice = SNDDEVICE_PCSPEAKER;
int snd_musicdevice = SNDDEVICE_NONE;

// The engine's channel whose effect has the voice; -1: none.
static int voice = -1;

static int same_name(const char *a, const char *b) {
  while (*a && *a == *b) a++, b++;
  return *a == *b;
}

// DOS Doom never played these on the PC speaker (Chocolate Doom's i_pcsound.c keeps the list):
// the monsters' idle sounds would cut off everything else.
static int never_played(const sfxinfo_t *sfx) {
  static const char *const NAMES[] = {"posact", "bgact", "dmact", "dmpain", "popain", "sawidl"};
  for (size_t i = 0; i < sizeof(NAMES) / sizeof(NAMES[0]); i++) {
    if (same_name(sfx->name, NAMES[i])) return 1;
  }
  return 0;
}

void I_InitSound(boolean use_sfx_prefix) { (void)use_sfx_prefix; }

void I_ShutdownSound(void) {}

// The effect's PC speaker lump: "dp" and its name. -1: the WAD has none.
int I_GetSfxLumpNum(sfxinfo_t *sfx) {
  if (sfx->link) sfx = sfx->link;
  char name[9] = "dp";
  int length = 2;
  for (const char *from = sfx->name; *from && length < 8; from++) name[length++] = *from;
  name[length] = 0;
  return W_CheckNumForName(name);
}

void I_UpdateSound(void) {}

// One volume and no stereo.
void I_UpdateSoundParams(int channel, int vol, int sep) {
  (void)channel;
  (void)vol;
  (void)sep;
}

// One voice: the effect takes it from the one playing. Returns the channel, or -1.
int I_StartSound(sfxinfo_t *sfx, int channel, int vol, int sep) {
  (void)vol;
  (void)sep;
  if (sfx->lumpnum < 0 || never_played(sfx)) return -1;
  // A lump is two zero bytes, its sample count as a little-endian u16, and the samples.
  const uint8_t *lump = W_CacheLumpNum(sfx->lumpnum, PU_STATIC);
  int length = W_LumpLength((unsigned)sfx->lumpnum);
  if (length < 4 || lump[0] || lump[1]) return -1;
  int stated = lump[2] | (lump[3] << 8);
  if (stated > length - 4) return -1;
  sound_start(lump + 4, stated);
  voice = channel;
  return channel;
}

// The host has no way to stop a cue: what it was sent plays out (the longest effect is about a
// second), and the parts not yet sent are dropped.
void I_StopSound(int channel) {
  if (channel != voice) return;
  voice = -1;
  sent = count;
}

boolean I_SoundIsPlaying(int channel) {
  return channel == voice && (fresh || (int32_t)DG_GetTicksMs() - started_ms < sample_ms(count));
}

void I_PrecacheSounds(sfxinfo_t *sounds, int num_sounds) {
  (void)sounds;
  (void)num_sounds;
}

void I_BindSoundVariables(void) {}

// No music (D10).
void I_InitMusic(void) {}
void I_ShutdownMusic(void) {}
void I_SetMusicVolume(int volume) { (void)volume; }
void I_PauseSong(void) {}
void I_ResumeSong(void) {}
void *I_RegisterSong(void *data, int len) {
  (void)data;
  (void)len;
  return NULL;
}
void I_UnRegisterSong(void *handle) { (void)handle; }
void I_PlaySong(void *handle, boolean looping) {
  (void)handle;
  (void)looping;
}
void I_StopSong(void) {}
boolean I_MusicIsPlaying(void) { return false; }
