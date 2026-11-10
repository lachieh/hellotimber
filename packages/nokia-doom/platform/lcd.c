// The LCD conversion (plan 34 D9). All of it is integer arithmetic on the frame and the palette:
// the same inputs give the same 504 bytes on every machine, and a view that stands still gives a
// frame that stands still.
//
//   1. each palette colour becomes a luminance, lifted where it is coloured and by a tone curve
//      (Doom is dark);
//   2. the 320×200 frame is averaged by area down to 84×48;
//   3. the levels the frame uses are spread over the range (a limited equalisation);
//   4. a texture's grain is smoothed away, short of any edge;
//   5. each pixel is pushed away from the mean of its surroundings, wide (walls against
//      doorways) and narrow (outlines);
//   6. the result becomes one of three tones: ink, a checkerboard, or clear.
//
// Step 6 is an ordered dither with a 2×2 matrix and three levels. A 4×4 matrix with seventeen
// was tried first: at 84×48 its patterns are as large as a monster, and a wall's texture came
// out as noise.
#include "lcd.h"

// --- the constants, tuned by eye on the PNGs of plan 34 Task 3 -----------------------------------

// The tone curve is a blend of the luminance and its square root, in sixteenths of the root.
#define TONE_ROOT 8
// A colour counts as lighter than a grey of its luminance by this many sixteenths of the
// distance between its strongest and weakest channels: monsters, blood, barrels and pickups are
// coloured, and most walls are not.
#define COLOUR_LIFT 6
// Equalisation: no level counts for more than this many times its even share of the frame, and
// the result is this many sixteenths of the equalised value.
#define EQUAL_LIMIT 2
#define EQUAL_SHARE 8
// Smoothing: how far apart two neighbours may be and still be one surface, of VALUE_MAX.
#define SMOOTH_RANGE 300
// The three tones, in sixteenths of the range: ink below, clear from, a checkerboard between.
#define INK_BELOW 4
#define CLEAR_FROM 10
// Local contrast: the half-width of the surroundings in LCD pixels and the push in sixteenths.
#define WIDE_RADIUS 5
#define WIDE_PUSH 16
#define NARROW_RADIUS 1
#define NARROW_PUSH 24
// Line drawings: how far above the ground's tone (palette entry 0, the automap's black) a source
// pixel must be to be part of a line, of 255, in a palette whose tones span 0 to 255. A damage or
// pickup palette lifts the ground and narrows the span, and the threshold follows both.
#define LINE_FROM 48

// Values between the steps carry four more bits than a luminance: 0..VALUE_MAX.
#define VALUE_BITS 4
#define VALUE_MAX (255 << VALUE_BITS)

#define PIXELS (LCD_WIDTH * LCD_HEIGHT)

static uint32_t root(uint32_t n) {
  uint32_t r = 0;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
}

// Step 1. 0 and 255 stay where they are.
static void tones(const uint8_t *palette, uint8_t *tone) {
  uint8_t curve[256];
  for (uint32_t l = 0; l < 256; l++) {
    curve[l] = (uint8_t)((root(l * 255) * TONE_ROOT + l * (16 - TONE_ROOT) + 8) / 16);
  }
  for (int i = 0; i < 256; i++) {
    const uint8_t *colour = palette + i * 3;
    // The weights sum to 256, so white is 255.
    int32_t luminance = (colour[0] * 77 + colour[1] * 150 + colour[2] * 29) >> 8;
    int32_t most = colour[0] > colour[1] ? colour[0] : colour[1];
    int32_t least = colour[0] < colour[1] ? colour[0] : colour[1];
    if (colour[2] > most) most = colour[2];
    if (colour[2] < least) least = colour[2];
    luminance += (most - least) * COLOUR_LIFT / 16;
    tone[i] = curve[luminance > 255 ? 255 : luminance];
  }
}

// Step 2. A source pixel is LCD_WIDTH × LCD_HEIGHT units and an LCD pixel is
// LCD_SOURCE_WIDTH × LCD_SOURCE_HEIGHT of them, so every weight is a whole number.
static void average(const uint8_t *screen, const uint8_t *tone, uint16_t *value) {
  static uint32_t sums[PIXELS];
  for (int i = 0; i < PIXELS; i++) sums[i] = 0;

  for (int row = 0; row < LCD_SOURCE_HEIGHT; row++) {
    uint32_t line[LCD_WIDTH + 1] = {0};
    const uint8_t *source = screen + row * LCD_SOURCE_WIDTH;
    for (int column = 0; column < LCD_SOURCE_WIDTH; column++) {
      int x = column * LCD_WIDTH / LCD_SOURCE_WIDTH;
      int here = (x + 1) * LCD_SOURCE_WIDTH - column * LCD_WIDTH;
      if (here > LCD_WIDTH) here = LCD_WIDTH;
      uint32_t t = tone[source[column]];
      line[x] += t * (uint32_t)here;
      line[x + 1] += t * (uint32_t)(LCD_WIDTH - here);
    }
    int y = row * LCD_HEIGHT / LCD_SOURCE_HEIGHT;
    int here = (y + 1) * LCD_SOURCE_HEIGHT - row * LCD_HEIGHT;
    if (here > LCD_HEIGHT) here = LCD_HEIGHT;
    uint32_t *upper = sums + y * LCD_WIDTH;
    for (int x = 0; x < LCD_WIDTH; x++) upper[x] += line[x] * (uint32_t)here;
    if (here < LCD_HEIGHT) {
      uint32_t *lower = upper + LCD_WIDTH;
      for (int x = 0; x < LCD_WIDTH; x++) lower[x] += line[x] * (uint32_t)(LCD_HEIGHT - here);
    }
  }

  const uint32_t area = LCD_SOURCE_WIDTH * LCD_SOURCE_HEIGHT;
  for (int i = 0; i < PIXELS; i++) {
    value[i] = (uint16_t)(((sums[i] << VALUE_BITS) + area / 2) / area);
  }
}

// Step 3. The frame's histogram, with no level counted more than EQUAL_LIMIT times its even
// share, gives a curve that spreads the levels the frame uses over the whole range. Black stays
// black and white stays white.
static void equalise(uint16_t *value) {
  uint32_t histogram[256] = {0};
  for (int i = 0; i < PIXELS; i++) histogram[value[i] >> VALUE_BITS]++;

  const uint32_t limit = PIXELS * EQUAL_LIMIT / 256;
  uint32_t excess = 0;
  for (int i = 0; i < 256; i++) {
    if (histogram[i] > limit) {
      excess += histogram[i] - limit;
      histogram[i] = limit;
    }
  }
  // Counted in halves from here on, so the curve can pass through the middle of each level.
  uint32_t knot[256];
  uint32_t seen = 0;
  for (int i = 0; i < 256; i++) {
    uint32_t count = (histogram[i] * 256 + excess) / 128;
    knot[i] = seen + count / 2;
    seen += count;
  }
  const uint32_t first = knot[0], span = knot[255] - knot[0];
  for (int i = 0; i < 256; i++) knot[i] = (knot[i] - first) * VALUE_MAX / span;

  for (int i = 0; i < PIXELS; i++) {
    uint32_t v = value[i], level = v >> VALUE_BITS, part = v & ((1 << VALUE_BITS) - 1);
    uint32_t equal = knot[level];
    if (part) equal += (knot[level + 1] - knot[level]) * part >> VALUE_BITS;
    value[i] = (uint16_t)((equal * EQUAL_SHARE + v * (16 - EQUAL_SHARE)) / 16);
  }
}

// Step 4. Each pixel becomes the mean of those of its eight neighbours and itself that are within
// SMOOTH_RANGE of it, which flattens a surface and leaves an edge where it is.
static void smooth(const uint16_t *value, uint16_t *out) {
  for (int y = 0; y < LCD_HEIGHT; y++) {
    for (int x = 0; x < LCD_WIDTH; x++) {
      int32_t centre = value[y * LCD_WIDTH + x], sum = 0, count = 0;
      for (int ny = y - 1; ny <= y + 1; ny++) {
        if (ny < 0 || ny >= LCD_HEIGHT) continue;
        for (int nx = x - 1; nx <= x + 1; nx++) {
          if (nx < 0 || nx >= LCD_WIDTH) continue;
          int32_t near = value[ny * LCD_WIDTH + nx];
          if (near - centre > SMOOTH_RANGE || centre - near > SMOOTH_RANGE) continue;
          sum += near;
          count++;
        }
      }
      out[y * LCD_WIDTH + x] = (uint16_t)(sum / count);
    }
  }
}

// Step 5. The surroundings are a box, cut off at the frame's edges, from a summed-area table.
static uint32_t table[(LCD_HEIGHT + 1) * (LCD_WIDTH + 1)];

static int32_t surroundings(int x, int y, int radius) {
  int left = x - radius < 0 ? 0 : x - radius;
  int top = y - radius < 0 ? 0 : y - radius;
  int right = x + radius + 1 > LCD_WIDTH ? LCD_WIDTH : x + radius + 1;
  int bottom = y + radius + 1 > LCD_HEIGHT ? LCD_HEIGHT : y + radius + 1;
  const int stride = LCD_WIDTH + 1;
  uint32_t sum = table[bottom * stride + right] - table[top * stride + right] -
                 table[bottom * stride + left] + table[top * stride + left];
  return (int32_t)(sum / (uint32_t)((right - left) * (bottom - top)));
}

static void contrast(const uint16_t *value, uint16_t *out) {
  const int stride = LCD_WIDTH + 1;
  for (int x = 0; x <= LCD_WIDTH; x++) table[x] = 0;
  for (int y = 0; y < LCD_HEIGHT; y++) {
    uint32_t line = 0;
    table[(y + 1) * stride] = 0;
    for (int x = 0; x < LCD_WIDTH; x++) {
      line += value[y * LCD_WIDTH + x];
      table[(y + 1) * stride + x + 1] = table[y * stride + x + 1] + line;
    }
  }
  for (int y = 0; y < LCD_HEIGHT; y++) {
    for (int x = 0; x < LCD_WIDTH; x++) {
      int32_t v = value[y * LCD_WIDTH + x];
      int32_t pushed = v + (v - surroundings(x, y, WIDE_RADIUS)) * WIDE_PUSH / 16 +
                       (v - surroundings(x, y, NARROW_RADIUS)) * NARROW_PUSH / 16;
      out[y * LCD_WIDTH + x] = (uint16_t)(pushed < 0 ? 0 : pushed > VALUE_MAX ? VALUE_MAX : pushed);
    }
  }
}

void lcd_convert(const uint8_t *screen, const uint8_t *palette, uint8_t *packed) {
  static uint16_t averaged[PIXELS], value[PIXELS];
  uint8_t tone[256];
  tones(palette, tone);
  average(screen, tone, averaged);
  equalise(averaged);
  smooth(averaged, value);
  contrast(value, averaged);

  for (int i = 0; i < LCD_PACKED_BYTES; i++) packed[i] = 0;
  for (int y = 0; y < LCD_HEIGHT; y++) {
    for (int x = 0; x < LCD_WIDTH; x++) {
      int i = y * LCD_WIDTH + x;
      // Step 6. Black is below every threshold and white above them.
      int v = averaged[i];
      if (v < VALUE_MAX * INK_BELOW / 16 || (v < VALUE_MAX * CLEAR_FROM / 16 && ((x ^ y) & 1))) {
        packed[i >> 3] |= (uint8_t)(0x80 >> (i & 7));
      }
    }
  }
}

void lcd_convert_lines(const uint8_t *screen, const uint8_t *palette, uint8_t *packed) {
  uint8_t tone[256];
  tones(palette, tone);
  int ground = tone[0];
  int span = 0;
  for (int i = 0; i < 256; i++) {
    if (tone[i] - ground > span) span = tone[i] - ground;
  }
  for (int i = 0; i < LCD_PACKED_BYTES; i++) packed[i] = 0;
  for (int y = 0; y < LCD_HEIGHT; y++) {
    int top = y * LCD_SOURCE_HEIGHT / LCD_HEIGHT;
    int bottom = (y + 1) * LCD_SOURCE_HEIGHT / LCD_HEIGHT;
    if (bottom > LCD_LINES_HEIGHT) bottom = LCD_LINES_HEIGHT;
    for (int x = 0; x < LCD_WIDTH; x++) {
      int left = x * LCD_SOURCE_WIDTH / LCD_WIDTH;
      int right = (x + 1) * LCD_SOURCE_WIDTH / LCD_WIDTH;
      int lit = 0;
      for (int row = top; row < bottom && !lit; row++) {
        const uint8_t *line = screen + row * LCD_SOURCE_WIDTH;
        for (int column = left; column < right; column++) {
          int above = tone[line[column]] - ground;
          if (above > 0 && above * 255 >= LINE_FROM * span) lit = 1;
        }
      }
      int i = y * LCD_WIDTH + x;
      if (lit) packed[i >> 3] |= (uint8_t)(0x80 >> (i & 7));
    }
  }
}
