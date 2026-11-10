// Task 2's conversion: each LCD pixel is the mean luminance of its part of the frame, inked where
// that is darker than the frame's own mean. Task 3 replaces the body (tone curve, ordered dither).
#include "lcd.h"

void lcd_convert(const uint8_t *screen, const uint8_t *palette, uint8_t *packed) {
  uint8_t luminance[256];
  for (int i = 0; i < 256; i++) {
    const uint8_t *colour = palette + i * 3;
    luminance[i] = (uint8_t)((colour[0] * 77 + colour[1] * 150 + colour[2] * 29) >> 8);
  }

  static uint8_t means[LCD_WIDTH * LCD_HEIGHT];
  uint32_t total = 0;
  for (int y = 0; y < LCD_HEIGHT; y++) {
    int top = y * LCD_SOURCE_HEIGHT / LCD_HEIGHT;
    int bottom = (y + 1) * LCD_SOURCE_HEIGHT / LCD_HEIGHT;
    for (int x = 0; x < LCD_WIDTH; x++) {
      int left = x * LCD_SOURCE_WIDTH / LCD_WIDTH;
      int right = (x + 1) * LCD_SOURCE_WIDTH / LCD_WIDTH;
      uint32_t sum = 0;
      for (int row = top; row < bottom; row++) {
        const uint8_t *line = screen + row * LCD_SOURCE_WIDTH;
        for (int column = left; column < right; column++) sum += luminance[line[column]];
      }
      uint8_t mean = (uint8_t)(sum / (uint32_t)((bottom - top) * (right - left)));
      means[y * LCD_WIDTH + x] = mean;
      total += mean;
    }
  }

  uint32_t threshold = total / (LCD_WIDTH * LCD_HEIGHT);
  for (int i = 0; i < LCD_PACKED_BYTES; i++) packed[i] = 0;
  for (int i = 0; i < LCD_WIDTH * LCD_HEIGHT; i++) {
    if (means[i] < threshold) packed[i >> 3] |= (uint8_t)(0x80 >> (i & 7));
  }
}
