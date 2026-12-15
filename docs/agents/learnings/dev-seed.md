# dev-seed (`pnpm seed`)

- Rescued from draft PR #55 (`cursor/dev-seed`); only the seed script, library, and tests were ported — live-reload/NFR work from that branch was already on `main`.
- `gaveta new` slugifies titles; seed renames outputs to stable paths listed in `SEED_NOTE_PATHS`.
- Claude adopt fixtures use `href="../.gaveta/theme.css"`; after rename into the vault root, patch to `href=".gaveta/theme.css"`.
- `red-conocimiento.html` intentionally links `[[Roadmap 2026]]` as a pending/ghost edge for demo graph shape.
- Re-seeding remints `gaveta:id` via `gaveta new`; idempotency means stable paths, `validate` passing, and the same `SEED_NOTE_PATHS` — not byte-identical HTML.
- Integration coverage lives in `e2e/seed-dev-vault.test.ts` (spawns the CLI); the unit project’s 10s hook timeout is too tight for `seedDevVault`.