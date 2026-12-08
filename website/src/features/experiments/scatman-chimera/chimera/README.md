# CHIMERA, as carried here

The head renderer and engine facade of [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth)
by Jameson Hodge, copied at commit `186b75a1a8cf22017f68cd8acac8015d29cbf437` (the commit
`tools/chimera-band` renders with). MIT: see `LICENSE`.

The paths under this folder are CHIMERA's own under its `src/`, so the files import each other
unchanged. `website/public/exp/scatman-chimera/chimera.wasm` is its engine built from the same
commit:

```sh
rustup target add wasm32-unknown-unknown   # once
cargo build -p chimera-wasm --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/chimera_wasm.wasm <here>/../../../../public/exp/scatman-chimera/chimera.wasm
```

These files are not ours to restyle: the repo's formatter and linter skip this folder
(`vite.config.ts`). Changes from the originals, each marked `hellotimber:` in the file:

- `wasm/chimera.ts`: `initChimera` needs the wasm's URL or bytes (CHIMERA bundles its own build).
- `ui/mouthWords.ts`: takes `OverlayFn` from `ui/overlay.ts`, a new file holding that one type
  (in CHIMERA it is declared in the 2D view's component, which is not carried over).
