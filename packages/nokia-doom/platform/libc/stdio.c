// Files and formatted output. The one file is the embedded WAD; stdout and stderr are a log.
#include <ctype.h>
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>

#include "libc.h"

// --- files ----------------------------------------------------------------------------------

struct nokia_file {
  const unsigned char *data; // NULL: closed, or a stream
  size_t size;
  size_t at;
};

#define OPEN_FILES 4
static struct nokia_file files[OPEN_FILES];
static struct nokia_file streams[3];

FILE *const stdin = &streams[0];
FILE *const stdout = &streams[1];
FILE *const stderr = &streams[2];

static int is_wad(const char *path) {
  size_t length = strlen(path);
  size_t name = strlen(DOOM_WAD_PATH);
  if (length < name || strcasecmp(path + length - name, DOOM_WAD_PATH)) return 0;
  return length == name || path[length - name - 1] == '/';
}

FILE *fopen(const char *path, const char *mode) {
  if (mode[0] == 'r' && !strchr(mode, '+') && is_wad(path)) {
    for (int i = 0; i < OPEN_FILES; i++) {
      if (files[i].data) continue;
      files[i] = (struct nokia_file){doom_wad, doom_wad_size, 0};
      return &files[i];
    }
  }
  errno = ENOENT;
  return NULL;
}

int fclose(FILE *file) {
  file->data = NULL;
  return 0;
}

size_t fread(void *buffer, size_t size, size_t count, FILE *file) {
  if (!file->data || !size) return 0;
  size_t left = (file->size - file->at) / size;
  if (count > left) count = left;
  memcpy(buffer, file->data + file->at, count * size);
  file->at += count * size;
  return count;
}

int fseek(FILE *file, long offset, int whence) {
  if (!file->data) return -1;
  long base = whence == SEEK_SET ? 0 : whence == SEEK_CUR ? (long)file->at : (long)file->size;
  long to = base + offset;
  if (to < 0 || (size_t)to > file->size) return -1;
  file->at = (size_t)to;
  return 0;
}

long ftell(FILE *file) { return file->data ? (long)file->at : -1; }

int feof(FILE *file) { return !file->data || file->at >= file->size; }

int fflush(FILE *file) {
  (void)file;
  return 0;
}

char *fgets(char *line, int size, FILE *file) {
  if (!file->data || size < 2 || file->at >= file->size) return NULL;
  int length = 0;
  while (length < size - 1 && file->at < file->size) {
    char c = (char)file->data[file->at++];
    line[length++] = c;
    if (c == '\n') break;
  }
  line[length] = 0;
  return line;
}

int remove(const char *path) {
  (void)path;
  return -1;
}

int rename(const char *from, const char *to) {
  (void)from;
  (void)to;
  return -1;
}

int mkdir(const char *path, int mode) {
  (void)path;
  (void)mode;
  return -1;
}

// --- the log --------------------------------------------------------------------------------

#define LOG_BYTES 4096
static char log_text[LOG_BYTES + 1];
static size_t log_length;

static void log_put(char c) {
  if (log_length == LOG_BYTES) {
    // Keep the newest half.
    memmove(log_text, log_text + LOG_BYTES / 2, LOG_BYTES / 2);
    log_length = LOG_BYTES / 2;
  }
  log_text[log_length++] = c;
  log_text[log_length] = 0;
}

const char *libc_log(void) { return log_text; }

static int is_log(FILE *file) { return file == stdout || file == stderr; }

// --- formatted output -----------------------------------------------------------------------

typedef struct {
  char *out; // NULL: the log
  size_t size;
  size_t count;
} sink_t;

static void put(sink_t *sink, char c) {
  if (!sink->out) log_put(c);
  else if (sink->count + 1 < sink->size) sink->out[sink->count] = c;
  sink->count++;
}

static void pad(sink_t *sink, char with, int count) {
  while (count-- > 0) put(sink, with);
}

// `digits` holds the number's digits; `precision` < 0 is none.
static void put_field(sink_t *sink, const char *prefix, const char *digits, int length, int width,
                      int precision, int left, int zero) {
  int zeros = precision > length ? precision - length : 0;
  int prefixed = (int)strlen(prefix);
  int fill = width - prefixed - zeros - length;
  if (zero && precision < 0 && !left) {
    zeros += fill > 0 ? fill : 0;
    fill = 0;
  }
  if (!left) pad(sink, ' ', fill);
  while (*prefix) put(sink, *prefix++);
  pad(sink, '0', zeros);
  for (int i = 0; i < length; i++) put(sink, digits[i]);
  if (left) pad(sink, ' ', fill);
}

static int digits_of(char *end, unsigned long long value, unsigned base, int upper) {
  const char *symbols = upper ? "0123456789ABCDEF" : "0123456789abcdef";
  char *at = end;
  do {
    *--at = symbols[value % base];
    value /= base;
  } while (value);
  return (int)(end - at);
}

static int format(sink_t *sink, const char *format, va_list args) {
  for (const char *at = format; *at; at++) {
    if (*at != '%') {
      put(sink, *at);
      continue;
    }
    int left = 0, zero = 0, plus = 0, width = 0, precision = -1, longs = 0;
    for (at++;; at++) {
      if (*at == '-') left = 1;
      else if (*at == '0') zero = 1;
      else if (*at == '+') plus = 1;
      else if (*at != ' ' && *at != '#') break;
    }
    if (*at == '*') {
      width = va_arg(args, int);
      at++;
    } else {
      for (; isdigit((unsigned char)*at); at++) width = width * 10 + (*at - '0');
    }
    if (*at == '.') {
      precision = 0;
      at++;
      if (*at == '*') {
        precision = va_arg(args, int);
        at++;
      } else {
        for (; isdigit((unsigned char)*at); at++) precision = precision * 10 + (*at - '0');
      }
    }
    for (; *at == 'l' || *at == 'h' || *at == 'z'; at++) {
      if (*at == 'l') longs++;
    }

    char buffer[24];
    char *end = buffer + sizeof(buffer);
    switch (*at) {
      case 'd':
      case 'i': {
        long long value = longs > 1 ? va_arg(args, long long) : va_arg(args, int);
        unsigned long long magnitude = value < 0 ? 0ull - (unsigned long long)value : value;
        int length = digits_of(end, magnitude, 10, 0);
        put_field(sink, value < 0 ? "-" : plus ? "+" : "", end - length, length, width, precision,
                  left, zero);
        break;
      }
      case 'u':
      case 'x':
      case 'X':
      case 'o': {
        unsigned long long value =
            longs > 1 ? va_arg(args, unsigned long long) : va_arg(args, unsigned int);
        unsigned base = *at == 'u' ? 10 : *at == 'o' ? 8 : 16;
        int length = digits_of(end, value, base, *at == 'X');
        put_field(sink, "", end - length, length, width, precision, left, zero);
        break;
      }
      case 'p': {
        int length = digits_of(end, (uintptr_t)va_arg(args, void *), 16, 0);
        put_field(sink, "0x", end - length, length, width, precision, left, zero);
        break;
      }
      case 'c': {
        char c = (char)va_arg(args, int);
        put_field(sink, "", &c, 1, width, -1, left, 0);
        break;
      }
      case 's': {
        const char *text = va_arg(args, const char *);
        if (!text) text = "(null)";
        int length = (int)strlen(text);
        if (precision >= 0 && length > precision) length = precision;
        put_field(sink, "", text, length, width, -1, left, 0);
        break;
      }
      case 'f':
      case 'g':
      case 'e': {
        // Whole part and six decimals: the engine prints floats only into a config it cannot save.
        double value = va_arg(args, double);
        double magnitude = value < 0 ? -value : value;
        unsigned long long whole = (unsigned long long)magnitude;
        unsigned long long parts = (unsigned long long)((magnitude - (double)whole) * 1000000.0);
        int decimals = digits_of(end, parts, 10, 0);
        while (decimals < 6) {
          *(end - ++decimals) = '0';
        }
        *(end - ++decimals) = '.';
        int length = decimals + digits_of(end - decimals, whole, 10, 0);
        put_field(sink, value < 0 ? "-" : "", end - length, length, width, -1, left, zero);
        break;
      }
      case '%':
        put(sink, '%');
        break;
      case 0:
        return (int)sink->count;
      default:
        put(sink, '%');
        put(sink, *at);
    }
  }
  return (int)sink->count;
}

int vsnprintf(char *out, size_t size, const char *text, va_list args) {
  sink_t sink = {out, size, 0};
  int count = format(&sink, text, args);
  if (size) out[sink.count < size ? sink.count : size - 1] = 0;
  return count;
}

int snprintf(char *out, size_t size, const char *text, ...) {
  va_list args;
  va_start(args, text);
  int count = vsnprintf(out, size, text, args);
  va_end(args);
  return count;
}

int sprintf(char *out, const char *text, ...) {
  va_list args;
  va_start(args, text);
  int count = vsnprintf(out, SIZE_MAX / 2, text, args);
  va_end(args);
  return count;
}

int vfprintf(FILE *file, const char *text, va_list args) {
  if (!is_log(file)) return -1;
  sink_t sink = {NULL, 0, 0};
  return format(&sink, text, args);
}

int vprintf(const char *text, va_list args) { return vfprintf(stdout, text, args); }

int fprintf(FILE *file, const char *text, ...) {
  va_list args;
  va_start(args, text);
  int count = vfprintf(file, text, args);
  va_end(args);
  return count;
}

int printf(const char *text, ...) {
  va_list args;
  va_start(args, text);
  int count = vfprintf(stdout, text, args);
  va_end(args);
  return count;
}

int fputc(int character, FILE *file) {
  if (!is_log(file)) return EOF;
  log_put((char)character);
  return character;
}

int putchar(int character) { return fputc(character, stdout); }

int fputs(const char *text, FILE *file) {
  if (!is_log(file)) return EOF;
  while (*text) log_put(*text++);
  return 0;
}

int puts(const char *text) {
  fputs(text, stdout);
  log_put('\n');
  return 0;
}

size_t fwrite(const void *buffer, size_t size, size_t count, FILE *file) {
  if (!is_log(file)) return 0;
  const char *text = buffer;
  for (size_t i = 0; i < size * count; i++) log_put(text[i]);
  return count;
}

// --- formatted input ------------------------------------------------------------------------

int sscanf(const char *text, const char *spec, ...) {
  va_list args;
  va_start(args, spec);
  int assigned = 0;
  for (; *spec; spec++) {
    if (isspace((unsigned char)*spec)) {
      while (isspace((unsigned char)*text)) text++;
      continue;
    }
    if (*spec != '%') {
      if (*text++ != *spec) break;
      continue;
    }
    spec++;
    int base = *spec == 'd' || *spec == 'u' ? 10 : *spec == 'x' ? 16 : *spec == 'o' ? 8 : 0;
    if (!base && *spec != 'i') break;
    char *end;
    long value = strtol(text, &end, base);
    if (end == text) break;
    *va_arg(args, int *) = (int)value;
    text = end;
    assigned++;
  }
  va_end(args);
  return assigned;
}

int fscanf(FILE *file, const char *spec, ...) {
  (void)file;
  (void)spec;
  return EOF;
}
