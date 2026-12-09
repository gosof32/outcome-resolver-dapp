import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CONTRACT_ADDRESS, CHAIN_ID, EXPLORER_BASE, CONTRACT_REPO, DEMO_QUESTION_ID } from "./config.js";
import { createReadClient, connectWallet, writeAndFinalize } from "./lib/wallet.js";
import {
  DEMO_EXAMPLE,
  LIST_PAGE_SIZE,
  defaultDeadlineLocal,
  readStats,
  readConfig,
  readQuestion,
  listQuestions,
  questionsOfAsker,
  validateCreateForm,
  validateQuestionId,
  parseWriteReturn,
  shortAddr,
  fmtUnix,
  OUTCOME_TONE,
} from "./lib/resolver.js";
import QuestionCard from "./components/QuestionCard.jsx";
import TxLog from "./components/TxLog.jsx";

let logSeq = 0;

export default function App() {
  const readClient = useMemo(() => createReadClient(), []);
  const [wallet, setWallet] = useState(null); // { address, client, provider }
  const [walletError, setWalletError] = useState("");
  const [stats, setStats] = useState(null);
  const [config, setConfig] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [txLog, setTxLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  // Create form
  const [form, setForm] = useState({
    question: DEMO_EXAMPLE.question,
    sourceUrl: DEMO_EXAMPLE.source_url,
    evidence: DEMO_EXAMPLE.evidence,
    deadlineLocal: defaultDeadlineLocal(),
  });
  const [formError, setFormError] = useState("");

  // Lookup
  const [lookupId, setLookupId] = useState(String(DEMO_QUESTION_ID));
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);

  // My questions + recent list
  const [mine, setMine] = useState([]);
  const [recent, setRecent] = useState([]);
  const [recentOffset, setRecentOffset] = useState(0);
  const [recentHasMore, setRecentHasMore] = useState(false);
  const [listError, setListError] = useState("");

  const busyRef = useRef(false);
  const setBusyBoth = (v) => {
    busyRef.current = v;
    setBusy(v);
  };

  const upsertLog = useCallback((id, patch) => {
    setTxLog((prev) => {
      const i = prev.findIndex((e) => e.id === id);
      if (i < 0) return [{ id, ...patch }, ...prev].slice(0, 20);
      const next = [...prev];
      next[i] = { ...next[i], ...patch };
      return next;
    });
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([readStats(readClient, CONTRACT_ADDRESS), readConfig(readClient, CONTRACT_ADDRESS)]);
      setStats(s);
      setConfig(c);
      setLoadError("");
    } catch (e) {
      setLoadError(`Could not read the contract (${e?.message ?? e}). The Studionet RPC may be unreachable from here — retry in a moment.`);
    }
  }, [readClient]);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  const refreshRecent = useCallback(async (offset = 0) => {
    try {
      const list = await listQuestions(readClient, CONTRACT_ADDRESS, offset, LIST_PAGE_SIZE);
      setRecent((prev) => (offset === 0 ? list : [...prev, ...list]));
      setRecentOffset(offset);
      setRecentHasMore(list.length === LIST_PAGE_SIZE);
    } catch (e) {
      setListError(`Could not list questions: ${e?.message ?? e}`);
    }
  }, [readClient]);

  useEffect(() => {
    refreshRecent(0);
  }, [refreshRecent]);

  const loadDetail = useCallback(
    async (id) => {
      const n = validateQuestionId(id);
      setDetailLoading(true);
      setDetailError("");
      try {
        const q = await readQuestion(readClient, CONTRACT_ADDRESS, n);
        setDetail(q);
      } catch (e) {
        setDetail(null);
        setDetailError(`Question #${n}: ${e?.message ?? e}`);
      } finally {
        setDetailLoading(false);
      }
    },
    [readClient],
  );

  useEffect(() => {
    loadDetail(DEMO_QUESTION_ID);
  }, [loadDetail]);

  const refreshMine = useCallback(async () => {
    if (!wallet?.address) {
      setMine([]);
      return;
    }
    try {
      const list = await questionsOfAsker(readClient, CONTRACT_ADDRESS, wallet.address);
      setMine(list);
    } catch (e) {
      setListError(`Could not list your questions: ${e?.message ?? e}`);
    }
  }, [readClient, wallet]);

  useEffect(() => {
    refreshMine();
  }, [refreshMine]);

  const onConnect = async () => {
    setWalletError("");
    try {
      const w = await connectWallet();
      setWallet(w);
    } catch (e) {
      setWalletError(e?.message ?? String(e));
    }
  };

  const onDisconnect = () => setWallet(null);

  async function runWrite({ label, functionName, args, after }) {
    if (!wallet?.client) {
      setWalletError("Connect your wallet first.");
      return null;
    }
    if (busyRef.current) return null;
    setBusyBoth(true);
    setNotice("");
    const id = ++logSeq;
    upsertLog(id, { label, phase: "signing", tone: "mute" });
    try {
      const { hash, result } = await writeAndFinalize({
        walletClient: wallet.client,
        readClient,
        address: CONTRACT_ADDRESS,
        account: wallet.address,
        functionName,
        args,
        value: 0n,
        onUpdate: (u) => {
          if (u.phase === "pending" || u.phase === "poll") {
            upsertLog(id, { phase: u.phase, hash: u.hash, tone: "mute" });
          } else if (u.phase === "fee-retry") {
            upsertLog(id, { phase: "fee-retry", tone: "warn" });
          } else if (u.phase === "finalized") {
            upsertLog(id, { phase: "finalized", hash: u.hash, tone: "good", detail: u.result?.returnValue ? `Returned: ${u.result.returnValue}` : undefined });
          }
        },
      });
      if (!result?.ok) {
        throw new Error(result?.error ?? "Transaction did not finalize successfully.");
      }
      const returned = parseWriteReturn(result.returnValue);
      if (after) await after({ hash, result, returned });
      await refreshStats();
      await refreshRecent(0);
      await refreshMine();
      return { hash, result, returned };
    } catch (e) {
      upsertLog(id, { phase: "error", tone: "bad", error: e?.message ?? String(e) });
      return null;
    } finally {
      setBusyBoth(false);
    }
  }

  const onCreate = async (e) => {
    e.preventDefault();
    setFormError("");
    let clean;
    try {
      clean = validateCreateForm(form);
    } catch (err) {
      setFormError(err?.message ?? String(err));
      return;
    }
    const res = await runWrite({
      label: `Ask question "${clean.question.slice(0, 60)}${clean.question.length > 60 ? "…" : ""}" (deadline ${fmtUnix(clean.deadline)})`,
      functionName: "create_question",
      args: [clean.question, clean.sourceUrl, clean.evidence, clean.deadline],
      after: async ({ returned }) => {
        const qid = returned?.question_id ?? returned?.id;
        setNotice(
          qid
            ? `Question #${qid} created — OPEN until ${fmtUnix(clean.deadline)}. Anyone can resolve it until then.`
            : "Question created (id not parsed from the receipt — look it up below).",
        );
        if (qid) {
          setLookupId(String(qid));
          await loadDetail(qid);
        }
      },
    });
    if (res === null) setFormError("Create failed — see the transaction log below.");
  };

  const onResolve = async (questionId) => {
    const qid = validateQuestionId(questionId);
    await runWrite({
      label: `Resolve question #${qid}`,
      functionName: "resolve",
      args: [qid],
      after: async ({ returned }) => {
        const tone = returned?.outcome ? OUTCOME_TONE[returned.outcome] ?? "mute" : "mute";
        void tone;
        setNotice(
          returned?.outcome
            ? `Question #${qid}: ${returned.outcome}${returned?.reason ? ` (reason: ${returned.reason})` : ""} — status ${returned.status ?? ""}.`
            : `Resolve of question #${qid} finalized.`,
        );
        await loadDetail(qid);
      },
    });
  };

  const onExpire = async (questionId) => {
    const qid = validateQuestionId(questionId);
    await runWrite({
      label: `Expire question #${qid}`,
      functionName: "expire",
      args: [qid],
      after: async () => {
        setNotice(`Question #${qid} expired — outcome stays NONE.`);
        await loadDetail(qid);
      },
    });
  };

  const fillDemo = () =>
    setForm({
      question: DEMO_EXAMPLE.question,
      sourceUrl: DEMO_EXAMPLE.source_url,
      evidence: DEMO_EXAMPLE.evidence,
      deadlineLocal: defaultDeadlineLocal(),
    });

  return (
    <div className="page">
      <header className="hero">
        <h1>Outcome Resolver</h1>
        <p className="lede">
          Ask a yes/no question about a real-world event and name the public source that settles
          it. GenLayer validators fetch the source and apply <strong>one deterministic rule — no
          model, no judgement</strong>: evidence found means YES, absent means NO, unreadable source
          means UNDECIDED. No funds anywhere: nothing is escrowed, paid or refunded. No admin keys.
        </p>
        <div className="contract-line">
          <span>Contract (Studionet, chain {CHAIN_ID})</span>
          <code className="mono">{CONTRACT_ADDRESS}</code>
          <a href={`${EXPLORER_BASE}/address/${CONTRACT_ADDRESS}`} target="_blank" rel="noreferrer">Explorer</a>
          <a href={CONTRACT_REPO} target="_blank" rel="noreferrer">Contract source</a>
        </div>
      </header>

      {loadError && <div className="banner bad">{loadError}</div>}
      {notice && <div className="banner good">{notice}</div>}

      <section className="panel wallet-panel">
        <h2>Wallet</h2>
        {wallet ? (
          <div className="wallet-connected">
            <span>
              Connected: <strong className="mono">{wallet.address}</strong> (Studionet)
            </span>
            <button type="button" onClick={onDisconnect}>Disconnect</button>
          </div>
        ) : (
          <div className="wallet-connect">
            <p>Reading works without a wallet. Connect an EIP-1193 wallet (MetaMask or similar) to ask questions, resolve or expire them. The app switches it to GenLayer Studionet (chain 61999). Your key never leaves the wallet.</p>
            <button type="button" onClick={onConnect}>Connect wallet</button>
          </div>
        )}
        {walletError && <div className="error">{walletError}</div>}
      </section>

      {stats && (
        <section className="panel stats-panel">
          <h2>On-chain stats</h2>
          <div className="stat-grid">
            <div><strong>{stats.questions}</strong><span>questions</span></div>
            <div><strong>{stats.resolves ?? 0}</strong><span>resolves</span></div>
            <div><strong>{stats.resolves_yes ?? 0}</strong><span>resolved YES</span></div>
            <div><strong>{stats.resolves_no ?? 0}</strong><span>resolved NO</span></div>
            <div><strong>{stats.resolves_undecided ?? 0}</strong><span>undecided</span></div>
            <div><strong>{stats.expires ?? 0}</strong><span>expired</span></div>
          </div>
          {stats.by_status && (
            <p className="hint">
              By status: {Object.entries(stats.by_status).map(([k, v]) => `${k} ${v}`).join(" · ")}
            </p>
          )}
          {config && (
            <p className="hint">
              Limits: max {config.max_questions} questions · {config.max_questions_per_asker} per asker ·
              one new question per {config.min_create_interval_s}s per asker · question up to {config.max_question_len} chars ·
              evidence up to {config.max_evidence_len} chars · source URL up to {config.max_url_len} chars ·
              source body up to {config.max_body_bytes} bytes.
            </p>
          )}
        </section>
      )}

      <section className="panel">
        <h2>Ask a question</h2>
        <form onSubmit={onCreate} className="form">
          <label>
            Question (yes/no, about a real-world event)
            <input
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              placeholder="Does example.com contain the text 'Example Domain'?"
              maxLength={500}
            />
          </label>
          <label>
            Source URL (public http(s) page that settles it)
            <input
              value={form.sourceUrl}
              onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })}
              placeholder="https://example.com"
              spellCheck={false}
            />
          </label>
          <div className="form-row">
            <label>
              Evidence (exact string validators look for)
              <input
                value={form.evidence}
                onChange={(e) => setForm({ ...form, evidence: e.target.value })}
                placeholder="Example Domain"
                maxLength={200}
              />
            </label>
            <label>
              Deadline (your local time)
              <input
                type="datetime-local"
                value={form.deadlineLocal}
                onChange={(e) => setForm({ ...form, deadlineLocal: e.target.value })}
              />
            </label>
          </div>
          <p className="hint">
            The evidence is normalized once at creation (whitespace collapsed, typographic
            quotes/dashes folded to ASCII) and stored — every validator matches against that
            exact canonical string. The deadline is a hard cutoff: resolve works up to and
            including that second; after it, the question can only expire. UNDECIDED is final:
            a source that is down when resolve() runs ends the question, so check the source is
            reachable first. Pick a source you do not control — a source the asker controls can
            say anything.
          </p>
          <div className="actions">
            <button type="submit" disabled={busy || !wallet}>
              {wallet ? "Ask question" : "Connect wallet to ask"}
            </button>
            <button type="button" onClick={fillDemo} disabled={busy}>Fill demo example</button>
          </div>
          {formError && <div className="error">{formError}</div>}
        </form>
      </section>

      <section className="panel">
        <h2>Look up a question</h2>
        <form
          className="lookup"
          onSubmit={(e) => {
            e.preventDefault();
            loadDetail(lookupId);
          }}
        >
          <input
            value={lookupId}
            onChange={(e) => setLookupId(e.target.value)}
            placeholder="Question ID"
            inputMode="numeric"
            aria-label="Question ID"
          />
          <button type="submit" disabled={detailLoading}>Look up</button>
          <button type="button" disabled={detailLoading} onClick={() => { setLookupId(String(DEMO_QUESTION_ID)); loadDetail(DEMO_QUESTION_ID); }}>
            Demo #1
          </button>
        </form>
        {detailLoading && <p className="hint">Loading…</p>}
        {detailError && <div className="error">{detailError}</div>}
        {detail && (
          <QuestionCard q={detail} busy={busy} onResolve={onResolve} onExpire={onExpire} />
        )}
      </section>

      {wallet && mine.length > 0 && (
        <section className="panel">
          <h2>Your open questions</h2>
          {mine.map((q) => (
            <div key={q.id} className="mine-row">
              <span>
                <strong>#{q.id}</strong> · {q.status} · {q.outcome} · deadline {fmtUnix(q.deadline)} · {q.question.slice(0, 60)}{q.question.length > 60 ? "…" : ""}
              </span>
              <button type="button" onClick={() => { setLookupId(String(q.id)); loadDetail(q.id); }}>Open</button>
            </div>
          ))}
        </section>
      )}

      {recent.length > 0 && (
        <section className="panel">
          <h2>Recent questions</h2>
          {recent.map((q) => (
            <div key={q.id} className="mine-row">
              <span>
                <strong>#{q.id}</strong> · {q.status} · {q.outcome} · {q.question.slice(0, 60)}{q.question.length > 60 ? "…" : ""} · asker {shortAddr(q.asker)}
              </span>
              <button type="button" onClick={() => { setLookupId(String(q.id)); loadDetail(q.id); }}>Open</button>
            </div>
          ))}
          {recentHasMore && (
            <div className="actions">
              <button type="button" onClick={() => refreshRecent(recentOffset + LIST_PAGE_SIZE)}>Show more</button>
            </div>
          )}
        </section>
      )}
      {listError && <div className="error">{listError}</div>}

      <section className="panel">
        <h2>Transactions</h2>
        <TxLog entries={txLog} />
      </section>

      <footer className="footer">
        <p>
          Outcome Resolver — contract{" "}
          <a href={CONTRACT_REPO} target="_blank" rel="noreferrer">gosof32/genlayer-outcome-resolver</a>{" "}
          (67 direct-mode tests, all passing) · this app{" "}
          <a href="https://github.com/gosof32/outcome-resolver-dapp" target="_blank" rel="noreferrer">gosof32/outcome-resolver-dapp</a>.
          A resolution only means something if the asker and the audience accept the source.
          Testnet only — Studionet GEN has no value.
        </p>
      </footer>
    </div>
  );
}
