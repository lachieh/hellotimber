#include "hud.h"

#include "d_items.h"
#include "doomstat.h"
#include "lcd.h"

// 3×5 digits, a row per element, the left pixel in bit 2.
static const uint8_t DIGITS[10][5] = {
    {7, 5, 5, 5, 7}, {2, 6, 2, 2, 7}, {7, 1, 7, 4, 7}, {7, 1, 7, 1, 7}, {5, 5, 7, 1, 1},
    {7, 4, 7, 1, 7}, {7, 4, 7, 5, 7}, {7, 1, 1, 2, 2}, {7, 5, 7, 5, 7}, {7, 5, 7, 1, 7},
};
// The cross before the health.
static const uint8_t CROSS[5] = {0, 2, 7, 2, 0};

#define GLYPH_WIDTH 3
#define GLYPH_HEIGHT 5
// Glyphs are a pixel apart, with a clear pixel all round the patch.
#define ADVANCE (GLYPH_WIDTH + 1)
#define STRIP_HEIGHT (GLYPH_HEIGHT + 2)
#define STRIP_TOP (LCD_HEIGHT - STRIP_HEIGHT)
#define GLYPH_TOP (STRIP_TOP + 1)
#define MAX_GLYPHS 4

static void set(uint8_t *packed, int x, int y, int ink) {
  int i = y * LCD_WIDTH + x;
  uint8_t bit = (uint8_t)(0x80 >> (i & 7));
  if (ink) {
    packed[i >> 3] |= bit;
  } else {
    packed[i >> 3] &= (uint8_t)~bit;
  }
}

static void clear(uint8_t *packed, int left, int right) {
  for (int y = STRIP_TOP; y < LCD_HEIGHT; y++) {
    for (int x = left; x < right; x++) set(packed, x, y, 0);
  }
}

// `glyphs` on a cleared patch whose left edge is `left`.
static void patch(uint8_t *packed, int left, const uint8_t *const *glyphs, int count) {
  clear(packed, left, left + count * ADVANCE + 1);
  for (int g = 0; g < count; g++) {
    for (int row = 0; row < GLYPH_HEIGHT; row++) {
      for (int column = 0; column < GLYPH_WIDTH; column++) {
        if (glyphs[g][row] & (4 >> column)) {
          set(packed, left + 1 + g * ADVANCE + column, GLYPH_TOP + row, 1);
        }
      }
    }
  }
}

// The digits of `number`, clamped to 0..999, after what `glyphs` holds. Returns the new count.
static int digits(const uint8_t **glyphs, int count, int number) {
  if (number < 0) number = 0;
  if (number > 999) number = 999;
  if (number >= 100) glyphs[count++] = DIGITS[number / 100];
  if (number >= 10) glyphs[count++] = DIGITS[number / 10 % 10];
  glyphs[count++] = DIGITS[number % 10];
  return count;
}

void hud_draw(uint8_t *packed, int health, int ammo, int strip) {
  if (strip) clear(packed, 0, LCD_WIDTH);

  const uint8_t *glyphs[MAX_GLYPHS] = {CROSS};
  patch(packed, 0, glyphs, digits(glyphs, 1, health));

  if (ammo != HUD_NONE) {
    int count = digits(glyphs, 0, ammo);
    patch(packed, LCD_WIDTH - count * ADVANCE - 1, glyphs, count);
  }
}

void hud_frame(const uint8_t *screen, const uint8_t *palette, uint8_t *packed) {
  int level = gamestate == GS_LEVEL;
  if (level && automapactive) {
    lcd_convert_lines(screen, palette, packed);
  } else {
    lcd_convert(screen, palette, packed);
  }
  if (!level) return;
  const player_t *player = &players[consoleplayer];
  ammotype_t type = weaponinfo[player->readyweapon].ammo;
  hud_draw(packed, player->health, type == am_noammo ? HUD_NONE : player->ammo[type],
           automapactive);
}
