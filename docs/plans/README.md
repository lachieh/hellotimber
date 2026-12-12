# Implementation Plans

Each plan is self-contained: an agent assigned a task needs only `AGENTS.md`,
`VISION.md`, the plan file, and (for phone behavior) `docs/specs/nokia-3310.md`.

> **For agentic workers:** execute plans task-by-task (one task = one agent
> assignment). Tasks use checkbox syntax — tick steps as you complete them and commit
> per task. If a plan contradicts the code or a contract in `VISION.md`, stop and
> report; do not improvise.

| #   | Plan                                                                                           | Builds                                                                                                 | Depends on                     | Status                                      |
| --- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------- |
| 01  | [phone-core](./01-phone-core.md)                                                               | `@heywood.dev/phone-core`                                                                              | —                              | done                                        |
| 02  | [phone-screen](./02-phone-screen.md)                                                           | `@heywood.dev/phone-screen`                                                                            | — (types from 01)              | done                                        |
| 03  | [phone-3d](./03-phone-3d.md)                                                                   | `@heywood.dev/phone-3d`                                                                                | —                              | done                                        |
| 04  | [snake](./04-snake.md)                                                                         | Standalone Snake II (removed in plan 36)                                                               | —                              | done                                        |
| 05  | [website shell](./05-website-shell.md)                                                         | routes + router⇄phone bridge                                                                           | 01, 02, 03                     | done                                        |
| 06  | [content & polish](./06-content-polish.md)                                                     | portfolio content, sound, SEO, deploy                                                                  | 05 (04 for Snake menu entry)   | done                                        |
| 07  | [data-driven menu](./07-data-driven-menu.md)                                                   | one menu tree as data; tree-resolved routing (fixes the SIM-services 404 hijack)                       | 01–06                          | done                                        |
| 08  | [messaging](./08-messaging.md)                                                                 | authentic SMS + Chat backed by LLM contacts (claude-haiku-5-5)                                         | 07                             | done                                        |
| 09  | [phone model v2](./09-phone-model-v2.md)                                                       | procedural 3310: per-key backlight, depress, no glTF                                                   | — (see plan header re Task 9)  | done                                        |
| 10  | [phone model v3](./10-phone-model-v3-sourced.md)                                               | sourced CGTrader mesh (17 named key nodes) replaces the procedural model                               | 09                             | done                                        |
| 11  | [object menu model](./11-object-menu-model.md)                                                 | immutable OO menu graph, object applications, working Calculator                                       | 01-10                          | done                                        |
| 12  | [LCD pixel authenticity](./12-lcd-pixel-authenticity.md)                                       | reference standby/menu pixels + visible hierarchical shortcuts                                         | 01-11                          | done                                        |
| 13  | [Nokia OS foundation](./13-nokia-os-foundation.md)                                             | `@heywood.dev/nokia-os`: stock v6.39 firmware, painter and LCD goldens                                 | 01-12                          | done                                        |
| 14  | [menu tree depth](./14-menu-depth-and-stock-widgets.md)                                        | whole v6.39 menu tree incl. game menus; stock widgets; rows window; settings store                     | 13                             | done                                        |
| 15  | [storage and settings](./15-storage-and-settings.md)                                           | host storage port, EEPROM records, security code, boot gates, factory restore                          | 13, 14                         | done                                        |
| 16  | [Tones and sound](./16-tones-and-sound.md)                                                     | sound port, sequencer; keypad, warning, game tones; tone previews (Composer: 27)                       | 13, 14, 15, 23                 | done                                        |
| 17  | [Profiles](./17-profiles.md)                                                                   | Activate, active profile behind Tones, standby name and icon, power-key list, Rename                   | 15, 16 (18 for Rename)         | done                                        |
| 18  | [Messages I: text entry and SMS](./18-messages-and-chat.md)                                    | multi-tap entry, editor/prompts, Welcome note, Write/Send/Save, Inbox/Outbox, network port             | 14, 15                         | done                                        |
| 18b | [Messages II: T9](./18b-t9-predictive-text.md)                                                 | T9 predictive text, open-list English dictionary, Matches, Insert word, user words                     | 18                             | done                                        |
| 18c | [Messages III: Chat and content](./18c-chat-templates-pictures-info-service.md)                | stock T9 Chat, Templates/Smileys, Composer sending, Info topics, Service command editor                | 18, 18b, 19                    | done                                        |
| 18d | [Picture messages, screen saver and card receipt](./18d-pictures-screen-saver-card-receipt.md) | picture folder/gallery, picture send/receipt, screen saver picture and business-card receipt           | 18c                            | closed (known gaps)                         |
| 19  | [Phone book](./19-phone-book.md)                                                               | SIM card port, standby ▼ name list, Search, Add/Edit/Erase, tones, b'card, Speed dials                 | 14, 15, 16, 18                 | done                                        |
| 20  | [Calculator](./20-calculator.md)                                                               | stock calculator: entry, `*` operators, Options, 9-character arithmetic, exchange rate                 | 14, 15, 16                     | done                                        |
| 21  | [Clock and Reminders](./21-clock-and-reminders.md)                                             | clock and date settings, alarm and wake, stopwatch, countdown, reminders; alert seams                  | 14, 15, 16, 18 (17 seams)      | done                                        |
| 22  | [Calls I](./22-call-register-divert-and-dialling.md)                                           | standby number entry, DTMF, calls in and out, call lists, durations, network call port                 | 14, 15, 16, 23 (17-21 seams)   | done                                        |
| 22b | [Calls II: services and costs](./22b-calls-services-and-costs.md)                              | Call divert, Call waiting, SS/USSD at standby, redial, own number, call costs                          | 22                             | done (18 fidelity gaps; rest closed in 22c) |
| 22c | [Call network evidence](./22c-call-network-evidence.md)                                        | Waiting/multi-call lifecycle, redial policy and charging protocol                                      | 22b                            | closed (known gaps)                         |
| 23  | [Games I: Snake II](./23-games-snake-ii.md)                                                    | Snake II gameplay and the scores it writes (menu, widgets: 14)                                         | 14 (15 for persistence)        | done                                        |
| 24  | [Games II](./24-games-space-impact-bantumi-pairs.md)                                           | Space impact (8 levels, seeds, scores) and the shared game seams 24b/24c build on                      | 14, 15, 16, 23                 | paused                                      |
| 24b | Games III: Bantumi                                                                             | Bantumi against the phone (deterministic search), 5-bar Level page, endings                            | 24 (Tasks 1-3)                 | not started                                 |
| 24c | Games IV: Pairs II                                                                             | Time trial and Puzzle: seeded boards, 7-bar Level pages, two top scores                                | 24 (Tasks 1-3)                 | not started                                 |
| 25  | [Keyguard and backlight](./25-keyguard-and-backlight.md)                                       | keyguard, LEDs on the light tick, host lights port, phone-3d keypad light and LCD look                 | 13, 14, 15, 16, 23             | done                                        |
| 26  | [Languages](./26-languages.md)                                                                 | Русский, Български, Українська UI: replayed per-language text, Cyrillic glyphs, multi-tap (T9: 26b)    | 14, 15, 16, 18, 29             | dropped                                     |
| 26b | T9 languages (outlined in plan 26)                                                             | Russian and Bulgarian T9 dictionaries, clean-room per 18b; Bulgarian word list unresolved              | 18b, 26                        | dropped                                     |
| 27  | [Composer](./27-composer.md)                                                                   | Tones › Composer: note editor, Play, Tempo, Save; saved tones as Ringing tones 36-42                   | 16, 18 (17 label seam)         | done                                        |
| 28  | [Game SDK and user games](./28-game-sdk-and-user-games.md)                                     | wake-based game SDK, shell services, 2048, sandboxed user JS/Wasm games, extra games in Games          | 13, 14, 15, 16, 23             | done                                        |
| 30  | [SIM content and SIM services](./30-sim-content-and-sim-services.md)                           | SIM-stored SMS, sender names, SIM services (STK text, lists, calls), IMEI, preload, screen text        | 19, 22 (18c, 21 seams)         | done                                        |
| 31  | [Portfolio on the stock firmware](./31-portfolio-on-stock-firmware.md)                         | the website runs `createStockPhone`: content on the SIM, LLM network port, link calls, stock routes    | 30, 19, 22, 25 (18c, 21 seams) | done                                        |
| 33  | [Dev editorial review](./33-dev-editorial-review.md)                                           | Dev feedback picker review for the Nokia 3310 post                                                     | 32 (Phase 4)                   | done                                        |
| 34  | [Website structure](./34-website-structure.md)                                                 | Website structure by owner; every stylesheet moved to StyleX                                           | 32, 33                         | done                                        |
| 34  | [Doom on the 3310](./34-doom.md)                                                               | the Doom engine and shareware episode as a Wasm game package (GPL, `@heywood.dev/nokia-doom`)          | 28                             | done                                        |
| 35  | [Experiments as packages](./35-experiment-packages.md)                                         | each experiment a workspace package with a typed `createExperimentRoute`; discovered from website deps | 34                             | done                                        |
| 36  | [Workspace ownership](./36-workspace-ownership.md)                                             | Shared UI and SEO, website feature ownership                                                           | 34, 35                         | done                                        |
| 37  | [Live stats](./37-live-stats.md)                                                               | Homepage status ingest, public sources and live spec rows                                              | 36                             | website done (1–5)                          |
| 38  | [Personal inbox](./38-personal-inbox.md)                                                       | Nokia Chat, private mobile inbox and Web Push on heywood.dev                                           | 36                             | in progress                                 |
| 39  | [Static portfolio](./39-static-portfolio.md)                                                   | Cloudflare Pages and self-hosted APIs                                                                  | 37, 38                         | in progress                                 |
| 40  | [Test performance](./40-test-performance.md)                                                   | Workspace test caching and firmware replay performance                                                 | 36                             | done                                        |
| 41  | [PostHog telemetry](./41-telemetry.md)                                                         | Website, API, inbox and workers                                                                        | 38, 39                         | done                                        |

Plans 01–04 are parallel-safe: no shared files, no cross-package imports at runtime
(02 imports types from 01, which exist from 01's first task). Plan 09 is parallel-safe
with 07/08 except its final website task; 08 strictly follows 07.

Plans 14-25 are the follow-ups listed in plan 13 ("Follow-up plans"); their files are written
when they are scheduled. Portfolio integration of `@heywood.dev/nokia-os` is plans 30 (what the
firmware needs so a host supplies content on the SIM) and 31 (the website runs the stock firmware),
in that order.

**Update the Status column** (not started → in progress → done) as part of finishing
a task batch.

**Paused:** plan 24 (Space impact) is on indefinite hold, at least until every other plan is done
(Lachlan, 2026-10-29: too slow for its value). Level 0 is asserted on `main`; the rest is on branch
`t3/p24-space-impact` with resume notes in the plan's "Paused (2026-10-29)" section. Plans 24b and
24c only need plan 24's finished Tasks 1-3, so they can proceed without it.

**Dropped:** plans 26 and 26b (other UI languages and their T9) will not be built; the site is
English only (Lachlan, 2026-10-29). Six goldens stay `pending:26` on purpose: choosing Русский,
Български or Українська in Settings › Language (`tree/06-settings/6-2-1-{3,4,5}.choose` in index 14,
`sound/note/6-2-1-{3,4,5}` in index 16). The menu still lists the stock languages; selecting one is
out of scope.

**Closed as known gaps:** plans 18d and 22c will not be built (Lachlan, 2026-10-30). The emulator
cannot produce their evidence: v6.39 never opens a valid picture folder and picture Save freezes
(18d), and the emulator network keeps one global call state with no waiting SETUP or charging input
(22c). The site does not use these features. Seven goldens stay `pending:18d` (`tree/02-messages/2-4.leaf`
in index 14; `sound/note/2-4`, `5-9-4` and `12-{1,2,5,6}-2-9-4` in index 16) and one stays
`pending:22c` (`calls-services/in-call-ack-second-call` in index 22b). Reopen a plan only with new
capture evidence (a repaired picture directory, or a multi-call network in a build copy).
