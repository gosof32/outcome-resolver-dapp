// Read-only smoke test against the live Outcome Resolver contract on
// GenLayer Studionet. Uses the same read helpers as the app. No wallet, no key, no writes.
//   npm run smoke:studionet            (or: node scripts/smoke-read.mjs [contractAddress])
import { createClient } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import {
  readConfig,
  readStats,
  readQuestion,
  readQuestionCount,
} from "../src/lib/resolver.js";

const address = process.argv[2] || process.env.CONTRACT_ADDRESS || "0x6aC14575Df32A0B10Dc1cd321f9792502A6904E8";
const client = createClient({ chain: studionet });

let ok = true;
const fail = (msg) => {
  ok = false;
  console.log(`✗ ${msg}`);
};

const config = await readConfig(client, address);
console.log(
  `config: max ${config.max_questions} questions / ${config.max_questions_per_asker} per asker · ` +
    `create interval ${config.min_create_interval_s}s · question ≤${config.max_question_len} chars · ` +
    `evidence ≤${config.max_evidence_len} chars · url ≤${config.max_url_len} chars · ` +
    `body ≤${config.max_body_bytes} bytes`,
);
if (Number(config.max_questions) !== 500) fail("max_questions mismatch (expected 500)");
if (Number(config.max_questions_per_asker) !== 10) fail("max_questions_per_asker mismatch (expected 10)");
if (Number(config.min_create_interval_s) !== 60) fail("min_create_interval_s mismatch (expected 60)");
if (Number(config.max_question_len) !== 500) fail("max_question_len mismatch (expected 500)");
if (Number(config.max_evidence_len) !== 200) fail("max_evidence_len mismatch (expected 200)");
if (Number(config.max_url_len) !== 300) fail("max_url_len mismatch (expected 300)");

const count = await readQuestionCount(client, address);
console.log(`question_count: ${count}`);
if (Number(count) < 1) fail("expected at least 1 question (demo #1)");

const stats = await readStats(client, address);
console.log(
  `stats: ${stats.questions} questions (${Object.entries(stats.by_status ?? {}).map(([k, v]) => `${k} ${v}`).join(", ")}), ` +
    `${stats.resolves} resolves (${stats.resolves_yes} yes, ${stats.resolves_no} no, ${stats.resolves_undecided} undecided), ` +
    `${stats.expires} expires`,
);
if (Number(stats.questions) < 1) fail("expected at least 1 question in stats");
if (Number(stats.resolves_yes) < 1) fail("expected at least 1 YES resolution (demo #1)");

// Question #1 is the live demo created at deploy time (2026-12-09):
// "Does example.com contain the text 'Example Domain'?" — source
// https://example.com, evidence "Example Domain", deadline 1797418200.
// Resolved the same day: RESOLVED, outcome YES, reason ok.
const q = await readQuestion(client, address, 1);
console.log(
  `q #1: ${q.status} · ${q.outcome} · "${q.question}" · ${q.source_url} · ` +
    `evidence "${q.evidence}" · deadline ${q.deadline} · reason ${q.last_reason} · resolved ${q.resolved_at}`,
);
if (q.status !== "RESOLVED") fail(`q #1 status = ${q.status} (expected RESOLVED)`);
if (q.outcome !== "YES") fail(`q #1 outcome = ${q.outcome} (expected YES)`);
if (q.source_url !== "https://example.com") fail(`q #1 source_url = ${q.source_url}`);
if (q.evidence !== "Example Domain") fail(`q #1 evidence = ${q.evidence}`);
if (Number(q.deadline) !== 1797418200) fail(`q #1 deadline = ${q.deadline} (expected 1797418200)`);
if (q.last_reason !== "ok") fail(`q #1 last_reason = ${q.last_reason} (expected ok)`);
if (q.resolved_at !== "2026-12-09T10:55:35Z") fail(`q #1 resolved_at = ${q.resolved_at} (expected 2026-12-09T10:55:35Z)`);

console.log(ok ? "SMOKE OK" : "SMOKE MISMATCH");
process.exit(ok ? 0 : 1);
