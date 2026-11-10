// Key events wait here until the engine's next tic asks for them through DG_GetKey. Task 4 owns
// the table (D8): this is its first part, the keys the engine binds by default.
#include "keys.h"

#include "doomgeneric.h"
#include "doomkeys.h"
#include "nokia.h"

// The engine's key for each game key; 0: not bound yet.
static const unsigned char DOOM_KEYS[NOKIA_KEYS] = {
    [0] = KEY_USE,
    [1] = KEY_STRAFE_L,
    [2] = KEY_UPARROW,
    [3] = KEY_STRAFE_R,
    [4] = KEY_LEFTARROW,
    [5] = KEY_FIRE,
    [6] = KEY_RIGHTARROW,
    [8] = KEY_DOWNARROW,
    [NOKIA_KEY_STAR] = KEY_TAB,
};

// A power of two. Fourteen keys cannot fill it between two tics: the host reports a key's
// down and up once each.
#define QUEUE 64
static struct {
  unsigned char key;
  unsigned char down;
} queue[QUEUE];
static unsigned head, tail;

void keys_event(int key, int down) {
  if (key < 0 || key >= NOKIA_KEYS || !DOOM_KEYS[key] || tail - head == QUEUE) return;
  queue[tail % QUEUE].key = DOOM_KEYS[key];
  queue[tail % QUEUE].down = (unsigned char)down;
  tail++;
}

int DG_GetKey(int *pressed, unsigned char *key) {
  if (head == tail) return 0;
  *pressed = queue[head % QUEUE].down;
  *key = queue[head % QUEUE].key;
  head++;
  return 1;
}
