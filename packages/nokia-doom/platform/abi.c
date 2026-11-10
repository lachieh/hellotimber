// The module's side of the Wasm ABI v1 (plan 34 D6): the exports `update`, `key_down`, `key_up`
// and `draw`, and the DG_* functions doomgeneric asks its platform for. A session is one instance
// and one run of the engine, and its only clock is the session time the host passes.
#include <stdint.h>
#include <stdio.h>

#include "d_loop.h"
#include "doomgeneric.h"
#include "doomstat.h"
#include "i_video.h"
#include "keys.h"
#include "lcd.h"
#include "libc/libc.h"
#include "m_menu.h"
#include "nokia.h"
#include "s_sound.h"

// d_main.c declares it nowhere.
void D_Display(void);

#define TICS_PER_SECOND 35
#define DOOM_SKILLS 5
#define EPISODE_MAPS 9

// --- the clock ------------------------------------------------------------------------------

// The session ms of the call in progress: everything the engine knows of time.
static int32_t now_ms;
// Tics run so far. Tic n is due at ceil(n * 1000 / 35) ms, and starting the engine is tic 0.
static int32_t tics_run;

static int32_t tics_due(int32_t ms) {
  return (int32_t)((int64_t)ms * TICS_PER_SECOND / 1000) + 1;
}

static int32_t tic_ms(int32_t tic) {
  return (int32_t)(((int64_t)tic * 1000 + TICS_PER_SECOND - 1) / TICS_PER_SECOND);
}

// --- the frame ------------------------------------------------------------------------------

static uint8_t palette[256 * 3];
static uint8_t packed[LCD_PACKED_BYTES];
// Whether the engine has drawn since `draw` last converted its frame.
static int drawn;

// --- doomgeneric's platform -----------------------------------------------------------------

void DG_Init(void) {}

void DG_DrawFrame(void) {
  if (palette_changed) {
    for (int i = 0; i < 256; i++) {
      palette[i * 3] = (uint8_t)colors[i].r;
      palette[i * 3 + 1] = (uint8_t)colors[i].g;
      palette[i * 3 + 2] = (uint8_t)colors[i].b;
    }
    palette_changed = false;
  }
  drawn = 1;
}

void DG_SleepMs(uint32_t ms) { (void)ms; }

uint32_t DG_GetTicksMs(void) { return (uint32_t)now_ms; }

void DG_SetWindowTitle(const char *title) { (void)title; }

// --- the session ----------------------------------------------------------------------------

// Skill from the game menu's Level, map from its first choice (D7). No title and no menus (D6).
static void start_engine(void) {
  int skill = nokia_level();
  if (skill < 1 || skill > DOOM_SKILLS) skill = 3;
  int map = nokia_choice(0) + 1;
  if (map < 1 || map > EPISODE_MAPS) map = 1;

  static char skill_text[2], map_text[2];
  skill_text[0] = (char)('0' + skill);
  map_text[0] = (char)('0' + map);
  static char *arguments[] = {"doom",   "-iwad", DOOM_WAD_PATH, "-warp",
                              "1",      map_text, "-skill",      skill_text,
                              "-nomusic"};

  // The view at full size with no status bar (D9), and one tic per TryRunTics from the session
  // clock in place of the engine's own timing.
  screenblocks = 11;
  singletics = true;
  // doomgeneric draws once while it starts, and that draw would wait on a clock that cannot
  // move for its screen wipe. `render` draws the first frame instead.
  nodrawers = true;
  doomgeneric_Create((int)(sizeof(arguments) / sizeof(arguments[0])), arguments);
  nodrawers = false;
}

static void run_tic(void) {
  I_StartFrame();
  TryRunTics();
  S_UpdateSounds(players[consoleplayer].mo);
}

static void render(void) {
  // No wipes: a wipe loops on the engine's clock inside one call.
  wipegamestate = gamestate;
  D_Display();
}

// The exports are named for the ABI, the functions apart from the engine's own `key_up` and
// `key_down`.
NOKIA_EXPORT(update) int32_t abi_update(int32_t ms) {
  now_ms = ms;
  if (!tics_run) {
    start_engine();
    tics_run = 1;
  }
  for (int32_t due = tics_due(ms); tics_run < due; tics_run++) run_tic();
  render();
  return tic_ms(tics_run) - ms;
}

NOKIA_EXPORT(key_down) int32_t abi_key_down(int32_t key, int32_t ms) {
  (void)ms;
  keys_event(key, 1);
  return NOKIA_KEEP;
}

NOKIA_EXPORT(key_up) int32_t abi_key_up(int32_t key, int32_t ms) {
  (void)ms;
  keys_event(key, 0);
  return NOKIA_KEEP;
}

NOKIA_EXPORT(draw) int32_t abi_draw(void) {
  if (!drawn) return NOKIA_UNCHANGED;
  drawn = 0;
  lcd_convert((const uint8_t *)DG_ScreenBuffer, palette, packed);
  return (int32_t)(intptr_t)packed;
}

// For tests and scripts: what the engine printed (see libc.h).
NOKIA_EXPORT(debug_log) const char *abi_debug_log(void) { return libc_log(); }
