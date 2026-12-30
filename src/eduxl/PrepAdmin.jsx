import { useCallback, useEffect, useState } from "react";
import { API_BASE } from "./config";

const card = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 16, padding: 20 };
const muted = { fontSize: 12, color: "#6B7280" };
const control = { background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "8px 14px", fontSize: 13, color: "#374151" };
const label = { fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 4 };

const TRACKS = { "graduate-trainee": "Office & Graduate Trainee", "vocational-health": "Hands-on, Health & Trades" };
const REASONS = {
  wrong_answer: "Wrong answer", bad_shortcut: "Bad shortcut", math_error: "Math error",
  unfair_rubric: "Unfair rubric", unclear: "Unclear wording", other: "Other",
};
const TYPES = { question: "Question", twin: "Twin question", rubric_feedback: "Studio feedback", interview_feedback: "Interview feedback" };

function useAdminApi(token, onLogout) {
  return useCallback(async (path, options = {}) => {
    const res = await fetch(`${API_BASE}/admin/prep${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...(options.body ? { "Content-Type": "application/json" } : {}) },
    });
    if (res.status === 401 || res.status === 403) { onLogout(); throw new Error("Session expired"); }
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.message || `Request failed (${res.status})`);
    return json.data;
  }, [token, onLogout]);
}

function Header({ title, sub, children }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap", marginBottom: 24 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: "#111827", margin: 0 }}>{title}</h1>
        <p style={{ fontSize: 13, color: "#6B7280", margin: "4px 0 0" }}>{sub}</p>
      </div>
      <div style={{ display: "flex", gap: 10 }}>{children}</div>
    </div>
  );
}

function TrackSelect({ value, onChange }) {
  return (
    <select aria-label="Track" value={value} onChange={(e) => onChange(e.target.value)} style={control}>
      <option value="">All tracks</option>
      {Object.entries(TRACKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}

function ErrorBox({ message, onRetry }) {
  return (
    <div role="alert" style={{ ...card, borderColor: "#FECACA", background: "#FEF2F2", color: "#991B1B", fontSize: 13, marginBottom: 16 }}>
      {message} <button onClick={onRetry} style={{ marginLeft: 8, background: "none", border: "none", color: "#1D4ED8", cursor: "pointer", textDecoration: "underline" }}>Try again</button>
    </div>
  );
}

// ── Flag review queue ─────────────────────────────────────────────
function FlagCard({ flag, onUpdate }) {
  const [note, setNote] = useState(flag.adminNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const q = flag.question;
  const p = flag.practical;
  const snapshot = !q && !p && flag.snapshot && Object.keys(flag.snapshot).length ? flag.snapshot : null;

  const update = async (status) => {
    setBusy(true);
    setError("");
    try { await onUpdate(flag._id, { status, adminNote: note }); }
    catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <article style={{ ...card, marginBottom: 14 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 12 }}>
        <strong style={{ fontSize: 14, color: "#111827" }}>{REASONS[flag.reason] ?? flag.reason}</strong>
        <span style={muted}>{TYPES[flag.targetType] ?? flag.targetType} · {TRACKS[flag.trackId] ?? "No track"} · {flag.targetId}</span>
        {flag.learnersFlaggingThis > 1 && (
          <span style={{ fontSize: 12, fontWeight: 700, color: "#B45309" }}>{flag.learnersFlaggingThis} learners flagged this</span>
        )}
        <span style={{ ...muted, marginLeft: "auto" }}>{new Date(flag.createdAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}</span>
      </div>

      {flag.note && <p style={{ margin: "0 0 12px", fontSize: 14, color: "#111827" }}>“{flag.note}”</p>}

      {q && (
        <div style={{ background: "#F9FAFB", borderRadius: 12, padding: 14, fontSize: 13, color: "#374151", marginBottom: 12 }}>
          <div style={{ whiteSpace: "pre-line", marginBottom: 8, color: "#111827" }}>{q.questionText}</div>
          {Object.entries(q.options).map(([k, v]) => (
            <div key={k} style={k === q.correctAnswer ? { fontWeight: 700, color: "#047857" } : undefined}>
              {k}. {v}{k === q.correctAnswer ? " (marked correct)" : ""}
            </div>
          ))}
          <div style={{ marginTop: 10 }}><strong>Explanation:</strong> {q.explanation}</div>
          {q.shortcut && <div style={{ marginTop: 4 }}><strong>Shortcut:</strong> {q.shortcut}</div>}
        </div>
      )}

      {p && (
        <div style={{ background: "#F9FAFB", borderRadius: 12, padding: 14, fontSize: 13, color: "#374151", marginBottom: 12 }}>
          <div style={label}>Learner's answer ({p.taskId}, scored {p.scorePct}%)</div>
          <div style={{ whiteSpace: "pre-line", color: "#111827" }}>{[p.response, p.secondaryText].filter(Boolean).join("\n\n")}</div>
          <div style={{ ...label, marginTop: 12 }}>Rubric result</div>
          {p.rubric.map((r) => <div key={r.key}>{r.score}/{r.maxPoints} {r.label}: {r.note}</div>)}
          <div style={{ marginTop: 8 }}><strong>Feedback shown:</strong> {p.summaryFeedback}</div>
        </div>
      )}

      {snapshot && (
        <dl style={{ background: "#F9FAFB", borderRadius: 12, padding: 14, fontSize: 13, color: "#374151", margin: "0 0 12px" }}>
          {Object.entries(snapshot).map(([k, v]) => (
            <div key={k}><dt style={label}>{k}</dt><dd style={{ margin: "0 0 8px" }}>{typeof v === "string" ? v : JSON.stringify(v)}</dd></div>
          ))}
        </dl>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <span style={muted}>{flag.learner ? `${flag.learner.name} (${flag.learner.email})` : "Deleted account"}</span>
        <input aria-label="Review note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000}
          placeholder="What did you find or fix?" style={{ ...control, flex: 1, minWidth: 220 }} />
        {[["open", "Reopen"], ["reviewed", "Mark reviewed"], ["resolved", "Resolve"]].filter(([s]) => s !== flag.status).map(([s, text]) => (
          <button key={s} disabled={busy} onClick={() => update(s)}
            style={{ ...control, cursor: "pointer", fontWeight: 600, opacity: busy ? 0.5 : 1, ...(s === "resolved" ? { background: "#1D4ED8", borderColor: "#1D4ED8", color: "#fff" } : {}) }}>
            {text}
          </button>
        ))}
      </div>
      {error && <div role="alert" style={{ marginTop: 8, fontSize: 12, color: "#B91C1C" }}>{error}</div>}
    </article>
  );
}

export function PrepFlags({ token, onLogout, onOpenCount }) {
  const api = useAdminApi(token, onLogout);
  const [status, setStatus] = useState("open");
  const [reason, setReason] = useState("");
  const [trackId, setTrackId] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const d = await api(`/flags?${new URLSearchParams({ status, reason, trackId, page })}`);
      setData(d);
      onOpenCount?.(d.counts.open);
    } catch (e) { setError(e.message); }
  }, [api, status, reason, trackId, page, onOpenCount]);
  useEffect(() => { load(); }, [load]);

  const filter = (set) => (v) => { set(v); setPage(1); setData(null); };
  const update = async (id, body) => {
    await api(`/flags/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    if (data.flags.length === 1 && page > 1) setPage(page - 1);
    else await load();
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <>
      <Header title="Flagged answers" sub="Questions, shortcuts and scores that learners reported">
        <TrackSelect value={trackId} onChange={filter(setTrackId)} />
        <select aria-label="Reason" value={reason} onChange={(e) => filter(setReason)(e.target.value)} style={control}>
          <option value="">All reasons</option>
          {Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Header>

      <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
        {[["open", "Open"], ["reviewed", "Reviewed"], ["resolved", "Resolved"]].map(([s, text]) => (
          <button key={s} aria-pressed={status === s} onClick={() => filter(setStatus)(s)}
            style={{ ...control, cursor: "pointer", fontWeight: 600, ...(status === s ? { background: "#EFF6FF", borderColor: "#1D4ED8", color: "#1D4ED8" } : {}) }}>
            {text}{data ? ` (${data.counts[s]})` : ""}
          </button>
        ))}
      </div>

      {error && <ErrorBox message={`Could not load flags: ${error}`} onRetry={load} />}
      {!data && !error && <p style={muted}>Loading flags…</p>}
      {data?.flags.length === 0 && <div style={{ ...card, ...muted }}>No {status} flags match these filters.</div>}
      {data?.flags.map((f) => <FlagCard key={f._id} flag={f} onUpdate={update} />)}

      {pages > 1 && (
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button style={control} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span style={muted}>Page {page} of {pages}</span>
          <button style={control} disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </>
  );
}

// ── v1 metrics ────────────────────────────────────────────────────
const pct = (r) => (r.pct === null ? "No data" : `${r.pct}%`);
const of = (r, noun) => (r.of ? `${r.count} of ${r.of} ${noun}` : `No ${noun} yet`);
const signed = (n, unit) => (n === null ? "No data" : `${n > 0 ? "+" : ""}${n}${unit}`);

function Metric({ title, value, detail, status }) {
  return (
    <div style={card}>
      <div style={{ fontSize: 13, color: "#374151", fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: value === "No data" ? "#9CA3AF" : "#111827", margin: "6px 0 2px" }}>{value}</div>
      <div style={muted}>{detail}</div>
      {status && <div style={{ fontSize: 12, fontWeight: 600, marginTop: 6, color: status.ok ? "#047857" : "#B45309" }}>{status.text}</div>}
    </div>
  );
}

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginBottom: 28 };
const section = { fontSize: 15, fontWeight: 700, color: "#111827", margin: "0 0 12px" };

export function PrepMetrics({ token, onLogout }) {
  const api = useAdminApi(token, onLogout);
  const [days, setDays] = useState("90");
  const [trackId, setTrackId] = useState("");
  const [m, setM] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try { setM(await api(`/metrics?${new URLSearchParams({ days, trackId })}`)); }
    catch (e) { setError(e.message); }
  }, [api, days, trackId]);
  useEffect(() => { load(); }, [load]);

  const dc = m?.diagnosticCompletion;
  const off = m ? Object.entries({
    whatsapp: "WhatsApp nudges (WHATSAPP_WEBHOOK_URL)", sms: "SMS nudges (TERMII_API_KEY)",
    transcription: "voice transcription (DEEPGRAM_API_KEY)", audioStorage: "audio storage (CLOUDINARY_*)",
    aiFeedback: "AI feedback (OPENROUTER_API_KEY)",
  }).filter(([k]) => !m.integrations[k]).map(([, v]) => v) : [];

  return (
    <>
      <Header title="Prep metrics" sub="How the Prep-to-Standard launch is performing">
        <TrackSelect value={trackId} onChange={setTrackId} />
        <select aria-label="Period" value={days} onChange={(e) => setDays(e.target.value)} style={control}>
          {[["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["365", "Last year"]].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </Header>

      {error && <ErrorBox message={`Could not load metrics: ${error}`} onRetry={load} />}
      {!m && !error && <p style={muted}>Loading metrics…</p>}
      {m && (
        <>
          {off.length > 0 && (
            <div style={{ ...card, borderColor: "#FDE68A", background: "#FFFBEB", color: "#92400E", fontSize: 13, marginBottom: 24 }}>
              Not configured on this server: {off.join(", ")}.
            </div>
          )}

          <h2 style={section}>Activation</h2>
          <div style={grid}>
            <Metric title="Active learners" value={m.activeLearners} detail="Did a drill, diagnostic, task or flag" />
            <Metric title="Diagnostic completion" value={pct(dc)} detail={of(dc, "learners who started")}
              status={dc.pct === null ? null : dc.pct >= dc.targetPct ? { ok: true, text: `Meets the ${dc.targetPct}% target` } : { ok: false, text: `Below the ${dc.targetPct}% target` }} />
            <Metric title="Did a practical task" value={pct(m.practicalCompletion.any)} detail={of(m.practicalCompletion.any, "learners with a baseline")} />
            <Metric title="Flagged an answer" value={pct(m.flags.learners)} detail={`${of(m.flags.learners, "active learners")} · ${m.flags.open} open`} />
          </div>

          <h2 style={section}>Improvement since each learner's baseline</h2>
          <div style={grid}>
            {[["Day 14", m.lift.day14], ["Day 28", m.lift.day28]].flatMap(([d, l]) => [
              <Metric key={`${d}a`} title={`${d} accuracy`} value={signed(l.accuracyLiftPts, " pts")} detail={`${l.learners} learners, same skills compared`} />,
              <Metric key={`${d}p`} title={`${d} pace`} value={signed(l.paceChangeSec, "s per question")} detail="Below zero means faster" />,
            ])}
          </div>

          <h2 style={section}>Practical tasks</h2>
          <div style={grid}>
            {[["Memo", "memo"], ["Data task", "data"], ["Voice interview", "voice"]].map(([t, k]) => (
              <Metric key={k} title={t} value={pct(m.practicalCompletion[k])} detail={of(m.practicalCompletion[k], "learners with a baseline")} />
            ))}
          </div>

          <h2 style={section}>Return rate</h2>
          <div style={grid}>
            <Metric title="Within 7 days of first nudge" value={pct(m.returnRate.afterNudge.day7)} detail={of(m.returnRate.afterNudge.day7, "nudged learners")} />
            <Metric title="Within 14 days of first nudge" value={pct(m.returnRate.afterNudge.day14)} detail={of(m.returnRate.afterNudge.day14, "nudged learners")} />
            <Metric title="Within 7 days of baseline" value={pct(m.returnRate.allLearners.day7)} detail={of(m.returnRate.allLearners.day7, "learners")} />
            <Metric title="Within 14 days of baseline" value={pct(m.returnRate.allLearners.day14)} detail={of(m.returnRate.allLearners.day14, "learners")} />
          </div>
          <p style={muted}>
            Nudges sent: {m.nudges.live}. Test-mode nudges that reached nobody: {m.nudges.dryRun} (not counted in return rates).
            Learners are counted only once enough days have passed. Diagnostic starts are recorded from this release onward.
          </p>
        </>
      )}
    </>
  );
}
