# Scatman for eight voices

Add `@heywood.dev/experiment-scatman-chimera` to the host's dependencies to mount this experiment at `/experiments/scatman-chimera`.

Run tests with `mise exec -- vp run @heywood.dev/experiment-scatman-chimera#test`.

Render the committed audio and data from the score with `mise exec -- vp run @heywood.dev/experiment-scatman-chimera#render`. The renderer uses Cargo and ffmpeg.
