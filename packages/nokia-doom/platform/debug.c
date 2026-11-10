// Exports for the tests (plan 34 Task 4): what the player and the game are doing, and shortcuts
// to the events a test cannot reach by playing (a death, the end of a map). Each goes through the
// engine's own function for the event, so what follows is the engine's.
#include <stdint.h>

#include "doomstat.h"
#include "g_game.h"
#include "nokia.h"
#include "p_local.h"
#include "sound.h"

// One number about the session; the tests name the indices.
NOKIA_EXPORT(debug_state) int32_t debug_state(int32_t what) {
  const player_t *player = &players[consoleplayer];
  switch (what) {
    case 0:
      return player->mo->x;
    case 1:
      return player->mo->y;
    case 2:
      return (int32_t)player->mo->angle;
    case 3:
      return player->health;
    case 4:
      return player->readyweapon;
    case 5:
      return player->pendingweapon;
    case 6:
      return player->ammo[am_clip];
    case 7:
      return player->usedown;
    case 8:
      return automapactive;
    case 9:
      return gamemap;
    case 10:
      return gameskill;
    case 11:
      return gamestate;
    case 12:
      return player->playerstate;
    case 13:
      return totalkills;
    default:
      return -1;
  }
}

// Hands the player a shotgun, so the weapon keys have a third weapon to tell next from previous.
NOKIA_EXPORT(debug_arm) void debug_arm(void) {
  players[consoleplayer].weaponowned[wp_shotgun] = true;
  players[consoleplayer].ammo[am_shell] = 8;
}

// Damages the player as a monster's hit would.
NOKIA_EXPORT(debug_hurt) void debug_hurt(int32_t damage) {
  P_DamageMobj(players[consoleplayer].mo, NULL, NULL, damage);
}

// Kills every monster of the map, as the player's shots would. Returns how many.
NOKIA_EXPORT(debug_massacre) int32_t debug_massacre(void) {
  mobj_t *player = players[consoleplayer].mo;
  int32_t killed = 0;
  for (thinker_t *thinker = thinkercap.next; thinker != &thinkercap; thinker = thinker->next) {
    if (thinker->function.acp1 != (actionf_p1)P_MobjThinker) continue;
    mobj_t *thing = (mobj_t *)thinker;
    if (!(thing->flags & MF_COUNTKILL) || thing->health <= 0) continue;
    P_DamageMobj(thing, NULL, player, 10000);
    killed++;
  }
  return killed;
}

// Leaves the map as its exit switch (or its secret one) does.
NOKIA_EXPORT(debug_exit) void debug_exit(int32_t secret) {
  if (secret) G_SecretExitLevel();
  else G_ExitLevel();
}

// A buffer a test fills with PC speaker samples, and the effect of `count` of them starting with
// the next `update`.
static uint8_t scratch[512];
NOKIA_EXPORT(debug_scratch) uint8_t *debug_scratch(void) { return scratch; }
NOKIA_EXPORT(debug_sound) void debug_sound(int32_t count) {
  if (count < 0 || count > (int32_t)sizeof(scratch)) return;
  sound_start(scratch, count);
}
