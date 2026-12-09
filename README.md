# Outcome Resolver — dApp

Anyone can ask a yes/no question about a real-world event and name the public
source that settles it. GenLayer validators fetch the source and apply **one
deterministic rule — no model, no judgement**: evidence string found means YES,
absent means NO, unreadable source means UNDECIDED. This is the frontend for
the Intelligent Contract in
[`gosof32/genlayer-outcome-resolver`](https://github.com/gosof32/genlayer-outcome-resolver)
(contract source included in `contracts/`).

- **Deployed contract (Studionet, chain 61999):**
  [`0x6aC14575Df32A0B10Dc1cd321f9792502A6904E8`](https://explorer-studio.genlayer.com/address/0x6aC14575Df32A0B10Dc1cd321f9792502A6904E8)
  (deployed 2026-12-09 via GenLayer Studio; no constructor args).
- **Demo question #1** is live on that contract: "Does example.com contain the
  text 'Example Domain'?" — source `https://example.com`, evidence
  "Example Domain", deadline 1797418200. Resolved live on 2026-12-09:
  **RESOLVED, outcome YES**, reason `ok`. The app loads it by default — click
  **Demo #1**.

## What it does

- **Read-only, no wallet needed** — list questions (paginated), on-chain stats,
  contract config, and any question's detail. Question #1 (the live demo) loads
  by default.
- **Connect wallet** on Studionet (chain 61999) via any EIP-1193 wallet. The app
  adds / switches the network for you; your key never leaves the wallet.
- **Ask a question** — question text, source URL (public http(s)), evidence
  string, deadline (date/time picker, converted to unix seconds). The form
  validates exactly what the contract validates. One-click **Fill demo example**.
- **Resolve a question** (anyone, `OPEN` only, up to and including the deadline)
  — validators fetch the source and apply the deterministic rule.
- **Expire a question** (anyone, `OPEN` only, after the deadline) — status
  becomes `EXPIRED`, outcome stays `NONE`.
- **Your open questions** and **recent questions** lists (paginated, 10 per page).
- **Human-readable deadlines** (local time + relative "in 3 days" / "deadline
  passed"), status/outcome badges, and a **full transaction lifecycle in the
  log**: signing → submitted → polling → FINALIZED, with the explorer link and
  the contract's return value. A hash alone is never shown as success — success
  means FINALIZED with consensus agreement and a normal execution. Errors
  (including the chain's fee-policy rejection, retried once with estimated fees)
  are shown in full.
- Resolve/Expire buttons are disabled when the question is not `OPEN` (and
  resolve is disabled after the deadline, expire before it). That gating is a
  convenience only — the contract is the source of truth and reverts anything
  it will not accept.

## How the contract resolves a question

`resolve(question_id)` runs validator consensus on the source: the leader fetches
`source_url` and applies the rule (unreadable → UNDECIDED, evidence found →
YES, absent → NO); validators repeat the read and vote yes only if the leader's
result is well formed and its canonical tuple `(outcome, body_sha256, evidence)`
is strictly equal to their own. Agreement is exact equality — no tolerance
anywhere. YES/NO resolves the question (status `RESOLVED`); an unreadable
source settles it as `UNDECIDED` (status `UNDECIDED`, outcome `UNDECIDED`).
`UNDECIDED` agrees regardless of reason, so two validators that both fail (one
gets a 503, the other a timeout) do not block each other.

## Run locally

```sh
npm install
npm run dev        # http://localhost:5173
```

Point the app at your own deployment with `VITE_CONTRACT_ADDRESS` (see `.env.example`).

## Build

```sh
npm run build      # outputs dist/
npm run preview    # serve the production build locally
```

## Tests

```sh
npm test           # node tests: deadline conversion + form validation (no network)
```

## Smoke test (read-only, against the live contract)

```sh
npm run smoke:studionet
```

Reads config, stats, question count and demo question #1 from Studionet and
asserts the known values (RESOLVED / YES, deadline 1797418200). No wallet, no
key, no writes.

## Deploy (Vercel)

The user deploys this repo to Vercel himself (no automated deploys):

1. Push this repo to GitHub (`gosof32/outcome-resolver-dapp`).
2. In Vercel: **Add New → Project → Import** the repo.
3. Framework preset: **Vite**. Build command `npm run build`, output directory `dist`.
4. No environment variables needed (the contract address is hard-wired in
   `src/config.js`; set `VITE_CONTRACT_ADDRESS` only to point at a different deployment).
5. Deploy. The build uses relative paths (`base: "./"`), so it also works on any static
   host.

## Repo layout

```
contracts/outcome_resolver.py              # the contract (verbatim copy, sha256-verified)
public/favicon.svg
scripts/smoke-read.mjs                     # read-only smoke test vs live Studionet contract
scripts/test-deadline.mjs                  # node tests: deadline conversion + validation
src/config.js                              # contract address, Studionet, explorer, repo links
src/main.jsx                               # React entrypoint
src/App.jsx                                # wallet, stats, create form, lookup, lists, tx log
src/components/QuestionCard.jsx            # question detail + resolve/expire
src/components/TxLog.jsx                  # transaction lifecycle log
src/lib/wallet.js                          # connect, Studionet switch, write + finalize
src/lib/tx.js                              # receipt interpretation (FINALIZED + consensus)
src/lib/resolver.js                        # reads, deadline helpers, validation (mirrors the contract)
src/styles.css
```

## Limits, stated honestly

- **The source is asker-chosen and public.** A source the asker controls can say
  anything, so a resolution only means something if the asker and the audience
  accept the source — pick a source you do not control.
- **UNDECIDED is final.** A source that is down when `resolve()` runs ends the
  question, so check the source is reachable before calling resolve().
- **The deadline is a hard cutoff for resolution.** After it, the question can
  only expire.
- **One new question per minute per asker**, at most 10 questions per asker,
  500 questions total.
- **Studionet only, testnet GEN has no value.**
