# Experiments

The website lists its experiment dependencies on the Experiments page and the handset. Each
experiment owns its UI, tests and assets and declares its publication date in ISO format (`YYYY-MM-DD`).

| Workspace package                                      | Route                                   |
| ------------------------------------------------------ | --------------------------------------- |
| [Hellotimber website, 2017](hellotimber-website-2017/) | `/experiments/hellotimber-website-2017` |
| [Nokia 3310 emulator](nokia-emulator/)                 | `/experiments/nokia-emulator`           |
| [Scatman for twelve Nokia 3310s](scatman/)             | `/experiments/scatman`                  |
| [Scatman for eight voices](scatman-chimera/)           | `/experiments/scatman-chimera`          |

See the [experiment contract](../packages/experiments/README.md) to add a package.

[Font secret mask](font-secret-mask/) is a standalone prototype with its own toolchain. It patches
an OpenType font to draw known secrets as dots. The workspace excludes it from install, checks and
tests. Its successor is [fontsecret](https://github.com/lachieh/fontsecret).
