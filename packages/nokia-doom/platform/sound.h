// The sounder (plan 34 D10): Doom's PC speaker effects as the phone's notes, on one voice.
#ifndef NOKIA_DOOM_SOUND_H
#define NOKIA_DOOM_SOUND_H

#include <stdint.h>

// A PC speaker effect starts, in place of the one playing: `count` tone indices, one per
// 1/140 s, 0 for silence. `samples` must stay readable while the effect plays. Its time runs
// from the next `sound_update`.
void sound_start(const uint8_t *samples, int count);

// Sends what is due at `now_ms` to the host, as one `nokia.notes` cue at most. Once per `update`.
void sound_update(int32_t now_ms);

#endif
