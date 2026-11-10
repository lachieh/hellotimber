#ifndef NOKIA_DOOM_STDLIB_H
#define NOKIA_DOOM_STDLIB_H

#include <stddef.h>

void *malloc(size_t size);
void *calloc(size_t count, size_t size);
void *realloc(void *block, size_t size);
void free(void *block);

int abs(int value);
int atoi(const char *text);
long strtol(const char *text, char **end, int base);
unsigned long strtoul(const char *text, char **end, int base);
double atof(const char *text);

// Traps: the session fails, and `debug_log` holds what the engine said first.
_Noreturn void exit(int status);
_Noreturn void abort(void);

char *getenv(const char *name);
int system(const char *command);

#endif
