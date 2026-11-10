// The Wasm ABI v1 of the game SDK (plan 28): the host functions a game may import, and the
// values its exports return. An import the module never calls is not linked in.
#ifndef NOKIA_DOOM_NOKIA_H
#define NOKIA_DOOM_NOKIA_H

#include <stdint.h>

#define NOKIA_IMPORT(name) __attribute__((import_module("nokia"), import_name(#name)))
#define NOKIA_EXPORT(name) __attribute__((export_name(#name)))

NOKIA_IMPORT(random) int32_t nokia_random(void);
// `start.level`: 1..max of the manifest's `level`.
NOKIA_IMPORT(level) int32_t nokia_level(void);
NOKIA_IMPORT(mode) int32_t nokia_mode(void);
// The stored option of the manifest's i-th `choice` item; -1 when there is none.
NOKIA_IMPORT(choice) int32_t nokia_choice(int32_t index);
NOKIA_IMPORT(top_score) int32_t nokia_top_score(void);
NOKIA_IMPORT(load) int32_t nokia_load(void *to, int32_t max);
NOKIA_IMPORT(save) int32_t nokia_save(const void *from, int32_t length);
NOKIA_IMPORT(sound) void nokia_sound(int32_t id);
// `count` pairs of little-endian u32 (hz, ms).
NOKIA_IMPORT(notes) void nokia_notes(const uint32_t *pairs, int32_t count);
NOKIA_IMPORT(vibrate) void nokia_vibrate(int32_t ms);
// -1: no score.
NOKIA_IMPORT(over) void nokia_over(int32_t score);

// What `update`, `key_down` and `key_up` return besides a delay in ms.
#define NOKIA_SLEEP (-1)
// `key_down` and `key_up` only: keep the pending wake.
#define NOKIA_KEEP (-2)
// `draw`: the frame has not changed.
#define NOKIA_UNCHANGED (-1)

// Key codes of `key_down` and `key_up`: 0-9 are the digits.
#define NOKIA_KEY_STAR 10
#define NOKIA_KEY_HASH 11
#define NOKIA_KEY_UP 12
#define NOKIA_KEY_DOWN 13
#define NOKIA_KEYS 14

#endif
