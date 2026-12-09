# Changelog — Outcome Resolver dApp

## 1.0.0 — 2026-12-09

- Initial release: Vite + React 18 frontend for the Outcome Resolver contract
  (`0x6aC14575Df32A0B10Dc1cd321f9792502A6904E8`, Studionet, deployed 2026-12-09).
- Read-only, no wallet: list questions (paginated), stats, config, question
  detail; demo question #1 (RESOLVED YES) loads by default.
- Wallet writes: ask a question (date/time picker → unix deadline), resolve,
  expire. Buttons gated on OPEN status / deadline as a convenience only; the
  contract is the source of truth.
- Human-readable deadlines, status/outcome badges, tx log with full lifecycle.
- `npm test` (deadline-conversion + validation node tests) and
  `npm run smoke:studionet` (read-only check against the live contract).
- Contract source included verbatim under `contracts/` (sha256-verified).
