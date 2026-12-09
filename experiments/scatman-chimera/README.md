# Scatman for eight voices

Add `@hellotimber/experiment-scatman-chimera` to the host's dependencies to mount this experiment at `/experiments/scatman-chimera`.

Run tests with `mise exec -- vp run @hellotimber/experiment-scatman-chimera#test`.

Render the committed audio and data from the score with `mise exec -- vp run @hellotimber/experiment-scatman-chimera#render`. The renderer uses Cargo and ffmpeg.
