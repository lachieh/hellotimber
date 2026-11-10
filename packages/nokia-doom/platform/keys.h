// The keypad (plan 34 D8): the host's keys as the engine's.
#ifndef NOKIA_DOOM_KEYS_H
#define NOKIA_DOOM_KEYS_H

// A game key (the ABI's code) went down or up. The engine reads it at its next tic.
void keys_event(int key, int down);

#endif
