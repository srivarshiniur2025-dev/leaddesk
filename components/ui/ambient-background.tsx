"use client";

import { useEffect, useRef } from "react";

export function AmbientBackground() {
  return (
    <div className="ops-ambient" aria-hidden="true">
      <div className="ops-ambient-glow top-[-8%] right-[-6%] h-72 w-72 bg-[#2e73f7]/28" />
      <div className="ops-ambient-glow bottom-[8%] left-[-8%] h-80 w-80 bg-[#8f43e3]/26" />
      <div className="ops-ambient-glow top-[18%] left-[42%] h-64 w-64 bg-[#0bd1f6]/16" />
      <div className="ops-ambient-beam top-[8%] left-[-8%]" />
      <div className="ops-ambient-beam right-[-10%] bottom-[18%] rotate-[18deg]" />
      <div className="ops-ambient-stars" />
    </div>
  );
}

export function DecorativeOrb({ className }: { className?: string }) {
  return <GlassCube className={className} />;
}

export function GlassCube({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const tiltRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = tiltRef.current;
    if (!node) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) return;

    function onMove(event: MouseEvent) {
      const x = (event.clientX / window.innerWidth - 0.5) * 10;
      const y = (0.5 - event.clientY / window.innerHeight) * 10;
      node?.style.setProperty("--tilt-x", `${y.toFixed(2)}deg`);
      node?.style.setProperty("--tilt-y", `${x.toFixed(2)}deg`);
    }

    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  return (
    <div className={className} aria-hidden="true">
      <div className={compact ? "ops-cube-scene ops-cube-scene-compact" : "ops-cube-scene"}>
        <div className="ops-orbit" />
        <div className="ops-orbit ops-orbit-alt" />
        <span className="ops-orbit-dot" />
        <div className="ops-cube-pedestal" />
        <div ref={tiltRef} className="ops-cube-tilt">
          <div className="ops-cube-float">
            <div className="ops-cube">
              <div className="ops-cube-face ops-cube-face-front" />
              <div className="ops-cube-face ops-cube-face-back" />
              <div className="ops-cube-face ops-cube-face-right" />
              <div className="ops-cube-face ops-cube-face-left" />
              <div className="ops-cube-face ops-cube-face-top" />
              <div className="ops-cube-face ops-cube-face-bottom" />
              <div className="ops-cube-core" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
