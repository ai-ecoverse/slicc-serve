# slicc-serve

`scserve` on hosts, `serve`/`scserve` in SLICC: publish a directory or a local server through the SLICC serve hub (sliccy-ai). Rust workspace: `crates/serve` (bin), `serve-core` (no host-only deps, builds for `wasm32-wasip1-threads`), `serve-hub` (native: host, relay daemon, hub client). npm `@ai-ecoverse/slicc-serve` and `…-<os>-<arch>`; `bridge/` is the preview bridge's bootstrap, npm `…-bridge`.

No comments in files we write. Guidance only here (≤1000 chars); no CLAUDE.md. Unit tests: gitignored `test/unit/<crate>.rs` under `cfg(all(test, serve_unit))`, 100% diff coverage. Integration tests are the spec (`test/integration/`, the CLI against `fake-hub.mjs`): each behaviour change or fix adds one. README.md is for people: update it when what users see or type changes.

Never contact the real serve hub (`seven.sliccy.ai`) in tests: set `SLICC_SERVE_HUB` to the fake. Never use ports 9222-9229. Don't change the hub's wire contract. Releases: semantic-release on `main`.
