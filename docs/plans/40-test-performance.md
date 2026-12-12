# 40. Test performance

Keep the same golden fixtures, tick resolution, comparisons and test coverage.

- [x] Measure the workspace suite and a repeat run. Separate the workspace import checks
      from the firmware replays so website edits only invalidate the relevant tasks.
- [x] Reduce repeated work on idle phone ticks and read-only menu and standby queries.
      Check that a host update still reaches subscribers.
- [x] Verify cache reuse, including after an unrelated edit, and invalidation on a
      relevant edit. Run `vp check --fix`, `vp run -r test` and `vp run website#build`.

On the development machine, the firmware suite took 330 s before and 120 s after.
The full workspace took 144 s with an empty cache and 1.29 s on repeat. Adding a
failing website test reran the website and import checks, reported the failure and
reused the other 20 results. A separate invalid import failed the root check.
