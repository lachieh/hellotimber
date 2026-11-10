// The keypad (plan 34 D8): the host's keys as the engine's.
#ifndef NOKIA_DOOM_KEYS_H
#define NOKIA_DOOM_KEYS_H

// Binds what the engine binds to nothing (the weapon keys) and turns running on. Before the
// engine starts.
void keys_bind(void);

// A game key (the ABI's code) went down or up. The engine reads it at its next tic.
void keys_event(int key, int down);

// The engine is about to read the keys of a tic.
void keys_tic(void);

// From now on no key reaches the engine (the player died, D7).
void keys_lock(void);

#endif
