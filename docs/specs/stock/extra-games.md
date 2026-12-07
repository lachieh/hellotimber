# Extra games (plan 28, not stock)

Nothing on this page is captured firmware ground truth. Extra games are an extension of the
stock phone that a host opts into; the firmware has no such games. The facts here are what
nokia-os does, and which parts of it reuse stock screens that goldens do assert.

## The Games menu

Hosts opt in through `StockPhoneConfig.games`, or add games to a running phone with
`StockPhone.addGames`, which appends them as if they had been given at creation. Extra games appear
after Pairs II in the order supplied. Snake II through Pairs II keep 8-1 through 8-4; extras take 8-5 onward. Settings stays
at 8-6 with zero or one extra game (the first fills the firmware's hidden 8-5), then takes
8-(5+n) for n ≥ 2. Slugs, including `menu/games/settings`, stay unchanged. Without extras the
menu is the stock one and every golden passes unchanged.

## Screens

| Screen                                  | Status                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Splash on Select                        | the stock intro seam (plan 14 D12); the frames and their timing are the game's                                                                                                                                                                                                                |
| Game menu, `Continue`                   | stock rows list; `Continue` heads it while a game is suspended, as Snake II's (plan 23 D10)                                                                                                                                                                                                   |
| Level page                              | Snake II's page generalised (`levelPage`); it draws nine bars at most                                                                                                                                                                                                                         |
| Choice list and `<option>` `selected`   | stock option list and the timeline of Snake II's Mazes notes (`tree/08-games/8-1-3-*`)                                                                                                                                                                                                        |
| Top score note                          | Snake II's timeline (`8-1-4`) with the game's stored score                                                                                                                                                                                                                                    |
| Instructions                            | stock text pages, wrapped by the shell                                                                                                                                                                                                                                                        |
| `Game over!` / `Your score:`, fireworks | the stock game-over screens (plan 23 D13)                                                                                                                                                                                                                                                     |
| The game's own frames                   | **not stock**: the game draws all 84×48 pixels                                                                                                                                                                                                                                                |
| `Game` / `error` note                   | **not stock, composed**: two lines with the information/error icon in the timeline of `Not allowed` (`tree/04-call-register/4-7-1`, ≈2.9 s), then the game menu on New game. No warning tone. Shown when a game throws, breaks a limit or the protocol, or is stopped by a sandbox's watchdog |
| `Game screen` (text description)        | **not stock**: what `describeStockScreen` says of a game's frame                                                                                                                                                                                                                              |

## Behaviour checked against Snake II

- **Keypad tones sound on game keys.** On the real firmware every key during Snake II's play
  beeps at 900 Hz on the tone generator (`sound/game/snake-keys`, asserted: 2, 4 and 8 during
  play and 6, 5 and 1 during the death blink each beep; only the key on the game-over note is
  silent), on a different output from the buzzer the game's own sounds use. SDK games get the same
  beeps from the same sounder. The SDK gives a game no way to ask for silent keys, and the
  firmware gives its games none either; a user turns Keypad tones off.
- **The key that resumes after Continue reaches the game.** Snake II's board stands until a key,
  and that key also steers the snake (`pause-continue*`, plan 23 C8). An SDK game's board and
  session time stand until a game key, which is delivered at the session time the game was
  suspended at.
- **Game sounds and vibration** follow Snake II's gating: Warning tones and Games › Settings ›
  Sounds for sounds, Shakes and Vibrating alert for the vibrator.

## UNVERIFIED and choices

- **The loudness of a game's own notes** is a choice (`GAME_NOTE_VOLUME` 6, the register of
  Snake II's meal); nothing captured says how loud a third-party tune would be.
- **The OK on the Level page** keeps a suspended SDK game; Snake II's captured discard stays
  Snake II's.
- **The sandbox for user games** is verified in Chromium 152 only. Firefox and Safari are
  UNVERIFIED; where the self-test fails, user games are refused and first-party games still run.
- Gameplay replay goldens (`packages/nokia-games/goldens/`) are project snapshots, not evidence
  of Nokia firmware behaviour.
