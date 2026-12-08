# Experiments

Standalone prototypes that are not part of the website or the workspace packages. Each folder
brings its own toolchain (a `mise.toml`, a lockfile) and is not a pnpm workspace member, so
`vp install`, `vp check` and `vp run -r test` do not touch it.

| Folder                                  | What it is                                                                                                                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`font-secret-mask`](font-secret-mask/) | Patching any OpenType font to draw known secrets (API keys, tokens) as dots. The first prototype, `secretmask`; it continues as [`fontsecret`](https://github.com/lachieh/fontsecret). |
