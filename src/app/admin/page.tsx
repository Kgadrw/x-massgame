"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { InsightsCharts } from "@/components/InsightsCharts";

type Tab =
  | "overview"
  | "insights"
  | "participants"
  | "winners"
  | "prizes"
  | "campaign";

type Analytics = {
  rangeDays: number;
  today: string;
  totals: {
    participants: number;
    spins: number;
    wins: number;
    uniqueSessions: number;
    eventsToday: number;
    sessionsToday: number;
  };
  funnel: {
    pageViews: number;
    registerOpens: number;
    registrations: number;
    spins: number;
    wins: number;
    adViews: number;
    discoverViews: number;
    whatsappClicks: number;
  };
  rates: {
    winRate: number;
    consentRate: number;
    registerFromView: number | null;
    spinFromRegister: number | null;
  };
  series: {
    days: string[];
    registrations: number[];
    spins: number[];
    wins: number[];
    pageViews: number[];
  };
  hourlySpins: { hour: number; spins: number }[];
  topSegments: { segmentKey: string; count: number }[];
  prizeWins: { name: string; count: number }[];
  engagement: { oneSpin: number; twoSpins: number; moreSpins: number };
  eventCounts: { name: string; count: number }[];
  outcomes: { wins: number; losses: number };
  claims: { pending: number; claimed: number };
  insights: string[];
};

type Stats = {
  date: string;
  totals: {
    participants: number;
    spins: number;
    winners: number;
    pendingClaims: number;
    claimed: number;
  };
  today: {
    participants: number;
    spins: number;
    winners: number;
    winnerQuota: number | null;
    coffeeWins?: number;
    snacksWins?: number;
    coffeeCap?: number;
    snacksCap?: number;
    remainingWinners: number | null;
  };
  campaignEnabled: boolean;
  recentWinners: {
    id: string;
    name: string;
    phone: string;
    prize: string;
    claimStatus: string;
  }[];
};

type Participant = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  marketingConsent: boolean;
  createdAt: string;
  plays: number;
  wins: number;
};

type Winner = {
  id: string;
  fullName: string;
  phone: string;
  prize: string;
  winningDate: string;
  claimStatus: string;
};

type Prize = {
  id: string;
  name: string;
  description: string;
  type: string;
  quantity: number;
  remaining: number;
  active: boolean;
  isWinning: boolean;
  sortOrder: number;
  color: string;
  segmentKey: string;
  claimInstructions: string | null;
};

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [date, setDate] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [campaignForm, setCampaignForm] = useState({
    maxPlaysPerDay: 2,
    whatsappNumber: "+250790533144",
    websiteUrl: "https://homehelp.rw",
    instagramUrl: "https://www.instagram.com/homehelp.rw",
  });
  const [campaignSaving, setCampaignSaving] = useState(false);
  const [campaignSaved, setCampaignSaved] = useState(false);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState(7);

  const loadStats = useCallback(async () => {
    const qs = date ? `?date=${date}` : "";
    const res = await fetch(`/api/admin/stats${qs}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setStats(data);
    setEnabled(data.campaignEnabled);
    if (!date) setDate(data.date);
  }, [date, router]);

  const loadParticipants = useCallback(async () => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    const res = await fetch(`/api/admin/participants?${params}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setParticipants(data.participants || []);
  }, [query, router]);

  const loadWinners = useCallback(async () => {
    const params = new URLSearchParams();
    if (date) params.set("date", date);
    const res = await fetch(`/api/admin/winners?${params}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setWinners(data.winners || []);
  }, [date, router]);

  const loadPrizes = useCallback(async () => {
    const res = await fetch("/api/admin/prizes");
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setPrizes(data.prizes || []);
  }, [router]);

  const loadCampaign = useCallback(async () => {
    const res = await fetch("/api/admin/campaign");
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    const config = data.config;
    if (!config) return;
    setEnabled(Boolean(config.enabled));
    setCampaignForm({
      maxPlaysPerDay: config.maxPlaysPerDay ?? 2,
      whatsappNumber: config.whatsappNumber ?? "+250790533144",
      websiteUrl: config.websiteUrl ?? "https://homehelp.rw",
      instagramUrl:
        config.instagramUrl ?? "https://www.instagram.com/homehelp.rw",
    });
  }, [router]);

  const loadAnalytics = useCallback(async () => {
    const res = await fetch(`/api/admin/analytics?days=${analyticsDays}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setAnalytics(data);
  }, [analyticsDays, router]);

  useEffect(() => {
    loadStats().catch(() => setError("Failed to load stats"));
  }, [loadStats]);

  useEffect(() => {
    if (tab === "participants") loadParticipants().catch(() => undefined);
    if (tab === "winners") loadWinners().catch(() => undefined);
    if (tab === "prizes") loadPrizes().catch(() => undefined);
    if (tab === "campaign") loadCampaign().catch(() => undefined);
    if (tab === "insights") loadAnalytics().catch(() => undefined);
  }, [
    tab,
    loadParticipants,
    loadWinners,
    loadPrizes,
    loadCampaign,
    loadAnalytics,
  ]);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
  }

  async function toggleCampaign() {
    const next = !enabled;
    const res = await fetch("/api/admin/campaign", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: next }),
    });
    if (res.ok) {
      setEnabled(next);
      await loadStats();
    }
  }

  async function saveCampaignSettings() {
    setCampaignSaving(true);
    setCampaignSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/admin/campaign", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(campaignForm),
      });
      if (!res.ok) {
        setError("Could not save campaign settings");
        return;
      }
      setCampaignSaved(true);
      window.setTimeout(() => setCampaignSaved(false), 1800);
      await loadStats();
    } catch {
      setError("Could not save campaign settings");
    } finally {
      setCampaignSaving(false);
    }
  }

  async function markClaimed(id: string, claimStatus: "pending" | "claimed") {
    await fetch("/api/admin/winners", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, claimStatus }),
    });
    await loadWinners();
    await loadStats();
  }

  async function deleteWinner(id: string, label: string) {
    if (!window.confirm(`Delete winner record for ${label}?`)) return;
    const res = await fetch("/api/admin/winners", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) {
      setError("Could not delete winner");
      return;
    }
    await loadWinners();
    await loadStats();
  }

  async function deleteParticipant(id: string, label: string) {
    if (
      !window.confirm(
        `Delete ${label} and all their plays/wins? This cannot be undone.`,
      )
    ) {
      return;
    }
    const res = await fetch("/api/admin/participants", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!res.ok) {
      setError("Could not delete participant");
      return;
    }
    await loadParticipants();
    await loadStats();
  }

  async function savePrize(prize: Prize) {
    await fetch("/api/admin/prizes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(prize),
    });
    await loadPrizes();
  }

  return (
    <div className="admin-shell">
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "1rem",
          marginBottom: "1rem",
        }}
      >
        <div className="brand-lockup">
          <span>Spin &amp; Win Admin</span>
        </div>
        <button className="btn-ghost" style={{ width: "auto" }} onClick={logout}>
          Log out
        </button>
      </header>

      {error && <p className="form-error">{error}</p>}

      <div className="tabs">
        {(
          [
            ["overview", "Overview"],
            ["insights", "Insights"],
            ["participants", "Participants"],
            ["winners", "Winners"],
            ["prizes", "Prizes"],
            ["campaign", "Campaign"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? "active" : ""}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && stats && (
        <section className="admin-card">
          <div className="admin-toolbar">
            <label>
              Date (Kigali)
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <button className="btn-primary" style={{ width: "auto" }} onClick={() => loadStats()}>
              Refresh
            </button>
          </div>
          <div className="admin-grid">
            <div className="stat stat-regs">
              <span>Regs</span>
              <strong>{stats.totals.participants}</strong>
            </div>
            <div className="stat stat-spins">
              <span>Spins</span>
              <strong>{stats.totals.spins}</strong>
            </div>
            <div className="stat stat-winners">
              <span>Winners</span>
              <strong>{stats.totals.winners}</strong>
            </div>
            <div className="stat stat-today-spins">
              <span>Today spins</span>
              <strong>{stats.today.spins}</strong>
            </div>
            <div className="stat stat-today-wins">
              <span>Today wins</span>
              <strong>
                {stats.today.winners}
                {stats.today.winnerQuota != null ? `/${stats.today.winnerQuota}` : ""}
              </strong>
            </div>
            <div className="stat stat-coffee">
              <span>Coffee</span>
              <strong>
                {stats.today.coffeeWins ?? 0}/{stats.today.coffeeCap ?? 4}
              </strong>
            </div>
            <div className="stat stat-snacks">
              <span>Snacks</span>
              <strong>
                {stats.today.snacksWins ?? 0}/{stats.today.snacksCap ?? 3}
              </strong>
            </div>
            <div className="stat stat-pending">
              <span>Pending</span>
              <strong>{stats.totals.pendingClaims}</strong>
            </div>
          </div>

          <h3>Today&apos;s winners</h3>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Prize</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.recentWinners.map((w) => (
                  <tr key={w.id}>
                    <td>{w.name}</td>
                    <td>{w.phone}</td>
                    <td>{w.prize}</td>
                    <td>{w.claimStatus}</td>
                  </tr>
                ))}
                {stats.recentWinners.length === 0 && (
                  <tr>
                    <td colSpan={4}>No winners for this date yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "insights" && (
        <section className="admin-card">
          <div className="admin-toolbar">
            <label>
              Range
              <select
                value={analyticsDays}
                onChange={(e) => setAnalyticsDays(Number(e.target.value))}
              >
                <option value={1}>Today / 1 day</option>
                <option value={7}>Last 7 days</option>
                <option value={14}>Last 14 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </label>
            <button
              type="button"
              className="btn-primary"
              style={{ width: "auto" }}
              onClick={() => loadAnalytics()}
            >
              Refresh
            </button>
          </div>

          {!analytics ? (
            <p>Loading insights…</p>
          ) : (
            <>
              <div className="admin-grid">
                <div className="stat stat-regs">
                  <span>Sessions today</span>
                  <strong>{analytics.totals.sessionsToday}</strong>
                </div>
                <div className="stat stat-spins">
                  <span>Events today</span>
                  <strong>{analytics.totals.eventsToday}</strong>
                </div>
                <div className="stat stat-today-spins">
                  <span>Page views</span>
                  <strong>{analytics.funnel.pageViews}</strong>
                </div>
                <div className="stat stat-winners">
                  <span>Win rate</span>
                  <strong>{Math.round(analytics.rates.winRate * 100)}%</strong>
                </div>
                <div className="stat stat-coffee">
                  <span>Ad views</span>
                  <strong>{analytics.funnel.adViews}</strong>
                </div>
                <div className="stat stat-pending">
                  <span>WhatsApp clicks</span>
                  <strong>{analytics.funnel.whatsappClicks}</strong>
                </div>
              </div>

              <InsightsCharts analytics={analytics} />
            </>
          )}
        </section>
      )}

      {tab === "participants" && (
        <section className="admin-card">
          <div className="admin-toolbar">
            <label>
              Search
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name or phone"
              />
            </label>
            <button
              className="btn-primary"
              style={{ width: "auto" }}
              onClick={() => loadParticipants()}
            >
              Search
            </button>
            <a
              className="btn-ghost"
              style={{ width: "auto" }}
              href="/api/admin/export"
            >
              Export CSV
            </a>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Consent</th>
                  <th>Plays</th>
                  <th>Wins</th>
                  <th>Registered</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p) => (
                  <tr key={p.id}>
                    <td>{p.fullName}</td>
                    <td>{p.phone}</td>
                    <td>{p.email || "—"}</td>
                    <td>{p.marketingConsent ? "Yes" : "No"}</td>
                    <td>{p.plays}</td>
                    <td>{p.wins}</td>
                    <td>{new Date(p.createdAt).toLocaleString()}</td>
                    <td>
                      <button
                        className="btn-ghost"
                        style={{ width: "auto", minHeight: 36, color: "#c41e3a" }}
                        onClick={() => deleteParticipant(p.id, p.fullName)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "winners" && (
        <section className="admin-card">
          <div className="admin-toolbar">
            <label>
              Date
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <button className="btn-primary" style={{ width: "auto" }} onClick={() => loadWinners()}>
              Filter
            </button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Prize</th>
                  <th>Date</th>
                  <th>Claim</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {winners.map((w) => (
                  <tr key={w.id}>
                    <td>{w.fullName}</td>
                    <td>{w.phone}</td>
                    <td>{w.prize}</td>
                    <td>{w.winningDate}</td>
                    <td>{w.claimStatus}</td>
                    <td style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                      {w.claimStatus === "pending" ? (
                        <button
                          className="btn-ghost"
                          style={{ width: "auto", minHeight: 36 }}
                          onClick={() => markClaimed(w.id, "claimed")}
                        >
                          Mark claimed
                        </button>
                      ) : (
                        <button
                          className="btn-ghost"
                          style={{ width: "auto", minHeight: 36 }}
                          onClick={() => markClaimed(w.id, "pending")}
                        >
                          Reopen
                        </button>
                      )}
                      <button
                        className="btn-ghost"
                        style={{ width: "auto", minHeight: 36, color: "#c41e3a" }}
                        onClick={() => deleteWinner(w.id, w.fullName)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "prizes" && (
        <section className="admin-card">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Winning?</th>
                  <th>Qty</th>
                  <th>Left</th>
                  <th>Active</th>
                  <th>Save</th>
                </tr>
              </thead>
              <tbody>
                {prizes.map((prize, idx) => (
                  <tr key={prize.id}>
                    <td>{prize.name}</td>
                    <td>{prize.isWinning ? "Yes" : "No"}</td>
                    <td>
                      <input
                        type="number"
                        style={{ width: 70 }}
                        value={prize.quantity}
                        onChange={(e) => {
                          const next = [...prizes];
                          next[idx] = {
                            ...prize,
                            quantity: Number(e.target.value),
                          };
                          setPrizes(next);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        style={{ width: 70 }}
                        value={prize.remaining}
                        onChange={(e) => {
                          const next = [...prizes];
                          next[idx] = {
                            ...prize,
                            remaining: Number(e.target.value),
                          };
                          setPrizes(next);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={prize.active}
                        onChange={(e) => {
                          const next = [...prizes];
                          next[idx] = { ...prize, active: e.target.checked };
                          setPrizes(next);
                        }}
                      />
                    </td>
                    <td>
                      <button
                        className="btn-primary"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() => savePrize(prize)}
                      >
                        Save
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "campaign" && (
        <section className="admin-card">
          <div className="admin-toolbar">
            <button
              type="button"
              className="btn-primary"
              style={{ width: "auto" }}
              onClick={saveCampaignSettings}
              disabled={campaignSaving}
            >
              {campaignSaving ? "Saving..." : "Save settings"}
            </button>
            {campaignSaved ? <span className="campaign-saved">Saved</span> : null}
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Setting</th>
                  <th>Value</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Status</td>
                  <td>
                    <strong className={enabled ? "stat-winners" : "stat-pending"}>
                      {enabled ? "Live" : "Paused"}
                    </strong>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ width: "auto", minHeight: 36 }}
                      onClick={toggleCampaign}
                    >
                      {enabled ? "Pause" : "Enable"}
                    </button>
                  </td>
                </tr>
                <tr>
                  <td>Coffee wins / day</td>
                  <td>
                    <strong className="stat-coffee">4</strong>
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Snacks wins / day</td>
                  <td>
                    <strong className="stat-snacks">3</strong>
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Total wins / day</td>
                  <td>
                    <strong className="stat-winners">7</strong>
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Max spins / phone / day</td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      style={{ width: 80 }}
                      value={campaignForm.maxPlaysPerDay}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          maxPlaysPerDay: Number(e.target.value) || 1,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>WhatsApp</td>
                  <td>
                    <input
                      type="text"
                      style={{ minWidth: 180, width: "100%" }}
                      value={campaignForm.whatsappNumber}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          whatsappNumber: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Website</td>
                  <td>
                    <input
                      type="url"
                      style={{ minWidth: 220, width: "100%" }}
                      value={campaignForm.websiteUrl}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          websiteUrl: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Instagram</td>
                  <td>
                    <input
                      type="url"
                      style={{ minWidth: 220, width: "100%" }}
                      value={campaignForm.instagramUrl}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          instagramUrl: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
