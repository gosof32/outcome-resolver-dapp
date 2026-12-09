// Reads, formatting, validation and deadline helpers for the
// Outcome Resolver contract (contracts/outcome_resolver.py).
// The UI mirrors the contract's guards so it only offers actions the contract
// will accept. Everything here is pure except the read* helpers, which take
// an already-created genlayer-js client. The contract is the source of truth:
// UI gating (disabled buttons) is a convenience only — the contract reverts
// anything it will not accept.

// ---------- contract constants (keep in sync with outcome_resolver.py)

export const QUESTION_STATUSES = ["OPEN", "RESOLVED", "UNDECIDED", "EXPIRED"];
export const OUTCOMES = ["NONE", "YES", "NO", "UNDECIDED"];
export const MAX_QUESTIONS = 500;
export const MAX_QUESTIONS_PER_ASKER = 10;
export const MIN_CREATE_INTERVAL_S = 60; // one new question per minute per asker
export const MAX_QUESTION_LEN = 500;
export const MAX_EVIDENCE_LEN = 200;
export const MAX_URL_LEN = 300;
export const MAX_BODY_BYTES = 262_144;
export const LIST_PAGE_SIZE = 10; // list_questions caps limit at 50
export const LIST_LIMIT_MAX = 50;

// One-click fill-in for the create form: the demo question the contract was
// deployed with. Same question, source and evidence; the deadline defaults to
// 7 days from now (the deployed demo used deadline 1797418200 and resolved YES).
export const DEMO_EXAMPLE = {
  question: "Does example.com contain the text 'Example Domain'?",
  source_url: "https://example.com",
  evidence: "Example Domain",
};

// ---------- formatting

export function fmtTs(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
}

// Unix seconds (the contract's deadline) -> human-readable local time.
export function fmtUnix(unix) {
  const n = Number(unix);
  if (!Number.isFinite(n)) return "—";
  return new Date(n * 1000).toLocaleString();
}

// Unix seconds -> "in 3 days" / "2 hours ago" / "passed".
export function deadlineRelative(unix, nowMs = Date.now()) {
  const n = Number(unix);
  if (!Number.isFinite(n)) return "";
  const diffS = Math.round(n - nowMs / 1000);
  if (diffS <= 0) return "deadline passed";
  const units = [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1],
  ];
  for (const [name, secs] of units) {
    if (diffS >= secs) {
      const v = Math.floor(diffS / secs);
      return `in ${v} ${name}${v === 1 ? "" : "s"}`;
    }
  }
  return "in a moment";
}

export function shortAddr(a) {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

export function shortHash(h) {
  return h ? `${h.slice(0, 10)}…${h.slice(-8)}` : "";
}

// genlayer-js read results can contain BigInt (u256) and Map values.
// Convert them to plain JSON-safe values before rendering or stringifying.
export function plain(v) {
  if (typeof v === "bigint") return v.toString();
  if (v instanceof Map) return Object.fromEntries([...v.entries()].map(([k, x]) => [k, plain(x)]));
  if (Array.isArray(v)) return v.map(plain);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}

// ---------- deadline conversion (datetime-local input <-> unix seconds)

// "YYYY-MM-DDTHH:mm" from a <input type="datetime-local"> (local time) ->
// unix seconds. Throws on an unparseable value.
export function datetimeLocalToUnix(value) {
  const s = String(value ?? "").trim();
  if (!s) throw new Error("Deadline is required.");
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) throw new Error("Deadline is not a valid date/time.");
  return Math.floor(d.getTime() / 1000);
}

// Unix seconds -> "YYYY-MM-DDTHH:mm" in local time, for prefilling the input.
export function unixToDatetimeLocal(unix) {
  const n = Number(unix);
  if (!Number.isFinite(n)) throw new Error("Deadline must be unix seconds.");
  const d = new Date(n * 1000);
  const pad = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// Default deadline for the create form: 7 days from now, at the current time.
export function defaultDeadlineLocal(nowMs = Date.now()) {
  return unixToDatetimeLocal(Math.floor(nowMs / 1000) + 7 * 86400);
}

// The contract rejects a deadline that is not in the future.
export function validateDeadline(unix, nowUnix = Math.floor(Date.now() / 1000)) {
  const n = Number(unix);
  if (!Number.isInteger(n)) throw new Error("Deadline must be unix seconds.");
  if (n <= nowUnix) throw new Error("Deadline must be in the future.");
  return n;
}

// ---------- text for states and outcomes

export const STATUS_TEXT = {
  OPEN: "Open — can be resolved until the deadline, or expire after it",
  RESOLVED: "Resolved — validators agreed on YES or NO",
  UNDECIDED: "Undecided — the source was unreadable at resolve time; final",
  EXPIRED: "Expired — the deadline passed without a resolution",
};

export const STATUS_TONE = { OPEN: "good", RESOLVED: "good", UNDECIDED: "warn", EXPIRED: "mute" };

export const OUTCOME_TEXT = {
  NONE: "No outcome yet",
  YES: "Yes — the evidence string was found in the source",
  NO: "No — the evidence string was not found in the source",
  UNDECIDED: "Undecided — the source could not be read",
};

export const OUTCOME_TONE = { NONE: "mute", YES: "good", NO: "warn", UNDECIDED: "warn" };

// ---------- reads (client is a genlayer-js client; address is the contract)

export async function readContract(client, address, functionName, args = []) {
  const raw = await client.readContract({ address, functionName, args, stateStatus: "accepted" });
  return plain(raw);
}

export const readStats = (client, address) => readContract(client, address, "get_stats", []);
export const readConfig = (client, address) => readContract(client, address, "get_config", []);
export const readQuestion = (client, address, id) => readContract(client, address, "get_question", [id]);
export const readQuestionCount = (client, address) => readContract(client, address, "question_count", []);
export const listQuestions = (client, address, offset = 0, limit = LIST_PAGE_SIZE) =>
  readContract(client, address, "list_questions", [offset, limit]);
export const questionsOfAsker = (client, address, addr) =>
  readContract(client, address, "questions_of_asker", [addr]);

// The write returns a dict; the receipt's returnValue carries it as a JSON
// string (tx.js stringifies non-string payloads). Parse it back, or null.
export function parseWriteReturn(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// ---------- validation (mirrors the contract's guards — same messages, same
// order, so the UI rejects exactly what the contract would reject)

// The contract's _norm: whitespace collapsed, typographic quotes/dashes/spaces
// folded to ASCII. The evidence is normalized once at creation and stored, so
// the UI shows the canonical form the validators will match against.
const NORM_FOLDS = [
  ["\u2018", "'"], ["\u2019", "'"], ["\u201b", "'"], ["\u2032", "'"],
  ["\u201c", '"'], ["\u201d", '"'],
  ["\u2013", "-"], ["\u2014", "-"], ["\u2011", "-"], ["\u2212", "-"],
  ["\u00a0", " "], ["\u2009", " "], ["\u202f", " "],
  ["\u200b", ""], ["\ufeff", ""],
];

export function normalizeText(raw) {
  let t = String(raw ?? "");
  for (const [a, b] of NORM_FOLDS) t = t.split(a).join(b);
  return t.split(/\s+/).join(" ").trim();
}

const URL_RE = /^https?:\/\/([A-Za-z0-9.-]+)(\/[^\s<>"'\\@#]*)?$/;
const HOST_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function validateQuestionId(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) throw new Error("Question ID must be a whole number of 1 or more.");
  return n;
}

export function validateQuestionText(raw) {
  const s = String(raw ?? "").split(/\s+/).join(" ").trim();
  if (!(s.length >= 1 && s.length <= MAX_QUESTION_LEN)) {
    throw new Error(`Question must be 1-${MAX_QUESTION_LEN} characters.`);
  }
  return s;
}

export function validateSourceUrl(raw) {
  const u = String(raw ?? "").trim();
  if (u.length > MAX_URL_LEN) throw new Error(`Source URL is too long (max ${MAX_URL_LEN}).`);
  const m = URL_RE.exec(u);
  if (!m) throw new Error("Source URL must be a plain http(s) URL.");
  if (!HOST_RE.test(m[1].toLowerCase())) throw new Error("Source URL must use a public host name.");
  return u;
}

export function validateEvidence(raw) {
  const s = normalizeText(raw);
  if (!(s.length >= 1 && s.length <= MAX_EVIDENCE_LEN)) {
    throw new Error(`Evidence must be 1-${MAX_EVIDENCE_LEN} characters.`);
  }
  return s;
}

// Validate the whole create form; returns the cleaned values the contract takes.
// deadlineLocal is the datetime-local input value; it is converted to unix seconds.
export function validateCreateForm(f, nowUnix = Math.floor(Date.now() / 1000)) {
  const question = validateQuestionText(f.question);
  const sourceUrl = validateSourceUrl(f.sourceUrl);
  const evidence = validateEvidence(f.evidence);
  const deadline = validateDeadline(datetimeLocalToUnix(f.deadlineLocal), nowUnix);
  return { question, sourceUrl, evidence, deadline };
}

export function validateAskerAddress(addr) {
  const s = String(addr ?? "").trim();
  if (!ADDRESS_RE.test(s)) throw new Error("Asker must be a 0x address (40 hex characters).");
  return s;
}
