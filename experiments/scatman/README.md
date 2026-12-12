# Scatman for twelve Nokia 3310s

Add `@heywood.dev/experiment-scatman` to the host's dependencies to mount this experiment at `/experiments/scatman`.

Run tests with `mise exec -- vp run @heywood.dev/experiment-scatman#test`.

Render the committed audio and data from the score with `mise exec -- vp run @heywood.dev/experiment-scatman#render`. The renderer uses Cargo and ffmpeg.
