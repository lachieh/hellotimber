// Key events wait here until the engine's next tic asks for them through DG_GetKey. Keys are
// held: the engine sees each key-down and key-up as the host reports it (plan 34 D8).
#include "keys.h"

#include "doomgeneric.h"
#include "doomkeys.h"
#include "m_controls.h"
#include "nokia.h"

// Engine keys the game binds nothing else to.
#define KEY_PREVIOUS_WEAPON KEY_PGUP
#define KEY_NEXT_WEAPON KEY_PGDN

// The engine's key for each game key; 0: no key (7 and 9).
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
    [NOKIA_KEY_HASH] = KEY_NEXT_WEAPON,
    [NOKIA_KEY_UP] = KEY_PREVIOUS_WEAPON,
    [NOKIA_KEY_DOWN] = KEY_NEXT_WEAPON,
};

// A power of two. Fourteen keys cannot fill it between two tics: the host reports a key's
// down and up once each.
#define QUEUE 64
static struct {
  unsigned char key;
  unsigned char down;
} queue[QUEUE];
static unsigned head, tail;
static int locked;
// The engine keys whose key-down the engine read in the tic it is reading now.
static unsigned char down_this_tic[256];

void keys_bind(void) {
  key_prevweapon = KEY_PREVIOUS_WEAPON;
  key_nextweapon = KEY_NEXT_WEAPON;
  // Run is always on: the engine reads a speed button past the joystick's last (its
  // MAX_JOY_BUTTONS, 20) as held.
  joybspeed = 20;
}

void keys_event(int key, int down) {
  if (locked || key < 0 || key >= NOKIA_KEYS || !DOOM_KEYS[key] || tail - head == QUEUE) return;
  queue[tail % QUEUE].key = DOOM_KEYS[key];
  queue[tail % QUEUE].down = (unsigned char)down;
  tail++;
}

void keys_lock(void) {
  locked = 1;
  head = tail;
}

void keys_tic(void) {
  for (unsigned i = 0; i < sizeof(down_this_tic); i++) down_this_tic[i] = 0;
}

// The engine acts on the keys that are down once it has read a tic's events. So a key-up waits
// for the next tic when its key-down came in this one: a tap, however short, is held for a tic.
int DG_GetKey(int *pressed, unsigned char *key) {
  if (head == tail) return 0;
  unsigned char next = queue[head % QUEUE].key;
  int down = queue[head % QUEUE].down;
  if (!down && down_this_tic[next]) return 0;
  if (down) down_this_tic[next] = 1;
  *pressed = down;
  *key = next;
  head++;
  return 1;
}
