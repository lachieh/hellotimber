// The heap, number parsing and the ways out.
#include <ctype.h>
#include <errno.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

int errno;

// --- heap: first fit over a free list, growing the module's memory from __heap_base ---------

#define PAGE 65536u
#define ALIGNMENT 8u

typedef struct block {
  size_t size; // of the payload
  struct block *next; // while free
} block_t;

#define HEADER ((size_t)ALIGNMENT)

extern unsigned char __heap_base;
static uintptr_t heap_top;
static block_t *free_blocks;

static size_t aligned(size_t size) {
  return (size + ALIGNMENT - 1) & ~(size_t)(ALIGNMENT - 1);
}

static block_t *extend(size_t size) {
  if (!heap_top) heap_top = aligned((uintptr_t)&__heap_base);
  uintptr_t end = heap_top + HEADER + size;
  if (end < heap_top) return NULL;
  uintptr_t have = (uintptr_t)__builtin_wasm_memory_size(0) * PAGE;
  if (end > have) {
    size_t pages = (end - have + PAGE - 1) / PAGE;
    if (__builtin_wasm_memory_grow(0, pages) == (size_t)-1) return NULL;
  }
  block_t *block = (block_t *)heap_top;
  block->size = size;
  heap_top = end;
  return block;
}

void *malloc(size_t size) {
  size = aligned(size ? size : 1);
  for (block_t **link = &free_blocks; *link; link = &(*link)->next) {
    block_t *block = *link;
    if (block->size < size) continue;
    *link = block->next;
    if (block->size >= size + HEADER + ALIGNMENT) {
      block_t *rest = (block_t *)((unsigned char *)block + HEADER + size);
      rest->size = block->size - size - HEADER;
      rest->next = free_blocks;
      free_blocks = rest;
      block->size = size;
    }
    return (unsigned char *)block + HEADER;
  }
  block_t *block = extend(size);
  return block ? (unsigned char *)block + HEADER : NULL;
}

void free(void *pointer) {
  if (!pointer) return;
  block_t *block = (block_t *)((unsigned char *)pointer - HEADER);
  block->next = free_blocks;
  free_blocks = block;
}

void *calloc(size_t count, size_t size) {
  size_t total = count * size;
  if (size && total / size != count) return NULL;
  void *block = malloc(total);
  return block ? memset(block, 0, total) : NULL;
}

void *realloc(void *pointer, size_t size) {
  if (!pointer) return malloc(size);
  block_t *block = (block_t *)((unsigned char *)pointer - HEADER);
  if (block->size >= size) return pointer;
  void *moved = malloc(size);
  if (!moved) return NULL;
  memcpy(moved, pointer, block->size);
  free(pointer);
  return moved;
}

// --- numbers --------------------------------------------------------------------------------

int abs(int value) { return value < 0 ? -value : value; }

static int digit(int c) {
  if (isdigit(c)) return c - '0';
  if (isalpha(c)) return tolower(c) - 'a' + 10;
  return 99;
}

unsigned long strtoul(const char *text, char **end, int base) {
  const char *at = text;
  while (isspace((unsigned char)*at)) at++;
  int negative = *at == '-';
  if (*at == '-' || *at == '+') at++;
  if ((base == 0 || base == 16) && at[0] == '0' && tolower(at[1]) == 'x' && digit(at[2]) < 16) {
    at += 2;
    base = 16;
  } else if (base == 0) {
    base = at[0] == '0' ? 8 : 10;
  }
  unsigned long value = 0;
  const char *first = at;
  for (; digit((unsigned char)*at) < base; at++) value = value * base + digit((unsigned char)*at);
  if (end) *end = (char *)(at == first ? text : at);
  return negative ? -value : value;
}

long strtol(const char *text, char **end, int base) { return (long)strtoul(text, end, base); }

int atoi(const char *text) { return (int)strtol(text, NULL, 10); }

double atof(const char *text) {
  while (isspace((unsigned char)*text)) text++;
  int negative = *text == '-';
  if (*text == '-' || *text == '+') text++;
  double value = 0;
  for (; isdigit((unsigned char)*text); text++) value = value * 10 + (*text - '0');
  if (*text == '.') {
    double scale = 0.1;
    for (text++; isdigit((unsigned char)*text); text++, scale /= 10) value += (*text - '0') * scale;
  }
  return negative ? -value : value;
}

double fabs(double value) { return __builtin_fabs(value); }

// --- the ways out ---------------------------------------------------------------------------

_Noreturn void exit(int status) {
  (void)status;
  __builtin_trap();
}

_Noreturn void abort(void) { __builtin_trap(); }

char *getenv(const char *name) {
  (void)name;
  return NULL;
}

int system(const char *command) {
  (void)command;
  return -1;
}
