// The C library of the Doom module (plan 34 D4): what the engine uses, over no operating system.
#ifndef NOKIA_DOOM_STDIO_H
#define NOKIA_DOOM_STDIO_H

#include <stdarg.h>
#include <stddef.h>

#define EOF (-1)
#define SEEK_SET 0
#define SEEK_CUR 1
#define SEEK_END 2

typedef struct nokia_file FILE;

extern FILE *const stdin;
extern FILE *const stdout;
extern FILE *const stderr;

// The only file is the embedded WAD, read-only. Every other open, and every write, fails.
FILE *fopen(const char *path, const char *mode);
int fclose(FILE *file);
size_t fread(void *buffer, size_t size, size_t count, FILE *file);
size_t fwrite(const void *buffer, size_t size, size_t count, FILE *file);
int fseek(FILE *file, long offset, int whence);
long ftell(FILE *file);
int feof(FILE *file);
int fflush(FILE *file);
char *fgets(char *line, int size, FILE *file);
int remove(const char *path);
int rename(const char *from, const char *to);

// Output to stdout and stderr goes to the log (`debug_log`), not to a host.
int printf(const char *format, ...) __attribute__((format(printf, 1, 2)));
int fprintf(FILE *file, const char *format, ...) __attribute__((format(printf, 2, 3)));
int vprintf(const char *format, va_list args);
int vfprintf(FILE *file, const char *format, va_list args);
int sprintf(char *out, const char *format, ...) __attribute__((format(printf, 2, 3)));
int snprintf(char *out, size_t size, const char *format, ...)
    __attribute__((format(printf, 3, 4)));
int vsnprintf(char *out, size_t size, const char *format, va_list args);
int puts(const char *text);
int putchar(int character);
int fputs(const char *text, FILE *file);
int fputc(int character, FILE *file);

// Integers only: `%d`, `%i`, `%u`, `%x`, `%o`, with literal text and spaces around them.
int sscanf(const char *text, const char *format, ...);
int fscanf(FILE *file, const char *format, ...);

#endif
