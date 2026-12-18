"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { InsightsCharts } from "@/components/InsightsCharts";
import { CampaignQr } from "@/components/CampaignQr";

type Tab =
  | "overview"
  | "insights"
  | "participants"
  | "winners"
  | "prizes"
  | "campaign"
  | "ads"
  | "locations";

type AdRow = {
  id: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  altText: string | null;
  ctaLabel: string;
  active: boolean;
  sortOrder: number;
};

type LocationRow = {
  id: string;
  slug: string;
  name: string;
  active: boolean;
  enabled: boolean;
  maxPlaysPerDay: number;
  dailyCoffeeCap: number;
  dailySnacksCap: number;
  whatsappNumber: string;
  websiteUrl: string;
  instagramUrl: string;
  logoUrl: string;
  partnerLogoUrl: string | null;
  partnerName: string | null;
  showPartnership: boolean;
  headline: string;
  subheadline: string;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
};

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
    dailyCoffeeCap: 2,
    dailySnacksCap: 2,
    whatsappNumber: "+250790533144",
    websiteUrl: "https://homehelp.rw",
    instagramUrl: "https://www.instagram.com/homehelp.rw",
    logoUrl: "/homehelp-logo.png",
    partnerLogoUrl: "/amigo-logo.png",
    partnerName: "Amigo Coffee & Resto",
    showPartnership: true,
    headline: "Spin The Wheel",
    subheadline: "Win free coffee or snacks from HomeHelp.",
    primaryColor: "#1f6b45",
    accentColor: "#c41e3a",
    backgroundColor: "#0b1c3a",
    surfaceColor: "#102448",
  });
  const [campaignSaving, setCampaignSaving] = useState(false);
  const [campaignSaved, setCampaignSaved] = useState(false);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState(7);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [locationId, setLocationId] = useState("");
  const [newLocationName, setNewLocationName] = useState("");
  const [creatingLocation, setCreatingLocation] = useState(false);
  const [createdCampaign, setCreatedCampaign] = useState<{
    id: string;
    name: string;
    slug: string;
  } | null>(null);
  const [qrSlug, setQrSlug] = useState<string | null>(null);
  const [adsList, setAdsList] = useState<AdRow[]>([]);
  const [adDraft, setAdDraft] = useState({
    title: "HomeHelp offer",
    imageUrl: "/ads1.png",
    linkUrl: "",
    altText: "",
    ctaLabel: "Reach out",
    active: true,
  });
  const [adSaving, setAdSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [prizeDraft, setPrizeDraft] = useState({
    name: "",
    description: "",
    type: "voucher",
    quantity: 40,
    remaining: 40,
    color: "#0071e3",
    isWinning: true,
    claimInstructions: "Show this screen to staff to claim your prize.",
    active: true,
  });
  const [prizeSaving, setPrizeSaving] = useState(false);

  const locQuery = locationId ? `locationId=${encodeURIComponent(locationId)}` : "";

  const loadLocations = useCallback(async () => {
    const res = await fetch("/api/admin/locations");
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    const rows: LocationRow[] = data.locations || [];
    setLocations(rows);
    setLocationId((prev) => {
      if (prev && rows.some((l) => l.id === prev)) return prev;
      return rows.find((l) => l.slug === "homehelp")?.id || rows[0]?.id || "";
    });
  }, [router]);

  const loadStats = useCallback(async () => {
    if (!locationId) return;
    const params = new URLSearchParams({ locationId });
    if (date) params.set("date", date);
    const res = await fetch(`/api/admin/stats?${params}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setStats(data);
    setEnabled(data.campaignEnabled);
    if (!date) setDate(data.date);
  }, [date, locationId, router]);

  const loadParticipants = useCallback(async () => {
    if (!locationId) return;
    const params = new URLSearchParams({ locationId });
    if (query) params.set("q", query);
    const res = await fetch(`/api/admin/participants?${params}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setParticipants(data.participants || []);
  }, [query, locationId, router]);

  const loadWinners = useCallback(async () => {
    if (!locationId) return;
    const params = new URLSearchParams({ locationId });
    if (date) params.set("date", date);
    const res = await fetch(`/api/admin/winners?${params}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setWinners(data.winners || []);
  }, [date, locationId, router]);

  const loadPrizes = useCallback(async () => {
    if (!locationId) return;
    const res = await fetch(`/api/admin/prizes?${locQuery}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setPrizes(data.prizes || []);
  }, [locationId, locQuery, router]);

  const loadCampaign = useCallback(async () => {
    if (!locationId) return;
    const res = await fetch(`/api/admin/campaign?${locQuery}`);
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
      dailyCoffeeCap: config.dailyCoffeeCap ?? 2,
      dailySnacksCap: config.dailySnacksCap ?? 2,
      whatsappNumber: config.whatsappNumber ?? "+250790533144",
      websiteUrl: config.websiteUrl ?? "https://homehelp.rw",
      instagramUrl:
        config.instagramUrl ?? "https://www.instagram.com/homehelp.rw",
      logoUrl: config.logoUrl ?? "/homehelp-logo.png",
      partnerLogoUrl: config.partnerLogoUrl ?? "",
      partnerName: config.partnerName ?? "",
      showPartnership: config.showPartnership !== false,
      headline: config.headline ?? "Spin The Wheel",
      subheadline:
        config.subheadline ?? "Win free coffee or snacks from HomeHelp.",
      primaryColor: config.primaryColor ?? "#1f6b45",
      accentColor: config.accentColor ?? "#c41e3a",
      backgroundColor: config.backgroundColor ?? "#0b1c3a",
      surfaceColor: config.surfaceColor ?? "#102448",
    });
  }, [locationId, locQuery, router]);

  const loadAnalytics = useCallback(async () => {
    if (!locationId) return;
    const res = await fetch(
      `/api/admin/analytics?days=${analyticsDays}&${locQuery}`,
    );
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setAnalytics(data);
  }, [analyticsDays, locationId, locQuery, router]);

  const loadAds = useCallback(async () => {
    if (!locationId) return;
    const res = await fetch(`/api/admin/ads?${locQuery}`);
    if (res.status === 401) {
      router.push("/admin/login");
      return;
    }
    const data = await res.json();
    setAdsList(data.ads || []);
  }, [locationId, locQuery, router]);

  useEffect(() => {
    loadLocations().catch(() => setError("Failed to load locations"));
  }, [loadLocations]);

  useEffect(() => {
    if (!locationId) return;
    loadStats().catch(() => setError("Failed to load stats"));
  }, [loadStats, locationId]);

  useEffect(() => {
    if (!locationId) return;
    if (tab === "participants") loadParticipants().catch(() => undefined);
    if (tab === "winners") loadWinners().catch(() => undefined);
    if (tab === "prizes") loadPrizes().catch(() => undefined);
    if (tab === "campaign") loadCampaign().catch(() => undefined);
    if (tab === "ads") loadAds().catch(() => undefined);
    if (tab === "insights") loadAnalytics().catch(() => undefined);
    if (tab === "locations") loadLocations().catch(() => undefined);
  }, [
    tab,
    locationId,
    loadParticipants,
    loadWinners,
    loadPrizes,
    loadCampaign,
    loadAds,
    loadAnalytics,
    loadLocations,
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
      body: JSON.stringify({ locationId, enabled: next }),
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
        body: JSON.stringify({
          locationId,
          ...campaignForm,
          partnerLogoUrl: campaignForm.partnerLogoUrl.trim() || null,
          partnerName: campaignForm.partnerName.trim() || null,
        }),
      });
      if (!res.ok) {
        setError("Could not save campaign settings");
        return;
      }
      setCampaignSaved(true);
      window.setTimeout(() => setCampaignSaved(false), 1800);
      await Promise.all([loadStats(), loadLocations()]);
    } catch {
      setError("Could not save campaign settings");
    } finally {
      setCampaignSaving(false);
    }
  }

  async function createLocation() {
    if (!newLocationName.trim()) return;
    setCreatingLocation(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newLocationName.trim(),
          copyPrizesFrom: locationId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create campaign");
        return;
      }
      setNewLocationName("");
      await loadLocations();
      if (data.location?.id) {
        setLocationId(data.location.id);
        setCreatedCampaign({
          id: data.location.id,
          name: data.location.name,
          slug: data.location.slug,
        });
        setQrSlug(data.location.slug);
      }
    } catch {
      setError("Could not create campaign");
    } finally {
      setCreatingLocation(false);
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
    setError(null);
    const res = await fetch("/api/admin/prizes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...prize, locationId }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "Could not save prize");
      return;
    }
    await loadPrizes();
  }

  async function createPrize() {
    if (!prizeDraft.name.trim()) {
      setError("Enter a prize name");
      return;
    }
    setPrizeSaving(true);
    setError(null);
    try {
      const segmentKey = prizeDraft.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 32);
      const res = await fetch("/api/admin/prizes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationId,
          name: prizeDraft.name.trim(),
          description:
            prizeDraft.description.trim() ||
            `${prizeDraft.name.trim()} prize.`,
          type: prizeDraft.isWinning ? prizeDraft.type : "none",
          quantity: prizeDraft.isWinning ? prizeDraft.quantity : 0,
          remaining: prizeDraft.isWinning ? prizeDraft.remaining : 0,
          active: prizeDraft.active,
          claimInstructions: prizeDraft.isWinning
            ? prizeDraft.claimInstructions || null
            : null,
          segmentKey: segmentKey || `prize_${Date.now().toString(36)}`,
          color: prizeDraft.color,
          isWinning: prizeDraft.isWinning,
          sortOrder: prizes.length,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not add prize");
        return;
      }
      setPrizeDraft({
        name: "",
        description: "",
        type: "voucher",
        quantity: 40,
        remaining: 40,
        color: "#0071e3",
        isWinning: true,
        claimInstructions: "Show this screen to staff to claim your prize.",
        active: true,
      });
      await loadPrizes();
    } catch {
      setError("Could not add prize");
    } finally {
      setPrizeSaving(false);
    }
  }

  async function deletePrize(id: string, name: string) {
    if (!window.confirm(`Delete prize “${name}”?`)) return;
    setError(null);
    const res = await fetch(
      `/api/admin/prizes?id=${encodeURIComponent(id)}&locationId=${encodeURIComponent(locationId)}`,
      { method: "DELETE" },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Could not delete prize");
      return;
    }
    await loadPrizes();
  }

  async function uploadImage(file: File): Promise<string | null> {
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed");
        return null;
      }
      return typeof data.url === "string" ? data.url : null;
    } catch {
      setError("Upload failed");
      return null;
    } finally {
      setUploading(false);
    }
  }

  async function saveAd(ad: Partial<AdRow> & { title: string; imageUrl: string; active: boolean }) {
    setAdSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/ads", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationId,
          id: ad.id,
          title: ad.title,
          imageUrl: ad.imageUrl,
          linkUrl: ad.linkUrl || null,
          altText: ad.altText || null,
          ctaLabel: ad.ctaLabel || "Reach out",
          active: ad.active,
          sortOrder: ad.sortOrder,
        }),
      });
      if (!res.ok) {
        setError("Could not save ad");
        return;
      }
      setAdDraft({
        title: "HomeHelp offer",
        imageUrl: "/ads1.png",
        linkUrl: "",
        altText: "",
        ctaLabel: "Reach out",
        active: true,
      });
      await loadAds();
    } catch {
      setError("Could not save ad");
    } finally {
      setAdSaving(false);
    }
  }

  async function deleteAd(id: string, title: string) {
    if (!window.confirm(`Delete ad “${title}”?`)) return;
    const res = await fetch(`/api/admin/ads?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      setError("Could not delete ad");
      return;
    }
    await loadAds();
  }

  const selectedLocation = locations.find((l) => l.id === locationId);
  const publicOrigin = useMemo(() => {
    if (typeof window === "undefined") return "";
    return window.location.origin;
  }, []);
  const campaignUrlFor = (slug: string) =>
    `${publicOrigin || "https://x-massgame.vercel.app"}/l/${slug}`;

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
        <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
          <label style={{ display: "flex", gap: "0.4rem", alignItems: "center", margin: 0 }}>
            <span style={{ fontSize: "0.85rem", opacity: 0.75 }}>Location</span>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              style={{ minWidth: 180 }}
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                  {!loc.active ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>
          {selectedLocation ? (
            <a
              className="btn-ghost"
              style={{ width: "auto", textDecoration: "none" }}
              href={`/l/${selectedLocation.slug}`}
              target="_blank"
              rel="noreferrer"
            >
              Open game
            </a>
          ) : null}
          <button className="btn-ghost" style={{ width: "auto" }} onClick={logout}>
            Log out
          </button>
        </div>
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
            ["ads", "Ads"],
            ["locations", "Campaigns"],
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
                {stats.today.coffeeWins ?? 0}/{stats.today.coffeeCap ?? 2}
              </strong>
            </div>
            <div className="stat stat-snacks">
              <span>Snacks</span>
              <strong>
                {stats.today.snacksWins ?? 0}/{stats.today.snacksCap ?? 2}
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
          <p style={{ opacity: 0.75, fontSize: "0.9rem" }}>
            Add wheel segments for this campaign. Winning coffee/snacks prizes
            use the daily caps; non-winning rows are “try again” segments.
          </p>
          <div
            className="admin-toolbar"
            style={{ gap: "0.65rem", flexWrap: "wrap", alignItems: "flex-end" }}
          >
            <label style={{ display: "grid", gap: 4 }}>
              <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>Name</span>
              <input
                type="text"
                placeholder="Free Coffee"
                value={prizeDraft.name}
                onChange={(e) =>
                  setPrizeDraft((prev) => ({ ...prev, name: e.target.value }))
                }
                style={{ minWidth: 140 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>Description</span>
              <input
                type="text"
                placeholder="Enjoy a complimentary coffee"
                value={prizeDraft.description}
                onChange={(e) =>
                  setPrizeDraft((prev) => ({
                    ...prev,
                    description: e.target.value,
                  }))
                }
                style={{ minWidth: 180 }}
              />
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>Color</span>
              <input
                type="color"
                value={prizeDraft.color}
                onChange={(e) =>
                  setPrizeDraft((prev) => ({ ...prev, color: e.target.value }))
                }
              />
            </label>
            <label style={{ display: "grid", gap: 4 }}>
              <span style={{ fontSize: "0.75rem", opacity: 0.7 }}>Qty</span>
              <input
                type="number"
                min={0}
                style={{ width: 70 }}
                value={prizeDraft.quantity}
                onChange={(e) => {
                  const n = Number(e.target.value) || 0;
                  setPrizeDraft((prev) => ({
                    ...prev,
                    quantity: n,
                    remaining: n,
                  }));
                }}
              />
            </label>
            <label
              style={{
                display: "inline-flex",
                gap: 6,
                alignItems: "center",
                minHeight: 36,
              }}
            >
              <input
                type="checkbox"
                checked={prizeDraft.isWinning}
                onChange={(e) =>
                  setPrizeDraft((prev) => ({
                    ...prev,
                    isWinning: e.target.checked,
                    type: e.target.checked ? "voucher" : "none",
                  }))
                }
              />
              Winning
            </label>
            <button
              type="button"
              className="btn-primary"
              style={{ width: "auto" }}
              disabled={prizeSaving || !prizeDraft.name.trim()}
              onClick={createPrize}
            >
              {prizeSaving ? "Adding..." : "Add prize"}
            </button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Winning?</th>
                  <th>Qty</th>
                  <th>Left</th>
                  <th>Active</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {prizes.map((prize, idx) => (
                  <tr key={prize.id}>
                    <td>
                      <input
                        type="text"
                        style={{ minWidth: 120, width: "100%" }}
                        value={prize.name}
                        onChange={(e) => {
                          const next = [...prizes];
                          next[idx] = { ...prize, name: e.target.value };
                          setPrizes(next);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={prize.isWinning}
                        onChange={(e) => {
                          const next = [...prizes];
                          next[idx] = {
                            ...prize,
                            isWinning: e.target.checked,
                          };
                          setPrizes(next);
                        }}
                      />
                    </td>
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
                    <td style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() => savePrize(prize)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() => deletePrize(prize.id, prize.name)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {prizes.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ opacity: 0.65 }}>
                      No prizes yet. Add one above.
                    </td>
                  </tr>
                ) : null}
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
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={campaignForm.dailyCoffeeCap}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          dailyCoffeeCap: Number(e.target.value),
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Snacks wins / day</td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={campaignForm.dailySnacksCap}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          dailySnacksCap: Number(e.target.value),
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Total wins / day</td>
                  <td>
                    <strong className="stat-winners">
                      {campaignForm.dailyCoffeeCap + campaignForm.dailySnacksCap}
                    </strong>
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
                <tr>
                  <td>Primary logo</td>
                  <td>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={campaignForm.logoUrl}
                        alt="Logo preview"
                        style={{
                          width: 44,
                          height: 44,
                          objectFit: "contain",
                          borderRadius: 8,
                          background: "#0b1c3a",
                        }}
                      />
                      <input
                        type="text"
                        style={{ minWidth: 180, flex: 1 }}
                        value={campaignForm.logoUrl}
                        onChange={(e) =>
                          setCampaignForm((prev) => ({
                            ...prev,
                            logoUrl: e.target.value,
                          }))
                        }
                      />
                      <label className="btn-ghost" style={{ width: "auto", minHeight: 36, cursor: "pointer" }}>
                        {uploading ? "Uploading..." : "Upload"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          hidden
                          disabled={uploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            const url = await uploadImage(file);
                            if (url) {
                              setCampaignForm((prev) => ({
                                ...prev,
                                logoUrl: url,
                              }));
                            }
                          }}
                        />
                      </label>
                    </div>
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Show partnership</td>
                  <td>
                    <label style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                      <input
                        type="checkbox"
                        checked={campaignForm.showPartnership}
                        onChange={(e) =>
                          setCampaignForm((prev) => ({
                            ...prev,
                            showPartnership: e.target.checked,
                          }))
                        }
                      />
                      Show “In partnership” logos on the game page
                    </label>
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Partner name</td>
                  <td>
                    <input
                      type="text"
                      style={{ minWidth: 220, width: "100%" }}
                      placeholder="Amigo Coffee & Resto"
                      value={campaignForm.partnerName}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          partnerName: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Partner logo</td>
                  <td>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      {campaignForm.partnerLogoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={campaignForm.partnerLogoUrl}
                          alt="Partner logo preview"
                          style={{
                            width: 44,
                            height: 44,
                            objectFit: "contain",
                            borderRadius: 8,
                            background: "#fff",
                          }}
                        />
                      ) : null}
                      <input
                        type="text"
                        style={{ minWidth: 180, flex: 1 }}
                        placeholder="/amigo-logo.png or uploaded URL"
                        value={campaignForm.partnerLogoUrl}
                        onChange={(e) =>
                          setCampaignForm((prev) => ({
                            ...prev,
                            partnerLogoUrl: e.target.value,
                          }))
                        }
                      />
                      <label className="btn-ghost" style={{ width: "auto", minHeight: 36, cursor: "pointer" }}>
                        {uploading ? "Uploading..." : "Upload"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          hidden
                          disabled={uploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            const url = await uploadImage(file);
                            if (url) {
                              setCampaignForm((prev) => ({
                                ...prev,
                                partnerLogoUrl: url,
                                showPartnership: true,
                              }));
                            }
                          }}
                        />
                      </label>
                      {campaignForm.partnerLogoUrl ? (
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{ width: "auto", minHeight: 36 }}
                          onClick={() =>
                            setCampaignForm((prev) => ({
                              ...prev,
                              partnerLogoUrl: "",
                            }))
                          }
                        >
                          Clear
                        </button>
                      ) : null}
                    </div>
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Headline</td>
                  <td>
                    <input
                      type="text"
                      style={{ minWidth: 220, width: "100%" }}
                      value={campaignForm.headline}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          headline: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Subheadline</td>
                  <td>
                    <input
                      type="text"
                      style={{ minWidth: 220, width: "100%" }}
                      value={campaignForm.subheadline}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          subheadline: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Primary color</td>
                  <td>
                    <input
                      type="color"
                      value={campaignForm.primaryColor}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          primaryColor: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Accent color</td>
                  <td>
                    <input
                      type="color"
                      value={campaignForm.accentColor}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          accentColor: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Background</td>
                  <td>
                    <input
                      type="color"
                      value={campaignForm.backgroundColor}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          backgroundColor: e.target.value,
                        }))
                      }
                    />
                  </td>
                  <td>—</td>
                </tr>
                <tr>
                  <td>Surface</td>
                  <td>
                    <input
                      type="color"
                      value={campaignForm.surfaceColor}
                      onChange={(e) =>
                        setCampaignForm((prev) => ({
                          ...prev,
                          surfaceColor: e.target.value,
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

      {tab === "ads" && (
        <section className="admin-card">
          <p style={{ opacity: 0.75, fontSize: "0.9rem" }}>
            Ads for this location appear after spins and under Offers. Upload an
            image or paste a path/URL.
          </p>
          <div className="admin-toolbar" style={{ gap: "0.65rem", flexWrap: "wrap" }}>
            <input
              type="text"
              placeholder="Title"
              value={adDraft.title}
              onChange={(e) =>
                setAdDraft((prev) => ({ ...prev, title: e.target.value }))
              }
              style={{ minWidth: 140 }}
            />
            <input
              type="text"
              placeholder="Image URL (/ads1.png)"
              value={adDraft.imageUrl}
              onChange={(e) =>
                setAdDraft((prev) => ({ ...prev, imageUrl: e.target.value }))
              }
              style={{ minWidth: 180 }}
            />
            <label className="btn-ghost" style={{ width: "auto", minHeight: 36, cursor: "pointer" }}>
              {uploading ? "Uploading..." : "Upload image"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                hidden
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const url = await uploadImage(file);
                  if (url) {
                    setAdDraft((prev) => ({ ...prev, imageUrl: url }));
                  }
                }}
              />
            </label>
            <input
              type="url"
              placeholder="Link URL (optional)"
              value={adDraft.linkUrl}
              onChange={(e) =>
                setAdDraft((prev) => ({ ...prev, linkUrl: e.target.value }))
              }
              style={{ minWidth: 180 }}
            />
            <input
              type="text"
              placeholder="CTA label"
              value={adDraft.ctaLabel}
              onChange={(e) =>
                setAdDraft((prev) => ({ ...prev, ctaLabel: e.target.value }))
              }
              style={{ minWidth: 110 }}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="checkbox"
                checked={adDraft.active}
                onChange={(e) =>
                  setAdDraft((prev) => ({ ...prev, active: e.target.checked }))
                }
              />
              Active
            </label>
            <button
              type="button"
              className="btn-primary"
              style={{ width: "auto" }}
              disabled={adSaving || !adDraft.title.trim() || !adDraft.imageUrl.trim()}
              onClick={() =>
                saveAd({
                  title: adDraft.title.trim(),
                  imageUrl: adDraft.imageUrl.trim(),
                  linkUrl: adDraft.linkUrl.trim() || null,
                  altText: adDraft.altText.trim() || null,
                  ctaLabel: adDraft.ctaLabel.trim() || "Reach out",
                  active: adDraft.active,
                })
              }
            >
              {adSaving ? "Saving..." : "Add ad"}
            </button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Preview</th>
                  <th>Title</th>
                  <th>Image</th>
                  <th>Link</th>
                  <th>CTA</th>
                  <th>Active</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {adsList.map((ad, idx) => (
                  <tr key={ad.id}>
                    <td>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ad.imageUrl}
                        alt={ad.title}
                        style={{
                          width: 48,
                          height: 72,
                          objectFit: "cover",
                          borderRadius: 6,
                          background: "#0b1c3a",
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={ad.title}
                        onChange={(e) => {
                          const next = [...adsList];
                          next[idx] = { ...ad, title: e.target.value };
                          setAdsList(next);
                        }}
                      />
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          type="text"
                          style={{ minWidth: 120 }}
                          value={ad.imageUrl}
                          onChange={(e) => {
                            const next = [...adsList];
                            next[idx] = { ...ad, imageUrl: e.target.value };
                            setAdsList(next);
                          }}
                        />
                        <label className="btn-ghost" style={{ width: "auto", minHeight: 36, cursor: "pointer" }}>
                          Upload
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            hidden
                            disabled={uploading}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              const url = await uploadImage(file);
                              if (!url) return;
                              const next = [...adsList];
                              next[idx] = { ...ad, imageUrl: url };
                              setAdsList(next);
                            }}
                          />
                        </label>
                      </div>
                    </td>
                    <td>
                      <input
                        type="text"
                        style={{ minWidth: 140 }}
                        value={ad.linkUrl || ""}
                        onChange={(e) => {
                          const next = [...adsList];
                          next[idx] = {
                            ...ad,
                            linkUrl: e.target.value || null,
                          };
                          setAdsList(next);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        style={{ width: 100 }}
                        value={ad.ctaLabel}
                        onChange={(e) => {
                          const next = [...adsList];
                          next[idx] = { ...ad, ctaLabel: e.target.value };
                          setAdsList(next);
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={ad.active}
                        onChange={(e) => {
                          const next = [...adsList];
                          next[idx] = { ...ad, active: e.target.checked };
                          setAdsList(next);
                        }}
                      />
                    </td>
                    <td style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() => saveAd(ad)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() => deleteAd(ad.id, ad.title)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {adsList.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ opacity: 0.65 }}>
                      No ads yet for this location.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "locations" && (
        <section className="admin-card">
          <div className="admin-toolbar" style={{ gap: "0.75rem", flexWrap: "wrap" }}>
            <input
              type="text"
              placeholder="New campaign / venue name"
              value={newLocationName}
              onChange={(e) => setNewLocationName(e.target.value)}
              style={{ minWidth: 220 }}
            />
            <button
              type="button"
              className="btn-primary"
              style={{ width: "auto" }}
              disabled={creatingLocation || !newLocationName.trim()}
              onClick={createLocation}
            >
              {creatingLocation ? "Creating..." : "Add campaign"}
            </button>
          </div>
          <p style={{ opacity: 0.7, fontSize: "0.9rem" }}>
            Each campaign gets its own page, prizes, caps, ads, and partnership
            logos. After create, download the QR and share the link at that venue.
          </p>

          {createdCampaign ? (
            <div className="campaign-created-panel">
              <div>
                <strong>Campaign ready: {createdCampaign.name}</strong>
                <p style={{ margin: "0.35rem 0 0", opacity: 0.75 }}>
                  Print or share this QR so guests open the right spin page.
                </p>
              </div>
              <CampaignQr
                url={campaignUrlFor(createdCampaign.slug)}
                name={createdCampaign.name}
                size={200}
              />
              <div className="campaign-qr-actions">
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: "auto" }}
                  onClick={() => {
                    setLocationId(createdCampaign.id);
                    setTab("campaign");
                  }}
                >
                  Edit branding & partnership
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ width: "auto" }}
                  onClick={() => setCreatedCampaign(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Link</th>
                  <th>Status</th>
                  <th>Partner</th>
                  <th>Caps</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {locations.map((loc) => (
                  <tr key={loc.id}>
                    <td>
                      <strong>{loc.name}</strong>
                    </td>
                    <td>
                      <a href={`/l/${loc.slug}`} target="_blank" rel="noreferrer">
                        /l/{loc.slug}
                      </a>
                    </td>
                    <td>
                      {loc.active ? (loc.enabled ? "Live" : "Paused") : "Inactive"}
                    </td>
                    <td>
                      {loc.showPartnership && loc.partnerLogoUrl
                        ? loc.partnerName || "Partner logo set"
                        : "—"}
                    </td>
                    <td>
                      C{loc.dailyCoffeeCap} / S{loc.dailySnacksCap}
                    </td>
                    <td style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() =>
                          setQrSlug((prev) => (prev === loc.slug ? null : loc.slug))
                        }
                      >
                        {qrSlug === loc.slug ? "Hide QR" : "QR code"}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ width: "auto", minHeight: 36 }}
                        onClick={() => {
                          setLocationId(loc.id);
                          setTab("campaign");
                        }}
                      >
                        Edit settings
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {qrSlug ? (
            <div className="campaign-created-panel" style={{ marginTop: "1rem" }}>
              <strong>
                QR for {locations.find((l) => l.slug === qrSlug)?.name || qrSlug}
              </strong>
              <CampaignQr
                url={campaignUrlFor(qrSlug)}
                name={locations.find((l) => l.slug === qrSlug)?.name || qrSlug}
                size={200}
              />
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
