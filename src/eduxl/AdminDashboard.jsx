import { useState, useEffect, useCallback, useMemo } from "react";
import { API_BASE, adminToken } from "./config";
import AdminLogin from "./AdminLogin";
import { PrepFlags, PrepMetrics } from "./PrepAdmin";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

function countSince(users, ms) {
  const cutoff = Date.now() - ms;
  return users.filter((u) => new Date(u.createdAt || u.userId?.createdAt).getTime() > cutoff).length;
}

function Badge({ children, color }) {
  const colors = {
    blue:  { background: "#EFF6FF", color: "#1D4ED8" },
    green: { background: "#ECFDF5", color: "#059669" },
    amber: { background: "#FFFBEB", color: "#D97706" },
    gray:  { background: "#F9FAFB", color: "#6B7280" },
  };
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 999, ...colors[color || "gray"] }}>
      {children}
    </span>
  );
}

const INSTALL = {
  installed: { text: "Has the app", color: "green" },
  removed:   { text: "Removed it", color: "amber" },
  unknown:   { text: "Can't tell", color: "gray" },
  failed:    { text: "Check failed", color: "gray" },
};
const accountId = (u) => String(u.userId?._id ?? u.userId ?? u._id);

function InstallSummary({ installs, shownIds, filter, onFilter }) {
  const { counts, results, checkedAt } = installs;
  const unlisted = results.filter((r) => !shownIds.has(r.userId)).length;
  const options = [["all", "Everyone", results.length], ...Object.entries(INSTALL)
    .filter(([k]) => k !== "failed" || counts.failed > 0)
    .map(([k, v]) => [k, v.text, counts[k]])];
  return (
    <section aria-label="App check results" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 16, padding: 20, marginBottom: 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {options.map(([key, text, count]) => (
          <button key={key} onClick={() => onFilter(key)} aria-pressed={filter === key} style={{
            border: `1px solid ${filter === key ? "#2563EB" : "#E5E7EB"}`, background: filter === key ? "#EFF6FF" : "#fff",
            color: filter === key ? "#1D4ED8" : "#374151", borderRadius: 12, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
          }}>{text}: {count}</button>
        ))}
      </div>
      <p style={{ fontSize: 12, color: "#6B7280", margin: "12px 0 0", lineHeight: 1.6 }}>
        Checked {new Date(checkedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })}. Nobody was notified.
        {" "}“Can't tell” means we have no phone saved for them: they may be logged out, have notifications off, or only use a computer.
        {" "}Someone who deleted the app recently can still show as having it for a while.
        {unlisted > 0 && ` ${unlisted} of these accounts never set up a profile, so they are not in the table below.`}
      </p>
    </section>
  );
}

function NavItem({ icon, label, active, badge, onClick }) {
  return (
    <button onClick={onClick} aria-current={active ? "page" : undefined} style={{
      display: "flex", alignItems: "center", gap: 10, width: "100%",
      padding: "8px 12px", borderRadius: 10, border: "none", cursor: "pointer",
      fontSize: 13, fontWeight: 500, textAlign: "left",
      background: active ? "#EFF6FF" : "transparent",
      color: active ? "#1D4ED8" : "#6B7280",
    }}>
      <span style={{ fontSize: 15, width: 20, textAlign: "center" }}>{icon}</span>
      <span style={{ flex: 1 }}>{label}</span>
      {badge !== undefined && (
        <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999, background: active ? "#DBEAFE" : "#F3F4F6", color: active ? "#1D4ED8" : "#9CA3AF" }}>
          {badge || "0"}
        </span>
      )}
    </button>
  );
}

function StatCard({ icon, value, label, sub, iconBg }) {
  return (
    <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 16, padding: 20 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10, background: iconBg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, marginBottom: 14 }}>{icon}</div>
      <div style={{ fontSize: 26, fontWeight: 700, color: "#111827", letterSpacing: -0.5, marginBottom: 2 }}>{value ?? "—"}</div>
      <div style={{ fontSize: 13, color: "#9CA3AF" }}>{label}</div>
      {sub && <div style={{ fontSize: 11, color: "#059669", fontWeight: 600, marginTop: 6 }}>{sub}</div>}
    </div>
  );
}

function AdminDashboard({ token, onLogout }) {
  const [allUsers, setAllUsers] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [search, setSearch]     = useState("");
  const [persona, setPersona]   = useState("all");
  const [view, setView]         = useState("users");
  const [openFlags, setOpenFlags] = useState(undefined);
  const [installs, setInstalls] = useState(null);
  const [installFilter, setInstallFilter] = useState("all");
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const installOf = useMemo(() => new Map((installs?.results ?? []).map((r) => [r.userId, r.status])), [installs]);
  const shownIds = useMemo(() => new Set(allUsers.map(accountId)), [allUsers]);

  const checkInstalls = async () => {
    setChecking(true);
    setCheckError("");
    try {
      const res = await fetch(`${API_BASE}/admin/installs`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401 || res.status === 403) { onLogout(); return; }
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.message || `Request failed (${res.status})`);
      setInstalls(json.data);
      setInstallFilter("all");
    } catch (err) {
      setCheckError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch(`${API_BASE}/auth`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401 || res.status === 403) { onLogout(); return; }
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || `Request failed (${res.status})`);
      const users = json?.users ?? json?.data?.users ?? json?.data ?? [];
      if (!Array.isArray(users)) throw new Error("Unexpected response format");
      const sorted = [...users].sort((a, b) => new Date(b.createdAt || b.userId?.createdAt) - new Date(a.createdAt || a.userId?.createdAt));
      setAllUsers(sorted);
      setFiltered(sorted);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, []);

  useEffect(() => {
    const q = search.toLowerCase();
    setFiltered(allUsers.filter((u) => {
      const name    = (u.name ?? u.userId?.name ?? "").toLowerCase();
      const email   = (u.email ?? u.userId?.email ?? "").toLowerCase();
      const matchQ  = name.includes(q) || email.includes(q);
      const matchP  = persona === "all" || (u.persona ?? "") === persona;
      const matchI  = installFilter === "all" || installOf.get(accountId(u)) === installFilter;
      return matchQ && matchP && matchI;
    }));
  }, [search, persona, allUsers, installFilter, installOf]);

  const personas = ["all", ...new Set(allUsers.map((u) => u.persona).filter(Boolean))];

  const thStyle = {
    textAlign: "left", padding: "11px 14px",
    fontSize: 10, fontWeight: 700, color: "#9CA3AF",
    letterSpacing: "0.8px", textTransform: "uppercase",
    background: "#FAFAFA", borderBottom: "1px solid #F3F4F6",
    whiteSpace: "nowrap",
  };
  const tdStyle = {
    padding: "12px 14px", fontSize: 12, color: "#374151",
    verticalAlign: "middle", borderBottom: "1px solid #F9FAFB",
    whiteSpace: "nowrap",
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#F9FAFB", fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" }}>

      {/* Sidebar */}
      <aside style={{ width: 220, flexShrink: 0, background: "#fff", borderRight: "1px solid #F3F4F6", display: "flex", flexDirection: "column", padding: "20px 0", position: "fixed", height: "100vh", overflowY: "auto" }}>
        <div style={{ padding: "0 20px 20px", borderBottom: "1px solid #F3F4F6", marginBottom: 12 }}>
          <div style={{ fontSize: 20, fontWeight: 800, color: "#111827" }}>Edu<span style={{ color: "#2563EB" }}>XL</span></div>
          <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>Admin dashboard</div>
        </div>
        <div style={{ padding: "0 10px", flex: 1 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#D1D5DB", letterSpacing: "1.2px", padding: "0 12px", marginBottom: 6, textTransform: "uppercase" }}>Overview</div>
          <NavItem icon="📊" label="Dashboard" />
          <NavItem icon="👥" label="Users" badge={allUsers.length} active={view === "users"} onClick={() => setView("users")} />
          <NavItem icon="🚩" label="Flagged answers" badge={openFlags} active={view === "flags"} onClick={() => setView("flags")} />
          <NavItem icon="📈" label="Prep metrics" active={view === "metrics"} onClick={() => setView("metrics")} />
          <NavItem icon="📚" label="Courses" />
          <NavItem icon="🎧" label="Podcasts" />
          <NavItem icon="🎬" label="Whiteboards" />
          <NavItem icon="💬" label="Chat sessions" />
          <div style={{ fontSize: 10, fontWeight: 700, color: "#D1D5DB", letterSpacing: "1.2px", padding: "16px 12px 6px", textTransform: "uppercase" }}>Specialist</div>
          <NavItem icon="🏦" label="BankReady" />
          <NavItem icon="🏢" label="Company Tracks" />
        </div>
        <div style={{ padding: "14px 16px 0", borderTop: "1px solid #F3F4F6" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: "#2563EB", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#fff" }}>A</div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#111827" }}>Admin</div>
              <div style={{ fontSize: 11, color: "#9CA3AF" }}>Super admin</div>
            </div>
          </div>
          <button onClick={onLogout} style={{ marginTop: 12, width: "100%", background: "none", border: "1px solid #E5E7EB", borderRadius: 10, padding: "7px 0", fontSize: 12, color: "#6B7280", cursor: "pointer" }}>
            Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main style={{ marginLeft: 220, flex: 1, padding: 32, minWidth: 0 }}>
        {view === "flags" && <PrepFlags token={token} onLogout={onLogout} onOpenCount={setOpenFlags} />}
        {view === "metrics" && <PrepMetrics token={token} onLogout={onLogout} />}
        {view === "users" && <>

        {/* Top bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "#111827", margin: 0 }}>Users</h1>
            <p style={{ fontSize: 13, color: "#9CA3AF", margin: "4px 0 0" }}>All registered EduXL accounts</p>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={checkInstalls} disabled={checking} style={{ background: "#2563EB", border: "1px solid #2563EB", borderRadius: 12, padding: "8px 16px", fontSize: 13, fontWeight: 600, color: "#fff", cursor: checking ? "wait" : "pointer", opacity: checking ? 0.7 : 1 }}>
              {checking ? "Checking..." : "Check who has the app"}
            </button>
            <button onClick={fetchUsers} style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "8px 16px", fontSize: 13, fontWeight: 500, color: "#6B7280", cursor: "pointer" }}>
              Refresh
            </button>
          </div>
        </div>
        {checkError && (
          <div role="alert" style={{ background: "#FEF2F2", border: "1px solid #FECACA", color: "#991B1B", borderRadius: 12, padding: "10px 14px", fontSize: 13, marginBottom: 16 }}>
            Could not check who has the app: {checkError}
          </div>
        )}
        {installs && <InstallSummary installs={installs} shownIds={shownIds} filter={installFilter} onFilter={setInstallFilter} />}

        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 28 }}>
          <StatCard icon="👥" value={allUsers.length}                   label="Total users"  sub={`+${countSince(allUsers, 86400000)} today`} iconBg="#DBEAFE" />
          <StatCard icon="✅" value={countSince(allUsers, 86400000)}    label="Joined today"                                                   iconBg="#D1FAE5" />
          <StatCard icon="📅" value={countSince(allUsers, 7*86400000)}  label="This week"                                                      iconBg="#FEF3C7" />
          <StatCard icon="📈" value={countSince(allUsers, 30*86400000)} label="This month"                                                     iconBg="#E0F2FE" />
        </div>

        {/* Filters */}
        <div style={{ display: "flex", gap: 10, marginBottom: 14, alignItems: "center" }}>
          {/* Search */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "8px 12px", width: 260 }}>
            <svg width="14" height="14" fill="none" stroke="#9CA3AF" strokeWidth={2} strokeLinecap="round" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input type="text" placeholder="Search name or email..." value={search} onChange={(e) => setSearch(e.target.value)}
              style={{ border: "none", outline: "none", fontSize: 13, color: "#111827", background: "transparent", width: "100%" }} />
          </div>

          {/* Persona filter */}
          <select value={persona} onChange={(e) => setPersona(e.target.value)}
            style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: "8px 14px", fontSize: 13, color: "#374151", cursor: "pointer", outline: "none" }}>
            {personas.map((p) => (
              <option key={p} value={p}>{p === "all" ? "All personas" : p}</option>
            ))}
          </select>

          {/* Result count */}
          <span style={{ fontSize: 12, color: "#9CA3AF", marginLeft: "auto" }}>
            {loading ? "Loading..." : `${filtered.length} of ${allUsers.length} users`}
          </span>
        </div>

        {/* Table */}
        <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 16, overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1200 }}>
            <thead>
              <tr>
                <th style={thStyle}>Name</th>
                <th style={thStyle}>Email</th>
                {installs && <th style={thStyle}>Phone app</th>}
                <th style={thStyle}>Persona</th>
                <th style={thStyle}>Onboarding</th>
                <th style={thStyle}>Step</th>
                <th style={thStyle}>Streak</th>
                <th style={thStyle}>Longest Streak</th>
                <th style={thStyle}>Sessions</th>
                <th style={thStyle}>Minutes Studied</th>
                <th style={thStyle}>Notifications</th>
                <th style={thStyle}>Tone</th>
                <th style={thStyle}>Weekly Review</th>
                <th style={thStyle}>Courses</th>
                <th style={thStyle}>Goals Done</th>
                <th style={thStyle}>Joined</th>
                <th style={thStyle}>Updated</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={installs ? 17 : 16}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "60px 24px", gap: 12 }}>
                    <div style={{ width: 28, height: 28, border: "2.5px solid #E5E7EB", borderTopColor: "#2563EB", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                    <span style={{ fontSize: 13, color: "#9CA3AF" }}>Loading users...</span>
                  </div>
                </td></tr>
              ) : error ? (
                <tr><td colSpan={installs ? 17 : 16}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "60px 24px", gap: 8, textAlign: "center" }}>
                    <span style={{ fontSize: 32 }}>⚠️</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>Could not load users</span>
                    <span style={{ fontSize: 12, color: "#9CA3AF" }}>{error}</span>
                    <button onClick={fetchUsers} style={{ marginTop: 8, fontSize: 12, color: "#2563EB", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>Try again</button>
                  </div>
                </td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={installs ? 17 : 16}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "60px 24px", gap: 8 }}>
                    <span style={{ fontSize: 32 }}>🔍</span>
                    <span style={{ fontSize: 14, fontWeight: 600, color: "#374151" }}>No users found</span>
                    <span style={{ fontSize: 12, color: "#9CA3AF" }}>Try adjusting your filters</span>
                  </div>
                </td></tr>
              ) : (
                filtered.map((u) => {
                  const name  = u.name ?? u.userId?.name ?? "—";
                  const email = u.email ?? u.userId?.email ?? "—";
                  const sp    = u.studyPattern ?? {};
                  const cp    = u.coachPreferences ?? {};
                  const install = INSTALL[installOf.get(accountId(u))];
                  return (
                    <tr key={u._id}>
                      <td style={tdStyle}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 32, height: 32, borderRadius: 8, background: "#DBEAFE", color: "#1D4ED8", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                            {name[0]?.toUpperCase() ?? "?"}
                          </div>
                          <span style={{ fontWeight: 600, color: "#111827" }}>{name}</span>
                        </div>
                      </td>
                      <td style={{ ...tdStyle, fontFamily: "monospace", color: "#6B7280" }}>{email}</td>
                      {installs && <td style={tdStyle}>{install ? <Badge color={install.color}>{install.text}</Badge> : "—"}</td>}
                      <td style={tdStyle}><Badge color="blue">{u.persona ?? "—"}</Badge></td>
                      <td style={tdStyle}><Badge color={u.onboardingCompleted ? "green" : "amber"}>{u.onboardingCompleted ? "Done" : "Pending"}</Badge></td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{u.onboardingStep ?? "—"}</td>
                      <td style={{ ...tdStyle, textAlign: "center", fontWeight: 600, color: "#F59E0B" }}>🔥 {sp.currentStreak ?? 0}</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{sp.longestStreak ?? 0}</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{sp.totalSessionsCompleted ?? 0}</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{sp.totalMinutesStudied ?? 0} min</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}><Badge color={cp.notificationsEnabled ? "green" : "gray"}>{cp.notificationsEnabled ? "On" : "Off"}</Badge></td>
                      <td style={tdStyle}><Badge color="blue">{cp.tonePreference ?? "—"}</Badge></td>
                      <td style={{ ...tdStyle, textAlign: "center" }}><Badge color={cp.weeklyReviewEnabled ? "green" : "gray"}>{cp.weeklyReviewEnabled ? "On" : "Off"}</Badge></td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{u.semesterCourses?.length ?? 0}</td>
                      <td style={{ ...tdStyle, textAlign: "center" }}>{u.completedGoals?.length ?? 0}</td>
                      <td style={tdStyle}>{formatDate(u.createdAt ?? u.userId?.createdAt)}</td>
                      <td style={tdStyle}>{formatDate(u.updatedAt)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        </>}
      </main>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// Route entry: keeps the page out of search engines and gates it behind admin login.
export default function AdminPage() {
  const [token, setToken] = useState(adminToken.get);

  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    const prevTitle = document.title;
    document.title = "EduXL Admin";
    return () => { meta.remove(); document.title = prevTitle; };
  }, []);

  const logout = useCallback(() => { adminToken.clear(); setToken(null); }, []);

  if (!token) return <AdminLogin onLogin={setToken} />;
  return <AdminDashboard token={token} onLogout={logout} />;
}