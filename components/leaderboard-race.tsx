"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatDate, formatSignedMoney } from "@/lib/format";
import { raceSnapshot, type RaceFrame } from "@/lib/leaderboard-race";
import { cn } from "@/lib/utils";

const DURATION = 30_000;
const END_HOLD = 1_000;
const ROW_HEIGHT = 35;

export function LeaderboardRace({ frames }: { frames: RaceFrame[] }) {
  const [progress, setProgress] = useState(0);
  const startRef = useRef(0);
  const snapshot = raceSnapshot(frames, progress);
  const canPlay = frames.length > 1;

  const domain = useMemo(() => {
    let min = 0, max = 0;
    for (const frame of frames) for (const player of frame.players) {
      min = Math.min(min, player.profit);
      max = Math.max(max, player.profit);
    }
    return { min, span: Math.max(1, max - min), zero: -min / Math.max(1, max - min) * 100 };
  }, [frames]);

  useEffect(() => {
    if (!canPlay) return;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let request = 0;
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - startRef.current) % (DURATION + END_HOLD);
      setProgress(Math.min(1, elapsed / DURATION));
      request = requestAnimationFrame(tick);
    };
    function updateMotion() {
      cancelAnimationFrame(request);
      if (motionPreference.matches) {
        setProgress(1);
      } else {
        startRef.current = performance.now();
        setProgress(0);
        request = requestAnimationFrame(tick);
      }
    }
    updateMotion();
    motionPreference.addEventListener("change", updateMotion);
    return () => {
      cancelAnimationFrame(request);
      motionPreference.removeEventListener("change", updateMotion);
    };
  }, [canPlay]);

  function seek(value: number) {
    startRef.current = performance.now() - value * DURATION;
    setProgress(value);
  }

  return (
    <section aria-labelledby="leaderboard-race-heading" className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="leaderboard-race-heading" className="text-lg font-semibold tracking-tight">Cash game leaderboard</h2>
        {snapshot && <time dateTime={snapshot.date} className="numeric text-sm font-semibold tracking-tight">{formatDate(snapshot.date)}</time>}
      </div>
      {snapshot ? <>
        <div className="mt-4 border-t" />
        <div className="relative mt-3" style={{ height: ROW_HEIGHT * Math.min(10, frames.at(-1)?.players.length ?? 0) }}>
          {snapshot.players.map((_, rank) => <span key={rank} className="numeric absolute left-0 flex w-4 items-center justify-end text-[10px] text-muted-foreground" style={{ top: rank * ROW_HEIGHT, height: ROW_HEIGHT }}>{rank + 1}</span>)}
          {snapshot.players.map((player, rank) => {
            const width = Math.abs(player.profit) / domain.span * 100;
            const left = player.profit >= 0 ? domain.zero : domain.zero - width;
            return (
              <div key={player.name} className="absolute inset-x-0 top-0 grid grid-cols-[5.5rem_minmax(0,1fr)_4.75rem] items-center gap-2 sm:grid-cols-[6rem_minmax(0,1fr)_5.5rem]" style={{ height: ROW_HEIGHT, transform: `translateY(${snapshot.positions[player.name] * ROW_HEIGHT}px)` }}>
                <div className="flex min-w-0 items-center pl-6">
                  <span className="truncate text-xs font-semibold sm:text-sm" title={player.name}>{player.name}</span>
                </div>
                <div className="relative h-6 rounded-sm bg-muted/50">
                  <div className="absolute inset-y-0 z-10 w-px bg-muted-foreground/40" style={{ left: `${domain.zero}%` }} />
                  <div className={cn("absolute inset-y-0 rounded-sm", player.profit < 0 ? "bg-negative/80" : rank === 0 ? "bg-emerald-600" : "bg-primary/75")} style={{ left: `${left}%`, width: `${width}%` }} />
                </div>
                <span className={cn("numeric text-right text-xs font-semibold sm:text-sm", player.profit < 0 ? "text-negative" : player.profit > 0 ? "text-positive" : "text-muted-foreground")}>{formatSignedMoney(Math.round(player.profit * 100) / 100)}</span>
              </div>
            );
          })}
        </div>
        {canPlay && <div className="mt-auto flex justify-center pt-4">
          <input aria-label="Race timeline" aria-valuetext={formatDate(snapshot.date)} type="range" min={0} max={1000} value={Math.round(progress * 1000)} onChange={(event) => seek(Number(event.target.value) / 1000)} className="h-4 w-44 max-w-full cursor-pointer accent-[var(--primary)] sm:w-56" />
        </div>}
      </> : <p className="mt-6 rounded-lg bg-muted p-4 text-sm text-muted-foreground">No completed cash games yet.</p>}
    </section>
  );
}
