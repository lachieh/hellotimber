// The LCD (plan 34 D9): Doom's frame as the phone's.
#ifndef NOKIA_DOOM_LCD_H
#define NOKIA_DOOM_LCD_H

#include <stdint.h>

#define LCD_SOURCE_WIDTH 320
#define LCD_SOURCE_HEIGHT 200
#define LCD_WIDTH 84
#define LCD_HEIGHT 48
#define LCD_PACKED_BYTES 504

// `screen`: 320×200 palette indices, row-major. `palette`: 256 colours as r, g, b bytes, gamma
// applied. `packed`: 84×48 bits, row-major, MSB first, 1 = ink. A pure function of its inputs.
void lcd_convert(const uint8_t *screen, const uint8_t *palette, uint8_t *packed);

// The rows of the frame a line drawing occupies: the automap's, above its level name.
#define LCD_LINES_HEIGHT 160

// The same for a drawing of light lines on black, the automap: an LCD pixel is ink where any
// source pixel under it is lit, so a line one pixel wide stays whole, as ink on a clear ground.
// Only the top LCD_LINES_HEIGHT rows of `screen` are read; the LCD rows under them stay clear.
void lcd_convert_lines(const uint8_t *screen, const uint8_t *palette, uint8_t *packed);

#endif
