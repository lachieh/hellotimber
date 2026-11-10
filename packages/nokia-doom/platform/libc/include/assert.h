#ifndef NOKIA_DOOM_ASSERT_H
#define NOKIA_DOOM_ASSERT_H

#define assert(condition) ((condition) ? (void)0 : __builtin_trap())

#endif
