// What the platform layer needs from the C library beyond the standard headers.
#ifndef NOKIA_DOOM_LIBC_H
#define NOKIA_DOOM_LIBC_H

#include <stddef.h>

// The shareware WAD, embedded byte for byte (wad.c).
extern const unsigned char doom_wad[];
extern const size_t doom_wad_size;
// The path `fopen` answers with the WAD.
#define DOOM_WAD_PATH "doom1.wad"

// The newest text the engine printed, NUL-terminated: its startup lines and, after a trap, the
// `I_Error` message.
const char *libc_log(void);

#endif
