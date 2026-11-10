// The heads-up display (plan 34 D9): health and ammunition in small digits over the frame.
#ifndef NOKIA_DOOM_HUD_H
#define NOKIA_DOOM_HUD_H

#include <stdint.h>

// No number: a weapon that uses no ammunition.
#define HUD_NONE (-1)

// Draws over the bottom rows of `packed` (84×48 bits, row-major, MSB first, 1 = ink): `health`
// at the left behind a cross and `ammo` at the right, each 0..999 on a cleared patch. With
// `strip`, the whole width of those rows is cleared first. A pure function of its arguments.
void hud_draw(uint8_t *packed, int health, int ammo, int strip);

// The game's frame: the engine's 320×200 `screen` through `palette` as the LCD shows it, by the
// conversion that suits what the engine is showing (lcd.h), with the HUD of the engine's player
// over it. Outside a level there is no HUD; over the automap it takes the whole strip, where
// the engine draws its status bar.
void hud_frame(const uint8_t *screen, const uint8_t *palette, uint8_t *packed);

#endif
