"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SpinWheel, WheelSegment } from "./SpinWheel";
import { ResultScreen } from "./ResultScreen";
import { HomeHelpDiscover } from "./HomeHelpDiscover";
import { RegisterModal } from "./RegisterModal";
import { HowToPlay } from "./HowToPlay";
import { Snowfall } from "./Snowfall";
import { AdModal } from "./AdModal";
import { PageSkeleton } from "./PageSkeleton";
import { UnlockPromptModal } from "./UnlockPromptModal";
import { track } from "@/lib/analytics";

const DISCOVER_KEY = "hh_discover_seen";
const AD_COOLDOWN_KEY = "hh_ad_last";
const AD_COOLDOWN_MS = 12_000; // avoid double-open; still show often between spins
const HOWTO_KEY = "hh_howto_seen";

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

export function SpinApp() {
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
  const [showDiscover, setShowDiscover] = useState(false);
  const [showAd, setShowAd] = useState(false);
  const [showHowTo, setShowHowTo] = useState(false);
  const [registerDismissed, setRegisterDismissed] = useState(false);
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/session");
        const data = await res.json();
        if (cancelled) return;
        setSegments(data.segments || []);
        setCampaignEnabled(data.campaignEnabled !== false);
        setWhatsappNumber(data.whatsappNumber || "+250790533144");
        setWebsiteUrl(data.websiteUrl || "https://homehelp.rw");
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
  }, []);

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
      const res = await fetch("/api/spin", { method: "POST" });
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
    try {
      const last = Number(window.localStorage.getItem(AD_COOLDOWN_KEY) || "0");
      if (Number.isFinite(last) && Date.now() - last < AD_COOLDOWN_MS) return;
    } catch {
      // show anyway
    }
    track("ad_view");
    window.setTimeout(() => setShowAd(true), 450);
  }, []);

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

  return (
    <div className="festive-scene">
      <div className="festive-sky" aria-hidden />
      <Snowfall />

      <div className="app-shell clean festive">
        {loadingSession ? (
          <PageSkeleton />
        ) : (
          <>
            <header className="festive-brand">
              <img
                src="/homehelp-xmas.png"
                alt="HomeHelp"
                className="festive-brand-logo"
                width={80}
                height={80}
              />
            </header>

            <section className="intro">
              <h1>Spin The Wheel</h1>
              <p>Win free coffee or snacks from HomeHelp.</p>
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
                <button
                  type="button"
                  className="festive-footer-link"
                  onClick={() => setShowAd(true)}
                >
                  Offers
                </button>
              </nav>
              <p className="festive-footer-copy">
                © {new Date().getFullYear()} HomeHelp. Making Everyday Living
                Easier.
              </p>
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
        />
      </div>
    </div>
  );
}
