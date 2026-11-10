// Exports for the tests and the review script only: `lcd_convert` and `hud_draw` on memory the
// caller fills, and the engine's frame as `lcd_convert` is given it. The game never calls these.
#include <stdint.h>

#include "doomgeneric.h"
#include "hud.h"
#include "i_video.h"
#include "lcd.h"
#include "nokia.h"

static uint8_t screen[LCD_SOURCE_WIDTH * LCD_SOURCE_HEIGHT];
static uint8_t palette[256 * 3];
static uint8_t packed[LCD_PACKED_BYTES];

// 320×200 palette indices to fill.
NOKIA_EXPORT(lcd_test_screen) uint8_t *lcd_test_screen(void) { return screen; }

// 256 r, g, b triples to fill.
NOKIA_EXPORT(lcd_test_palette) uint8_t *lcd_test_palette(void) { return palette; }

// Converts the screen through the palette; returns the 504 packed bytes.
NOKIA_EXPORT(lcd_test_convert) uint8_t *lcd_test_convert(void) {
  lcd_convert(screen, palette, packed);
  return packed;
}

// The same as a line drawing (the automap's conversion).
NOKIA_EXPORT(lcd_test_convert_lines) uint8_t *lcd_test_convert_lines(void) {
  lcd_convert_lines(screen, palette, packed);
  return packed;
}

// Draws the HUD over the last conversion; returns the same 504 bytes.
NOKIA_EXPORT(lcd_test_hud) uint8_t *lcd_test_hud(int32_t health, int32_t ammo, int32_t strip) {
  hud_draw(packed, health, ammo, strip);
  return packed;
}

// Copies the frame the engine last drew, and its palette, into the screen and the palette.
NOKIA_EXPORT(lcd_test_grab) void lcd_test_grab(void) {
  const uint8_t *frame = (const uint8_t *)DG_ScreenBuffer;
  for (int i = 0; i < LCD_SOURCE_WIDTH * LCD_SOURCE_HEIGHT; i++) screen[i] = frame[i];
  for (int i = 0; i < 256; i++) {
    palette[i * 3] = (uint8_t)colors[i].r;
    palette[i * 3 + 1] = (uint8_t)colors[i].g;
    palette[i * 3 + 2] = (uint8_t)colors[i].b;
  }
}

