"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SpinWheel, WheelSegment } from "./SpinWheel";
import { ResultScreen } from "./ResultScreen";
import { HomeHelpDiscover } from "./HomeHelpDiscover";
import { RegisterModal } from "./RegisterModal";
import { HowToPlay } from "./HowToPlay";
import { Snowfall } from "./Snowfall";
import { AdModal, type AdCreative } from "./AdModal";
import { PageSkeleton } from "./PageSkeleton";
import { UnlockPromptModal } from "./UnlockPromptModal";
import { setAnalyticsLocation, track } from "@/lib/analytics";

const DISCOVER_KEY = "hh_discover_seen";
const AD_COOLDOWN_KEY = "hh_ad_last";
const AD_COOLDOWN_MS = 12_000; // avoid double-open; still show often between spins
const HOWTO_KEY = "hh_howto_seen";

type LocationBranding = {
  slug: string;
  name: string;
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

type Participant = {
  firstName: string;
  fullName: string;
  playsRemaining: number;
  maxPlaysPerDay: number;
};

type SpinResult = {
  won: boolean;
  segmentKey: string;
  segmentIndex: number;
  prize: {
    id: string;
    name: string;
    description: string;
    claimInstructions: string | null;
  } | null;
  playsRemaining: number;
  firstName: string;
};

type Props = {
  locationSlug?: string;
};

export function SpinApp({ locationSlug = "homehelp" }: Props) {
  const [segments, setSegments] = useState<WheelSegment[]>([]);
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [targetIndex, setTargetIndex] = useState<number | null>(null);
  const [result, setResult] = useState<SpinResult | null>(null);
  const pendingResultRef = useRef<SpinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [campaignEnabled, setCampaignEnabled] = useState(true);
  const [whatsappNumber, setWhatsappNumber] = useState("+250790533144");
  const [websiteUrl, setWebsiteUrl] = useState("https://homehelp.rw");
  const [branding, setBranding] = useState<LocationBranding>({
    slug: locationSlug,
    name: "HomeHelp",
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
  const [showDiscover, setShowDiscover] = useState(false);
  const [showAd, setShowAd] = useState(false);
  const [ads, setAds] = useState<AdCreative[]>([]);
  const [activeAd, setActiveAd] = useState<AdCreative | null>(null);
  const [showHowTo, setShowHowTo] = useState(false);
  const [registerDismissed, setRegisterDismissed] = useState(false);
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);

  useEffect(() => {
    setAnalyticsLocation(locationSlug);
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/session?location=${encodeURIComponent(locationSlug)}`,
        );
        const data = await res.json();
        if (cancelled) return;
        if (data.error) {
          setError(data.error);
          setLoadingSession(false);
          return;
        }
        setSegments(data.segments || []);
        setCampaignEnabled(data.campaignEnabled !== false);
        setWhatsappNumber(data.whatsappNumber || "+250790533144");
        setWebsiteUrl(data.websiteUrl || "https://homehelp.rw");
        setAds(
          Array.isArray(data.ads)
            ? data.ads.map(
                (a: {
                  src?: string;
                  imageUrl?: string;
                  alt?: string;
                  title?: string;
                  linkUrl?: string | null;
                  ctaLabel?: string;
                }) => ({
                  src: a.src || a.imageUrl || "/ads1.png",
                  alt: a.alt || a.title || "Offer",
                  title: a.title,
                  linkUrl: a.linkUrl,
                  ctaLabel: a.ctaLabel || "Reach out",
                }),
              )
            : [],
        );
        if (data.location) {
          setBranding({
            slug: data.location.slug || locationSlug,
            name: data.location.name || "HomeHelp",
            logoUrl: data.location.logoUrl || "/homehelp-logo.png",
            partnerLogoUrl: data.location.partnerLogoUrl ?? null,
            partnerName: data.location.partnerName ?? null,
            showPartnership: data.location.showPartnership !== false,
            headline: data.location.headline || "Spin The Wheel",
            subheadline:
              data.location.subheadline ||
              "Win free coffee or snacks from HomeHelp.",
            primaryColor: data.location.primaryColor || "#1f6b45",
            accentColor: data.location.accentColor || "#c41e3a",
            backgroundColor: data.location.backgroundColor || "#0b1c3a",
            surfaceColor: data.location.surfaceColor || "#102448",
          });
        }
        if (data.participant) {
          setParticipant(data.participant);
        }

        const preview =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("preview")
            : null;
        if (preview === "congrats" || preview === "thanks") {
          const name = data.participant?.firstName || "Alex";
          setParticipant((prev) =>
            prev ?? {
              firstName: name,
              fullName: `${name} Preview`,
              playsRemaining: 1,
              maxPlaysPerDay: 2,
            },
          );
          setResult(
            preview === "congrats"
              ? {
                  won: true,
                  segmentKey: "free_coffee",
                  segmentIndex: 0,
                  prize: {
                    id: "preview",
                    name: "Free Coffee",
                    description:
                      "Enjoy a complimentary coffee at the HomeHelp stand.",
                    claimInstructions:
                      "Show this screen to HomeHelp staff to claim your free coffee.",
                  },
                  playsRemaining: 1,
                  firstName: name,
                }
              : {
                  won: false,
                  segmentKey: "try_again",
                  segmentIndex: 2,
                  prize: null,
                  playsRemaining: 1,
                  firstName: name,
                },
          );
        } else if (preview === "discover") {
          setShowDiscover(true);
        } else if (preview === "howto") {
          setShowHowTo(true);
        }
      } catch {
        // keep defaults
      } finally {
        if (!cancelled) setLoadingSession(false);
      }
    })();
    track("page_view");
    return () => {
      cancelled = true;
    };
  }, [locationSlug]);

  const openRegister = useCallback(() => {
    setRegisterDismissed(false);
    track("register_open");
  }, []);

  const closeRegister = useCallback(() => {
    setRegisterDismissed(true);
  }, []);

  const handleRegistered = (p: Participant) => {
    setParticipant(p);
    setRegisterDismissed(false);
    setResult(null);
    setError(null);
    track("register_success");
    try {
      if (window.localStorage.getItem(HOWTO_KEY) === "1") return;
    } catch {
      // show howto anyway
    }
    setShowHowTo(true);
    track("howto_view");
  };

  const closeHowTo = useCallback(() => {
    setShowHowTo(false);
    try {
      window.localStorage.setItem(HOWTO_KEY, "1");
    } catch {
      // ignore
    }
  }, []);

  const resetToRegister = useCallback((message?: string) => {
    setParticipant(null);
    setRegisterDismissed(false);
    setResult(null);
    setTargetIndex(null);
    pendingResultRef.current = null;
    setSpinning(false);
    setShowHowTo(false);
    setError(message ?? null);
    void fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
  }, []);

  const handleSpin = async () => {
    if (spinning) return;

    if (!participant) {
      track("unlock_prompt");
      setShowUnlockPrompt(true);
      return;
    }

    track("spin_click");

    if (result) {
      setError("Tap Try again to use your next spin.");
      return;
    }

    if (participant.playsRemaining <= 0) {
      setError("You've used both spins for today. Come back tomorrow!");
      return;
    }

    if (!campaignEnabled) {
      setError("The campaign is temporarily paused.");
      return;
    }

    setError(null);
    setSpinning(true);
    setTargetIndex(null);
    pendingResultRef.current = null;

    try {
      const res = await fetch("/api/spin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationSlug }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSpinning(false);
        if (res.status === 401) {
          resetToRegister(data.error || "Please register before spinning.");
          return;
        }
        setError(data.error || "Could not spin");
        return;
      }
      pendingResultRef.current = data.result;
      setTargetIndex(data.result.segmentIndex);
      setParticipant((prev) =>
        prev ? { ...prev, playsRemaining: data.result.playsRemaining } : prev,
      );
    } catch {
      setError("Network error. Please try again.");
      setSpinning(false);
    }
  };

  const maybeShowAd = useCallback(() => {
    if (ads.length === 0) return;
    try {
      const last = Number(window.localStorage.getItem(AD_COOLDOWN_KEY) || "0");
      if (Number.isFinite(last) && Date.now() - last < AD_COOLDOWN_MS) return;
    } catch {
      // show anyway
    }
    const pick = ads[Math.floor(Math.random() * ads.length)] || null;
    setActiveAd(pick);
    track("ad_view");
    window.setTimeout(() => setShowAd(true), 450);
  }, [ads]);

  const maybeShowDiscover = useCallback(() => {
    try {
      if (window.localStorage.getItem(DISCOVER_KEY) === "1") {
        maybeShowAd();
        return;
      }
    } catch {
      // show anyway
    }
    track("discover_view");
    window.setTimeout(() => setShowDiscover(true), 400);
  }, [maybeShowAd]);

  const handleSpinComplete = useCallback(() => {
    setSpinning(false);
    const finalResult = pendingResultRef.current;
    if (!finalResult) return;
    track(finalResult.won ? "result_win" : "result_lose", {
      segmentKey: finalResult.segmentKey,
    });
    setResult(finalResult);
  }, []);

  const clearResult = useCallback(() => {
    setResult(null);
    setTargetIndex(null);
    pendingResultRef.current = null;
    setError(null);
  }, []);

  const closeResultModal = useCallback(() => {
    const wasWin = Boolean(result?.won);
    clearResult();
    // Ads after every spin; wins still get discover first (once), then ad
    if (wasWin) maybeShowDiscover();
    else maybeShowAd();
  }, [clearResult, maybeShowDiscover, maybeShowAd, result?.won]);

  const closeDiscover = useCallback(() => {
    setShowDiscover(false);
    try {
      window.localStorage.setItem(DISCOVER_KEY, "1");
    } catch {
      // ignore
    }
    maybeShowAd();
  }, [maybeShowAd]);

  const closeAd = useCallback(() => {
    setShowAd(false);
    try {
      window.localStorage.setItem(AD_COOLDOWN_KEY, String(Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const showRegister =
    !participant && !loadingSession && !registerDismissed;

  const themeStyle = {
    ["--hh-pine" as string]: branding.primaryColor,
    ["--hh-pine-deep" as string]: branding.primaryColor,
    ["--hh-accent" as string]: branding.accentColor,
    ["--hh-navy" as string]: branding.backgroundColor,
    ["--hh-navy-mid" as string]: branding.surfaceColor,
    ["--apple-bg" as string]: branding.backgroundColor,
  };

  return (
    <div className="festive-scene" style={themeStyle}>
      <div
        className="festive-sky"
        aria-hidden
        style={{
          background: `radial-gradient(ellipse 80% 45% at 50% -5%, rgba(90, 140, 220, 0.28), transparent 60%), linear-gradient(180deg, ${branding.surfaceColor} 0%, ${branding.backgroundColor} 45%, #081530 100%)`,
        }}
      />
      <Snowfall />

      <div className="app-shell clean festive">
        {loadingSession ? (
          <PageSkeleton />
        ) : (
          <>
            <header
              className={
                branding.showPartnership && branding.partnerLogoUrl
                  ? "festive-brand partnership"
                  : "festive-brand"
              }
            >
              {branding.showPartnership && branding.partnerLogoUrl ? (
                <>
                  <p className="partnership-label">In partnership</p>
                  <div className="partnership-logos">
                    <img
                      src={branding.logoUrl}
                      alt={branding.name}
                      className="festive-brand-logo"
                      width={80}
                      height={80}
                    />
                    <span className="partnership-amp" aria-hidden="true">
                      ×
                    </span>
                    <img
                      src={branding.partnerLogoUrl}
                      alt={branding.partnerName || "Partner"}
                      className="festive-brand-logo partnership-amigo"
                      width={140}
                      height={80}
                    />
                  </div>
                </>
              ) : (
                <img
                  src={branding.logoUrl}
                  alt={branding.name}
                  className="festive-brand-logo"
                  width={80}
                  height={80}
                />
              )}
            </header>

            <section className="intro">
              <h1>{branding.headline}</h1>
              <p>{branding.subheadline}</p>
            </section>

            {!campaignEnabled && (
              <p className="form-error">The campaign is temporarily paused.</p>
            )}

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <SpinWheel
              segments={segments}
              spinning={spinning}
              targetIndex={targetIndex}
              onSpin={handleSpin}
              onComplete={handleSpinComplete}
              disabled={
                !participant ||
                !campaignEnabled ||
                !!result ||
                showHowTo ||
                participant.playsRemaining <= 0
              }
              playsRemaining={participant?.playsRemaining ?? 0}
              showPlays={Boolean(participant) && !showHowTo}
            />

            {result && participant && (
              <ResultScreen
                won={result.won}
                firstName={result.firstName}
                prize={result.prize}
                whatsappNumber={whatsappNumber}
                websiteUrl={websiteUrl}
                logoUrl={branding.logoUrl}
                playsRemaining={result.playsRemaining}
                onPlayAgain={clearResult}
                onClose={closeResultModal}
              />
            )}

            {participant && (
              <HomeHelpDiscover
                open={showDiscover}
                onClose={closeDiscover}
                whatsappNumber={whatsappNumber}
                websiteUrl={websiteUrl}
                firstName={participant.firstName}
              />
            )}

            <footer className="festive-footer">
              <nav className="festive-footer-links" aria-label="Footer">
                {participant ? (
                  <button
                    type="button"
                    className="festive-footer-link"
                    onClick={() => resetToRegister()}
                  >
                    Change details
                  </button>
                ) : (
                  <button
                    type="button"
                    className="festive-footer-link"
                    onClick={openRegister}
                  >
                    Enter details
                  </button>
                )}
                <button
                  type="button"
                  className="festive-footer-link"
                  onClick={() => setShowHowTo(true)}
                >
                  How to play
                </button>
                <a
                  className="festive-footer-link"
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Website
                </a>
                <a
                  className="festive-footer-link"
                  href={`https://wa.me/${whatsappNumber.replace(/\D/g, "")}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  WhatsApp
                </a>
                {ads.length > 0 ? (
                  <button
                    type="button"
                    className="festive-footer-link"
                    onClick={() => {
                      const pick =
                        ads[Math.floor(Math.random() * ads.length)] || null;
                      setActiveAd(pick);
                      setShowAd(true);
                      track("ad_view");
                    }}
                  >
                    Offers
                  </button>
                ) : null}
              </nav>
            </footer>
          </>
        )}

        <UnlockPromptModal
          open={showUnlockPrompt}
          onClose={() => setShowUnlockPrompt(false)}
          onEnterDetails={() => {
            setShowUnlockPrompt(false);
            openRegister();
          }}
        />
        <RegisterModal
          open={showRegister}
          locationSlug={locationSlug}
          headline={branding.headline}
          onSuccess={handleRegistered}
          onClose={closeRegister}
        />
        <HowToPlay
          open={showHowTo}
          onContinue={closeHowTo}
          firstName={participant?.firstName}
        />
        <AdModal
          open={showAd}
          onClose={closeAd}
          websiteUrl={websiteUrl}
          whatsappNumber={whatsappNumber}
          ad={activeAd}
        />
      </div>
    </div>
  );
}
