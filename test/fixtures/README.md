# Test fixtures

- `models.snapshot.json`, `hardware.snapshot.json`: a frozen copy of `data/` taken on 14 Dec 2026.
- `expected.json`: results for 28 setups (graphics cards, Macs and a CPU-only PC at three context lengths) computed with the **live samedayai.co checker's own code** on that snapshot.

The test suite runs `src/estimator.js` on the same snapshot and requires every fit, quality level, download size, KV cache size, speed, group and AI Power score to match to within floating-point rounding. Because the snapshot is frozen, the tests stay valid when `data/` is refreshed.

If the maths changes on purpose, regenerate `expected.json` from the new reference implementation and explain why in the pull request.
