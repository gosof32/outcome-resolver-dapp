// Node tests for the deadline-conversion and validation helpers in
// src/lib/resolver.js. Pure functions only — no network, no wallet, no deps.
//   npm test            (or: node scripts/test-deadline.mjs)
import {
  datetimeLocalToUnix,
  unixToDatetimeLocal,
  defaultDeadlineLocal,
  validateDeadline,
  normalizeText,
  validateCreateForm,
  fmtUnix,
} from "../src/lib/resolver.js";

let passed = 0;
let failed = 0;
const check = (name, cond) => {
  if (cond) {
    passed += 1;
    console.log(`ok - ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL - ${name}`);
  }
};
const throws = (name, fn) => {
  try {
    fn();
    check(name, false);
  } catch {
    check(name, true);
  }
};

// --- datetime-local <-> unix seconds (round-trips are timezone-safe: both
// directions use the local timezone, exactly like the browser input)

check(
  "round-trip 1797418200 (demo deadline 2026-12-16 10:50)",
  datetimeLocalToUnix(unixToDatetimeLocal(1797418200)) === 1797418200,
);
check(
  "round-trip 1700000040 (minute-aligned)",
  datetimeLocalToUnix(unixToDatetimeLocal(1700000040)) === 1700000040,
);
check(
  "unixToDatetimeLocal(1797418200) is a datetime-local string",
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(unixToDatetimeLocal(1797418200)),
);
check(
  "datetimeLocalToUnix parses '2026-12-16T10:50' to a minute-aligned unix value",
  datetimeLocalToUnix("2026-12-16T10:50") % 60 === 0,
);
throws("datetimeLocalToUnix('') throws", () => datetimeLocalToUnix(""));
throws("datetimeLocalToUnix('not-a-date') throws", () => datetimeLocalToUnix("not-a-date"));
throws("datetimeLocalToUnix(null) throws", () => datetimeLocalToUnix(null));

// --- validateDeadline (fixed nowUnix so the test is deterministic)

check(
  "validateDeadline accepts a future deadline",
  validateDeadline(1797418200, 1797418000) === 1797418200,
);
throws("validateDeadline rejects a past deadline", () => validateDeadline(1797418000, 1797418200));
throws("validateDeadline rejects a deadline equal to now", () => validateDeadline(1797418200, 1797418200));
throws("validateDeadline rejects a non-integer", () => validateDeadline(1797418200.5, 1000));

// --- defaultDeadlineLocal: 7 days out, minute-aligned

check(
  "defaultDeadlineLocal is ~7 days from now",
  (() => {
    const now = Math.floor(Date.now() / 1000);
    const d = datetimeLocalToUnix(defaultDeadlineLocal());
    return d - now >= 7 * 86400 - 120 && d - now <= 7 * 86400 + 60;
  })(),
);

// --- normalizeText (mirrors the contract's _norm)

check(
  "normalizeText folds curly quotes to ASCII",
  normalizeText("\u201cExample Domain\u201d") === '"Example Domain"',
);
check(
  "normalizeText folds en/em dashes to '-' and collapses whitespace",
  normalizeText("a  \u2013  b\u2014c") === "a - b-c",
);
check("normalizeText trims", normalizeText("  hello   world  ") === "hello world");

// --- validateCreateForm

const goodForm = {
  question: "Does example.com contain the text 'Example Domain'?",
  sourceUrl: "https://example.com",
  evidence: "Example Domain",
  deadlineLocal: "2999-01-01T00:00",
};
check(
  "validateCreateForm accepts the demo form",
  (() => {
    const c = validateCreateForm(goodForm, 1797418000);
    return (
      c.question === goodForm.question &&
      c.sourceUrl === "https://example.com" &&
      c.evidence === "Example Domain" &&
      Number.isInteger(c.deadline) &&
      c.deadline > 1797418000
    );
  })(),
);
throws("validateCreateForm rejects a past deadline", () =>
  validateCreateForm({ ...goodForm, deadlineLocal: "2020-01-01T00:00" }, 1797418000),
);
throws("validateCreateForm rejects a non-http(s) URL", () =>
  validateCreateForm({ ...goodForm, sourceUrl: "ftp://example.com" }, 1797418000),
);
throws("validateCreateForm rejects a localhost URL", () =>
  validateCreateForm({ ...goodForm, sourceUrl: "https://localhost/x" }, 1797418000),
);
throws("validateCreateForm rejects an over-long question", () =>
  validateCreateForm({ ...goodForm, question: "x".repeat(501) }, 1797418000),
);
throws("validateCreateForm rejects empty evidence", () =>
  validateCreateForm({ ...goodForm, evidence: "   " }, 1797418000),
);
throws("validateCreateForm rejects over-long evidence", () =>
  validateCreateForm({ ...goodForm, evidence: "x".repeat(201) }, 1797418000),
);
check(
  "validateCreateForm accepts an http URL (contract allows http, unlike PoD)",
  validateCreateForm({ ...goodForm, sourceUrl: "http://example.com" }, 1797418000).sourceUrl === "http://example.com",
);

// --- fmtUnix

check("fmtUnix(1797418200) mentions 2026", fmtUnix(1797418200).includes("2026"));
check("fmtUnix of garbage returns a dash", fmtUnix("nope") === "—");

console.log(`\n${passed} passed, ${failed} failed`);
console.log(failed === 0 ? "TEST OK" : "TEST FAILED");
process.exit(failed === 0 ? 0 : 1);
