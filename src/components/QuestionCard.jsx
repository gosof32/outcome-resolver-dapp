import { EXPLORER_BASE } from "../config.js";
import {
  fmtUnix,
  fmtTs,
  deadlineRelative,
  shortAddr,
  shortHash,
  STATUS_TEXT,
  STATUS_TONE,
  OUTCOME_TEXT,
  OUTCOME_TONE,
} from "../lib/resolver.js";

// Question detail. Resolve / Expire are disabled unless the question is OPEN
// (and, for resolve, the deadline has not passed; for expire, it has). That
// gating is a convenience only — the contract reverts anything it will not
// accept, so a stale UI can never settle a question the contract would refuse.
export default function QuestionCard({ q, busy, onResolve, onExpire }) {
  if (!q) return null;
  const isOpen = q.status === "OPEN";
  const nowUnix = Math.floor(Date.now() / 1000);
  const deadlinePassed = Number(q.deadline) <= nowUnix;
  const canResolve = isOpen && !deadlinePassed;
  const canExpire = isOpen && deadlinePassed;

  return (
    <div className="card">
      <div className="sub-head">
        <h3>Question #{q.id}</h3>
        <span className={`badge tone-${STATUS_TONE[q.status] ?? "mute"}`}>{q.status}</span>
        <span className={`badge tone-${OUTCOME_TONE[q.outcome] ?? "mute"}`}>{q.outcome}</span>
      </div>
      <p className="sub-state-text">{STATUS_TEXT[q.status] ?? ""}</p>
      <p>
        <strong>{q.question}</strong>
      </p>
      <div className="fields">
        <div>
          <span className="field-label">Source</span>
          <span className="field-value">
            <a href={q.source_url} target="_blank" rel="noreferrer">{q.source_url}</a>
          </span>
        </div>
        <div>
          <span className="field-label">Evidence (canonical)</span>
          <span className="field-value mono">{q.evidence}</span>
        </div>
        <div>
          <span className="field-label">Deadline</span>
          <span className="field-value">
            {fmtUnix(q.deadline)} ({deadlineRelative(q.deadline)}) · <span className="mono">{q.deadline}</span>
          </span>
        </div>
        <div>
          <span className="field-label">Asker</span>
          <span className="field-value mono">{shortAddr(q.asker)} ({q.asker})</span>
        </div>
        <div>
          <span className="field-label">Created</span>
          <span className="field-value">{fmtTs(q.created_at)}</span>
        </div>
        <div>
          <span className="field-label">Resolved</span>
          <span className="field-value">{q.resolved_at ? fmtTs(q.resolved_at) : "—"}</span>
        </div>
        {q.last_reason && (
          <div>
            <span className="field-label">Last resolve reason</span>
            <span className="field-value mono">{q.last_reason}</span>
          </div>
        )}
        {q.last_body_sha256 && (
          <div>
            <span className="field-label">Source body sha256 at resolve</span>
            <span className="field-value mono">{shortHash(q.last_body_sha256)}</span>
          </div>
        )}
      </div>
      <p className="hint">{OUTCOME_TEXT[q.outcome] ?? ""}</p>
      <div className="actions">
        <button
          type="button"
          onClick={() => onResolve(q.id)}
          disabled={busy || !canResolve}
          title={
            !isOpen
              ? `Question is ${q.status} — only OPEN questions can be resolved`
              : deadlinePassed
                ? "Deadline passed — call expire() instead"
                : "Validators fetch the source and apply the deterministic rule"
          }
        >
          Resolve
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => onExpire(q.id)}
          disabled={busy || !canExpire}
          title={
            !isOpen
              ? `Question is ${q.status} — only OPEN questions can expire`
              : !deadlinePassed
                ? "Deadline has not passed yet"
                : "Mark the question EXPIRED (outcome stays NONE)"
          }
        >
          Expire
        </button>
        <span className="hint">
          {isOpen
            ? deadlinePassed
              ? "Deadline passed: resolve is closed, expire is available."
              : "Open: resolve runs validator consensus now; expire is available after the deadline."
            : `Final state — no further action is possible on this question.`}
        </span>
      </div>
      <p className="hint">
        View on explorer:{" "}
        <a href={`${EXPLORER_BASE}/address/${q.asker}`} target="_blank" rel="noreferrer">
          asker {shortAddr(q.asker)}
        </a>
      </p>
    </div>
  );
}
