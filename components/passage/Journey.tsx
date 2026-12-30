"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { COPY } from "@/content/copy";
import type { Locale } from "@/content/levels";
import { useDesk } from "@/lib/desk";
import { readSetting, resolveGraphics } from "@/lib/graphics";
import { journey, STOPS, travelLength, useExperience } from "@/lib/store";
import { Plates } from "./Plates";
import { Plinth } from "./Plinth";

// three.js is only downloaded when the live passage is actually going to run.
const PassageCanvas = dynamic(() => import("./PassageCanvas"), { ssr: false });

/** A failed texture or shader must never take the page down with it. */
class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Journey({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const track = useRef<HTMLDivElement>(null);
  const headline = useRef<HTMLDivElement>(null);
  const stop = useExperience((s) => s.stop);
  const setStop = useExperience((s) => s.setStop);
  const [plateStop, setPlateStop] = useState<number | null>(null);

  // Render aid: ?plate=N locks the passage at stop N so still images of each stop can be captured.
  // It has no effect on normal browsing and is never linked from the UI.
  useEffect(() => {
    const q = Number(new URLSearchParams(location.search).get("plate") ?? NaN);
    if (Number.isInteger(q) && q >= 0 && q < STOPS) setPlateStop(q);
  }, []);

  const lockedStop = plateStop ?? stop;
  const graphics = useExperience((s) => s.graphics);
  const setGraphics = useExperience((s) => s.setGraphics);
  const resolved = useExperience((s) => s.resolved);
  const setResolved = useExperience((s) => s.setResolved);
  const fallback = useExperience((s) => s.fallback);
  const setFallback = useExperience((s) => s.setFallback);
  const loadDesk = useDesk((s) => s.load);
  const [ready, setReady] = useState(false);
  const [onScreen, setOnScreen] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [detected, setDetected] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const losses = useRef(0);

  useEffect(() => {
    setGraphics(readSetting());
    loadDesk();
    setDetected(true);
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [loadDesk, setGraphics]);

  useEffect(() => {
    if (!detected) return;
    const { quality, supported } = resolveGraphics(graphics);
    losses.current = 0;
    setReady(false);
    setResolved(quality);
    setFallback(supported ? "none" : "unsupported");
  }, [detected, graphics, setFallback, setResolved]);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const context = gsap.context(() => {
      ScrollTrigger.create({
        trigger: track.current,
        start: "top top",
        end: () => `+=${track.current ? travelLength(track.current) : 0}`,
        onUpdate: (self) => {
          journey.progress = plateStop === null ? self.progress : plateStop / (STOPS - 1);
          if (plateStop === null) setStop(Math.round(self.progress * (STOPS - 1)));
        },
        onRefresh: (self) => {
          journey.progress = plateStop === null ? self.progress : plateStop / (STOPS - 1);
          if (plateStop === null) setStop(Math.round(self.progress * (STOPS - 1)));
        },
      });
      gsap.fromTo(
        headline.current,
        { autoAlpha: 1, y: 0 },
        {
          autoAlpha: 0,
          y: reduced ? 0 : -48,
          ease: "none",
          scrollTrigger: { trigger: track.current, start: "top top-=4%", end: "top top-=45%", scrub: true },
        },
      );
      if (!reduced) {
        gsap.from("[data-line]", { yPercent: 105, duration: 1.1, stagger: 0.12, ease: "power3.out", delay: 0.15 });
      }
    });
    return () => context.revert();
  }, [reduced, setStop, plateStop]);

  useEffect(() => {
    // Stop drawing as soon as the page has risen over the picture, or the tab is hidden.
    const finder = document.getElementById("courses");
    let covered = false;
    const refresh = () => setOnScreen(!covered && !document.hidden);
    const observer = new IntersectionObserver(
      ([entry]) => {
        covered = entry.isIntersecting || entry.boundingClientRect.top < 0;
        refresh();
      },
      { rootMargin: "0px 0px -92% 0px" },
    );
    if (finder) observer.observe(finder);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)");
    const move = (event: PointerEvent) => {
      if (!fine.matches || event.pointerType === "touch") return;
      journey.pointerX = (event.clientX / window.innerWidth) * 2 - 1;
      journey.pointerY = 1 - (event.clientY / window.innerHeight) * 2;
    };
    const leave = () => {
      journey.pointerX = 0;
      journey.pointerY = 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);

  const giveUp = useCallback(() => {
    setFallback("lost");
    setResolved("light");
  }, [setFallback, setResolved]);

  // One lost context is rebuilt behind the still image; a second means the device cannot hold it.
  const recover = useCallback(() => {
    losses.current += 1;
    setReady(false);
    if (losses.current > 1) giveUp();
    else setAttempt((n) => n + 1);
  }, [giveUp]);

  // The track changes height with the graphics setting, so the scroll range is measured again.
  useEffect(() => { if(resolved) ScrollTrigger.refresh(); }, [resolved]);

  const live = resolved === "standard" || resolved === "cinematic";
  return (
    <>
      <section aria-label={t.passage.label} className="sticky top-0 flex h-svh flex-col overflow-hidden bg-charcoal pt-(--header)">
        <div className="relative min-h-0 grow overflow-hidden">
          {(!live || !ready) && <Plates stop={lockedStop} locale={locale} posterOnly={live || resolved === null} />}
          {live && (
            <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} data-testid="passage-canvas" data-quality={resolved} data-ready={ready}>
              <SceneBoundary key={`${resolved}-${attempt}`} onError={giveUp}>
                <PassageCanvas quality={resolved} active={onScreen || plateStop !== null} reduced={reduced} rtl={locale === "fa"} onReady={() => setReady(true)} onLost={recover} />
              </SceneBoundary>
            </div>
          )}

          <div ref={headline} hidden={plateStop !== null} className="passage-title pointer-events-none absolute inset-0 flex flex-col justify-end px-5 pb-6 text-ivory md:justify-center md:px-10 md:pb-0">
            <h1 className="display text-[clamp(2.35rem,5.1vw,6.25rem)]">
              {t.headline.map((line) => (
                <span key={line} className="block overflow-hidden pb-[0.12em]">
                  <span data-line className="block">
                    {line}
                  </span>
                </span>
              ))}
            </h1>
            <p className="mt-3 text-gold md:mt-6 md:text-xl">{t.academy}</p>
          </div>

          {live && !ready && (
            <p role="status" className="kindle absolute end-5 top-4 text-sm text-gold md:end-10">
              {t.passage.loading}
            </p>
          )}
          {fallback !== "none" && !live && (
            <p role="status" className="absolute inset-x-0 top-0 bg-charcoal px-5 py-2 text-sm text-ivory md:px-10">
              {t.passage.fallback[fallback]}
            </p>
          )}
        </div>
        <Plinth locale={locale} />
      </section>
      {/* The page simply scrolls past this; nothing intercepts the wheel or touch. */}
      <div id="passage-track" ref={track} className={`-mt-[100svh] ${live ? "h-[820svh]" : "h-[560svh]"}`} aria-hidden="true" />
    </>
  );
}
