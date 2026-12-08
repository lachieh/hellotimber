# Secret masking for any font

An experiment in adding Obel Mono's "hide known token patterns" feature to existing fonts,
and in what it would take to contribute it to Nerd Fonts or Powerline.

![Cascadia Code, patched](docs/CascadiaCode.png)
![Source Code Pro, patched](docs/SourceCodePro.png)

The text in both images contains the full secrets. The font draws them as dots, and
Cascadia's own ligatures (`==`, `->`) still work. Unpatched, for comparison:
[docs/CascadiaCode-original.png](docs/CascadiaCode-original.png).

```sh
mise install && uv sync
./scripts/build-samples.sh        # downloads two OFL fonts, patches each one twice (always on and opt-in)
uv run pytest                     # 58 tests, shaping with HarfBuzz
uv run python -m secretmask IN.ttf OUT.ttf --always-on --suffix Masked
```

## How Obel Mono does it

Source: the [journal post](https://typographic.systems/journal/a-typeface-that-keeps-a-secret).
I checked the claims against the released font (v1.000, SIL OFL 1.1, no Reserved Font Name)
by decompiling its GSUB table and shaping probe strings with `hb-shape`.

- **It is ordinary OpenType GSUB.** The font has no code. Masking is chained-context
  substitution (lookup type 6), the mechanism that builds ligatures. In _Obel Mono Masked_
  the lookups sit in `ccmp`, which every shaper applies and no app setting turns off. In
  _Obel Mono_ the same lookups sit in `ss01`.
- **Rules only look backwards.** Every rule has a lookahead count of 0, so a glyph depends
  only on what is drawn before it. Text that arrives one character at a time (typing, or a
  streaming LLM) never redraws, and a key never shows briefly before it is hidden.
- **A marker glyph carries state.** Shapers have no memory. The last character of a
  trigger is swapped for an identical-looking copy (`underscore.sec.alnum.lower` after `ghp`),
  and that copy tells later rules that a secret has started and which characters it may
  contain. There are 21 mask glyphs (`secret.mask.alnum`, `.b64url`, `.hex`, `.value` …),
  one per charset, because a mask's continuation rule (`mask @charset' → mask`) has to know
  which charset it is continuing.
- **Rules:** marker + 4 charset chars + `@charset'` → mask; then mask + `@charset'` → mask.
  The first character outside the charset ends the mask.
- **Scale:** 129 lookups, about 200 chained subtables, and backtracks up to 44 glyphs long.
  Its charset classes have 190 glyphs because they include Cyrillic. The post says it covers
  205 prefixes from 82 issuers plus 691 contexts. Neither the rule source nor the data file is
  published.

The probes also showed some of Obel's choices. A prefix followed by four lowercase letters
reads as a word, so `ghp_abcdEFGH` and `ghp_import` stay visible. `PASSWORD=hunter22` is
masked. Lowercase `password=…` is not a trigger. `MYTOKEN=` doesn't fire, because triggers
match only at the start of a word.

I didn't copy anything from Obel. The OFL would allow reuse, but anything derived from its
GSUB would have to stay under the OFL, and the font publishes no data file to take patterns
from. The patterns here come from each issuer's public token-format docs (cited in
`patterns.toml`).

## A: a patcher for any font (`secretmask/`)

`secretmask` uses fontTools. It reads `patterns.toml` and writes a patched copy of a font.

1. **Plan** (`fea.py`, pure): turns the patterns and the font's cmap into new glyph names
   and Adobe feature code. It builds one lookup. Mask rules come before marker rules, so
   nothing inside a masked run can start a new trigger.
2. **Glyphs** (`font.py`): adds a dot glyph per kind and a copy of each trigger's last glyph
   as its marker. It handles `glyf` and `CFF`, static and variable. For variable TTFs it copies
   `gvar` deltas and extends HVAR maps, so markers interpolate exactly like their sources
   (checked at 200, 400 and 700 weight).
3. **Lookups**: feaLib would replace the whole GSUB, so it compiles into a scratch font.
   The new lookup is then **prepended** to the real lookup list, and every existing
   reference is shifted: features, FeatureVariations, and nested lookups inside contextual
   rules. This order matters. Masking runs before the font's own ligatures, contextual
   alternates and stylistic sets, so it sees the characters as typed.
4. **Feature**: `--always-on` puts masking in `ccmp`. By default it goes in the highest
   free `ssNN`, which was `ss18` for Cascadia (it already uses `ss19` and `ss20`).

What the tests prove (`tests/test_masking.py`, HarfBuzz via uharfbuzz, on Cascadia Code
(variable glyf) and Source Code Pro (CFF)):

- 22 masking cases on both fonts, including near-misses.
- **No redraws:** for 322 lines, every prefix draws exactly as the start of the whole line.
  A planted lookahead rule makes this test fail.
- Plain code draws glyph-for-glyph the same as in the original font, with no features and
  with each of the original's 22 (Cascadia) or 34 (Source Code Pro) features turned on alone.
- The opt-in build masks only when its feature is on.
- All four outputs pass the OpenType Sanitizer (OTS, the font checker used by Chrome
  and Firefox).
- The dot is one cell wide.

Things I chose differently from Obel, on purpose:

| Case                         | Obel Mono Masked | here                | Why                                                                                                                                                           |
| ---------------------------- | ---------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ghp_abcdefghXYZ1`           | visible          | `ghp_abcd••••••••`  | A prefix like `ghp_` is a strong signal. With a word filter on prefixes, about 3 % of random GitHub tokens (four lowercase letters first) would show in full. |
| `password=hunter22`          | visible          | `password=hunt••••` | Lowercase names cover query strings and `.ini` files. Passwords often start with a word, so password names never use the word filter.                         |
| `token: Abcd1234zz`          | visible          | `token: Abcd••••••` | Here YAML/TS-style `name: ` is a trigger for key names. `token: string` stays visible through the word filter.                                                |
| `ANTHROPIC_API_KEY=sk-ant-…` | `sk-a•••…`       | `sk-a•••…`          | Same. The first trigger wins, and a prefix inside an active mask can't restart it (see the leak below).                                                       |

Bugs the tests caught while I built this: inside a JWT, `.eyJ` started a new trigger and
revealed four characters of the secret. And `API_KEY='` never fired, because `API_KEY=`
had already turned the `=` into a marker. Both are fixed. Mask rules come first, and context
classes also accept marker copies.

### Limits

Most of these are inherent; the post lists most of the same ones.

- It changes pixels, not text. Copy/paste, files, shell history and anything that reads
  the text still get the secret. A secret that has already been shown should be rotated.
- It works per shaping run. A secret that wraps onto a second line shows on that line. An
  app that splits runs on styling (some terminals split at colour changes) loses the
  context across the split. Terminals that don't shape at all (Alacritty) show everything.
- **AAT fonts on macOS:** CoreText uses a font's `morx` table instead of GSUB when it has
  one. ProFont is the only one in the Nerd Fonts list, and it wouldn't mask in iTerm2 or
  Terminal.app.
- `CFF2` (variable OTF) is not supported yet. A font that lacks a trigger's characters
  skips that trigger, and the tool reports which ones.
- **Naming:** `--suffix` only appends to the name. Fonts with a Reserved Font Name (Source
  Code Pro reserves "Source", and Nerd Fonts renames Cascadia to "Caskaydia") need a full
  rename before you share a modified copy. Using it locally is fine.
- **CoreText** (the macOS engine behind Ghostty, iTerm2 and TextEdit) gives the same
  result as HarfBuzz, checked with `scripts/coretext_check.swift`: the always-on build
  masks with no settings, the private `SMSK` tag masks only when requested, and Cascadia's
  ligatures still work ([render](docs/coretext-smsk.png)). DirectWrite (Windows) is untested.
- DirectWrite (Windows) and iTerm2 are untested.

### Real apps

`scripts/real-apps.sh` installs two builds of static Cascadia Code ("Cascadia Code Masked",
always on; "Cascadia Code SMSK", opt-in under the private `SMSK` tag) and opens apps on
the same sample. Captures use [agent-desktop](https://github.com/vercel-labs/agent-desktop),
which needs macOS Screen Recording and Accessibility permissions.

| App                      | Build                                          | Result                                                                                                                                                           |
| ------------------------ | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ghostty 1.3.1 (CoreText) | SMSK, `font-feature = +SMSK`                   | Masks everything, ligatures intact ([capture](docs/real-ghostty-smsk.png))                                                                                       |
| TextEdit (CoreText)      | Always on, no settings                         | Masks everything ([capture](docs/real-textedit-masked.png))                                                                                                      |
| TextEdit, typing live    | Always on                                      | Typed one key every 200 ms: no frame ever showed more than the four kept characters ([frames](docs/real-textedit-typing.png))                                    |
| VS Code (Chromium)       | SMSK, `editor.fontLigatures: "'SMSK', 'calt'"` | `.env` masks across the colour change between name and value ([capture](docs/real-vscode-env.png)). JSON `"password": "…"` **did not mask** until the fix below. |

Things only the real apps showed:

- **VS Code draws some spaces as U+00A0.** `"password":"…"` masked but `"password": "…"` did
  not. Rules now accept a non-breaking space wherever a trigger has a space, with two new
  test cases ([before and after](docs/real-vscode-nbsp-fix.png)).
- **Inserting before existing text.** Typing a key at the start of a line that already had
  text made the rest of that line part of the open key (`ghp_Q` + `GIT•••_TOKEN…`) until the
  newline arrived. The rules look backwards, so text after the cursor sees the new key
  behind it. Typing at the end of a line, the normal case in a terminal, is unaffected.
- **The accessibility tree has the real text.** agent-desktop's snapshot of TextEdit returned
  every key in full, and TextEdit's spell checker underlined the hidden words. Anything that
  reads text instead of pixels, including AI agents using accessibility APIs, sees the secret.
- **New fonts need an app restart in VS Code.** A running VS Code didn't see a newly installed
  family. For the fix I started a separate instance with its own `--user-data-dir`.

### Every Nerd Fonts family

`scripts/survey.py` took one regular face of each of the 71 families Nerd Fonts patches
(from `src/unpatched-fonts/`) and ran the always-on build through the same checks: the 22
masking cases (compared per character cluster, so ligatures that merge characters don't
count as failures), the no-redraw test on 172 lines, plain code under every original
feature, and OTS. **All 71 pass.** The per-font table is in
[docs/nerd-fonts-survey.md](docs/nerd-fonts-survey.md).

The first run found four bugs in the patcher, all now fixed:

| Font                               | What broke                                                                                                                                         | Fix                                                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 3270                               | Save crashed: the font has vertical metrics (`vmtx`).                                                                                              | New glyphs get vertical metrics too.                                                                                                |
| Hermit                             | Crash: its GSUB has null lists.                                                                                                                    | Fill in empty lists and add `DFLT` and `latn` scripts when missing.                                                                 |
| Liberation Mono                    | No masking at all: its `ccmp` exists, but not in `DFLT` or `latn`.                                                                                 | Attach the feature to every script and language that lacks it.                                                                      |
| Iosevka ×3, Adwaita Mono, Zed Mono | OTS rejected the output. These fonts set the overlap flag on a second point, which run-length encoding hides until something re-encodes the glyph. | Never re-encode glyphs the patcher doesn't own: no bounding-box recalculation, raw byte copies for markers, `maxp` updated by hand. |
| ProFont                            | fontTools can't parse its AAT `morx` table.                                                                                                        | Load only the tables that depend on the glyph count; leave the rest as raw bytes.                                                   |

### Which feature tag

Obel uses `ss01`, which can't become a shared convention for patched fonts:

- 30 of the 71 fonts already use `ss01` for their own alternates (Fira Code, JetBrains
  Mono, Iosevka, Monaspace, Source Code Pro …).
- **Every** tag from `ss01` to `ss20` is taken by at least one font. Eleven fonts use 19 of
  the 20. A free `ssNN` exists in each font, but there's no number that's free in all of them.

There are three options:

- **Private tag (works now).** The spec reserves four uppercase letters as vendor space:
  "Font vendors may use such tags to identify private features. … Interoperability of
  private features is not guaranteed." `--feature SMSK` builds fine and passes OTS.
  HarfBuzz applies it when asked for `SMSK` and ignores lowercase `smsk`, as it should.
  Apps that pass arbitrary tags to HarfBuzz should accept it: CSS
  `font-feature-settings`, VS Code, Ghostty `font-feature`, kitty `font_features`, WezTerm
  `harfbuzz_features`. I haven't tested those.
- **Registered tag (the real standard).** Microsoft takes nominations for new tags. The
  criterion is "a single function that is clearly identified by its tag … distinctly
  different from the functions of currently registered features", which secret masking
  meets. Registration is slow, and apps still have to expose it.
- **Always on (`ccmp`).** Needs no tag, and no app settings. Use it for "Masked" builds.

A stylistic set can carry a display name (the `ssNN` `FeatureParams` point to a `name`
table string such as "Mask secrets"), and some apps show it. A private tag can't carry
one, and `cvNN` can't either in any useful way, because character variants name a glyph
alternate, not a behaviour.

The plan that fits the "make it a standard" goal:

1. Ship a private tag (`SMSK` or similar) plus an always-on build.
2. Ask Typographic Systems to add the same tag to Obel next to `ss01`, so there are two
   independent fonts using it.
3. Nominate a lowercase tag to the Microsoft registry with both fonts as evidence.

## B: contributing upstream

**Powerline is not a good target.** `powerline/fonts` is a collection of fonts that were
already patched; its last push was 2024-03. `powerline/fontpatcher` last moved in
2023-06. Both are only about glyphs.

**Nerd Fonts is the right target** (65k stars, last push 2026-10-17). `font-patcher` is a
FontForge Python script (v4.27.3) that also ships as the `nerdfonts/patcher` Docker image.
I tested three ways to integrate:

1. **Works today, with no upstream change.** `font-patcher` has a `--postprocess SCRIPT`
   hook that runs once per output file. Both orders work:
   - secretmask first, then `font-patcher --mono --powerline --octicons` (in Docker).
     Masking survives FontForge's rewrite, which produced
     `SauceCodeProMaskedNerdFontMonoPlusOcticons`.
   - secretmask on an already-patched `CaskaydiaCoveNerdFontMono`: the icons, the
     ligatures and the masking all work, and the output passes OTS.
2. **Upstream PR, fontTools post-step (recommended).** Add a `--secret-mask` option that
   runs this patcher after `generate()`. There is precedent: `bin/scripts/fpfix.py` is
   already a fontTools post-processor, and `release.yml` and `font-patcher.yml` already run
   `pip install fonttools`. The Docker image doesn't include fontTools (checked), so its
   Dockerfile would need one more `pip install`.
3. **Upstream PR, pure FontForge.** This avoids the new dependency, but it is harder than it
   looks. Use `scripts/fontforge_probe.sh` to reproduce it.
   - `font.mergeFeature(fea)` imports all 200 rules intact once the feature file declares
     each `languagesystem`. Without that declaration, FontForge attaches the feature to `DFLT` only.
   - FontForge **appends** the lookup after the font's own, and its Python API can't move
     it. Pre-creating it with `addLookup` (documented to go first) and then merging made a
     second lookup instead of filling the first.
   - The result: in static Cascadia, the font's `--` ligature runs first and
     `--token Abc12345` is not masked. The fontTools build masks it.
   - A native port would need to build every rule through
     `addLookup` + `addContextualSubtable`. That is doable, but it is a second
     implementation of the rule generator.

What the Nerd Fonts process asks for (`contributing.md`):

- Discuss in an issue before opening a PR.
- Keep PRs small.
- **Flag AI/LLM use** in the PR description and in each commit message that contains
  generated code.
- `font-patcher` has an `--experimental` registry keyed by PR number. It is the natural
  place for an opt-in feature to start.

Questions to put to the maintainers in that first issue:

- **Default tag:** a shared private tag (see "Which feature tag"; no `ssNN` is free in every font) or always-on `ccmp`.
- **Release builds:** whether masking ever ships in their released fonts. That would mean
  another variant across the whole release matrix, so it should probably stay a
  `font-patcher` option only.
- **Pattern data:** who maintains it. Token formats change, and keeping the list current is
  the ongoing cost, more than the code. A rules-only package (fea generator plus
  `patterns.toml`) that both projects consume would keep the list in one place.

## Files

- `patterns.toml`: triggers, charsets and sources.
- `secretmask/`: the patcher (`patterns.py` loader, `fea.py` rule generator, `font.py` font surgery, `__main__.py` CLI).
- `tests/`: HarfBuzz shaping tests.
- `scripts/build-samples.sh`: fetches and patches the sample fonts.
- `scripts/fontforge_probe.sh`: runs the pure-FontForge attempt in the Nerd Fonts image.
- `scripts/real-apps.sh`, `scripts/coretext_check.swift`: real macOS apps and a CoreText check.
- `scripts/fetch-nerd-fonts.sh`, `scripts/survey.py`, `docs/nerd-fonts-survey.md`: the check across all 71 Nerd Fonts families.
- `fonts/`: downloaded and generated fonts (gitignored).
