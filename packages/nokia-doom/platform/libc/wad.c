// The shareware WAD as a data segment (plan 34 D3). The build script verifies the file and puts
// its directory on the embed path.
#include "libc.h"

const unsigned char doom_wad[] = {
#embed "doom1.wad"
};
const size_t doom_wad_size = sizeof(doom_wad);
