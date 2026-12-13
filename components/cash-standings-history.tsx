"use client";

import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { formatMoney, formatSignedMoney } from "@/lib/format";
import { getStandingsRankColor, getStandingsWindow, STANDINGS_WINDOW_SIZE, type CashStandingsHistory, type CashProfitSeries } from "@/lib/cash-standings-history";
import { cn } from "@/lib/utils";

const ROW_HEIGHT = 30;
const LIST_TOP = 36;
const LIST_WIDTH = 232;
const MOBILE_HEIGHT = 270;

function axisScale(players: readonly CashProfitSeries[]) {
  let minimum = 0, maximum = 0;
  for (const player of players) for (const value of player.values) {
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  const rough = Math.max(10, (maximum - minimum) / 5);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10) * magnitude;
  const low = Math.floor(minimum / step) * step;
  const high = Math.max(low + step, Math.ceil(maximum / step) * step);
  return { low, high, ticks: Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step) };
}

const dateTick = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function CashStandingsHistoryChart({ history }: { history: CashStandingsHistory }) {
  const { dates, players } = history;
  const [offset, setOffset] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [width, setWidth] = useState(1100);
  const [touchOnly, setTouchOnly] = useState(false);
  const [initialAnimation, setInitialAnimation] = useState(true);
  const container = useRef<HTMLDivElement>(null);
  const rankWindow = getStandingsWindow(players, offset);
  const visibleNames = new Set(rankWindow.players.map((player) => player.name));
  const highlighted = active && visibleNames.has(active) ? active : null;
  const wide = width >= 740;
  const tapMode = !wide || touchOnly;
  const listHeight = Math.min(STANDINGS_WINDOW_SIZE, players.length) * ROW_HEIGHT;
  const desktopHeight = Math.max(350, LIST_TOP + listHeight + 42);
  const chartWidth = Math.max(180, width - (wide ? LIST_WIDTH : 0));
  const chartHeight = wide ? desktopHeight : MOBILE_HEIGHT;
  const plotLeft = chartWidth < 350 ? 43 : 52;
  const plotRight = Math.max(plotLeft + 1, chartWidth - (wide ? 60 : 12));
  const plotTop = 12;
  const plotBottom = chartHeight - 32;
  const scale = axisScale(rankWindow.players);
  const timestamps = useMemo(() => dates.map((date) => Date.parse(`${date}T00:00:00Z`)), [dates]);
  const first = timestamps[0] ?? 0;
  const last = timestamps.at(-1) ?? first;
  const x = (time: number) => plotLeft + (time - first) / Math.max(1, last - first) * (plotRight - plotLeft);
  const y = (value: number) => plotBottom - (value - scale.low) / (scale.high - scale.low) * (plotBottom - plotTop);
  const tickCount = Math.min(dates.length, Math.max(2, Math.floor((plotRight - plotLeft) / 95) + 1));
  const dateIndices = Array.from({ length: tickCount }, (_, i) => Math.round(i / Math.max(1, tickCount - 1) * (dates.length - 1)));

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const update = () => setWidth(Math.max(180, Math.round(element.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const touch = window.matchMedia("(hover: none), (pointer: coarse)");
    const update = () => setTouchOnly(touch.matches);
    update();
    touch.addEventListener("change", update);
    const timer = window.setTimeout(() => setInitialAnimation(false), 2500);
    return () => {
      touch.removeEventListener("change", update);
      window.clearTimeout(timer);
    };
  }, []);

  function move(direction: number) {
    setActive(null);
    setInitialAnimation(false);
    setOffset((current) => getStandingsWindow(players, current + direction).start);
  }

  const plotPlayers = rankWindow.players.map((player, index) => ({ player, index, rank: rankWindow.start + index }));

  return (
    <section aria-labelledby="cash-history-heading" className="pb-5 sm:pb-7">
      {players.length > 0 ? (
        <div ref={container} className="grid w-full min-w-0 grid-cols-1 min-[772px]:grid-cols-[minmax(0,1fr)_232px]">
          <div className="h-[270px] min-w-0 min-[772px]:h-[var(--cash-chart-height)]" style={{ "--cash-chart-height": `${desktopHeight}px` } as CSSProperties}>
            <svg width="100%" height="100%" viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label="Cumulative cash-game net profit over time for the visible ranked players" className="block overflow-visible">
              {scale.ticks.map((tick) => (
                <g key={tick}>
                  <line x1={plotLeft} x2={plotRight} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? "var(--muted-foreground)" : "var(--border)"} strokeOpacity={tick === 0 ? 0.55 : 0.85} strokeDasharray={tick === 0 ? "4 4" : undefined} />
                  <text x={plotLeft - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle" fill="var(--muted-foreground)" fontSize={10.5} className="numeric">{formatMoney(tick)}</text>
                </g>
              ))}
              {dateIndices.map((index, i) => (
                <text key={index} x={x(timestamps[index])} y={chartHeight - 10} textAnchor={i === 0 ? "start" : i === dateIndices.length - 1 ? "end" : "middle"} fill="var(--muted-foreground)" fontSize={10.5}>{dateTick.format(new Date(timestamps[index]))}</text>
              ))}
              {plotPlayers.map(({ player, index, rank }) => {
                const color = getStandingsRankColor(rank, players.length);
                const dimmed = highlighted !== null && highlighted !== player.name;
                const emphasized = highlighted === player.name;
                const animate = initialAnimation && rank < STANDINGS_WINDOW_SIZE;
                const endY = y(player.values.at(-1) ?? 0);
                const labelY = LIST_TOP + (index + 0.5) * ROW_HEIGHT;
                const path = player.values.map((value, i) => `${i === 0 ? "M" : "L"}${x(timestamps[i]).toFixed(2)},${y(value).toFixed(2)}`).join(" ");
                return (
                  <g key={player.name} opacity={dimmed ? 0.12 : 1} className="transition-opacity duration-200">
                    <path d={path} pathLength={1} fill="none" stroke={color} strokeWidth={emphasized ? 3.5 : 1.9} strokeLinejoin="round" strokeLinecap="round" className={cn("cash-history-line", animate && "cash-history-line-draw")} style={{ animationDelay: `${rank * 35}ms` }} />
                    <g className={animate ? "cash-history-end" : undefined} style={{ animationDelay: `${1550 + rank * 35}ms` }}>
                      {wide && <path d={`M${plotRight},${endY} C${plotRight + 22},${endY} ${chartWidth - 26},${labelY} ${chartWidth},${labelY}`} fill="none" stroke={color} strokeWidth={emphasized ? 1.7 : 1.1} strokeDasharray="2.5 3.5" opacity={emphasized ? 0.95 : 0.55} />}
                      <circle cx={plotRight} cy={endY} r={emphasized ? 4 : 2.7} fill={color} stroke="var(--background)" strokeWidth={1} />
                    </g>
                    {!tapMode && <path d={path} fill="none" stroke="transparent" strokeWidth={10} onPointerEnter={() => setActive(player.name)} onPointerLeave={() => setActive(null)} className="pointer-events-auto" />}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="mt-2 min-w-0 min-[772px]:mt-0">
            <h1 id="cash-history-heading" className="flex h-9 items-center px-2 text-xl font-semibold tracking-tight">Standings</h1>
            <div className="overflow-hidden" style={{ height: listHeight }}>
              <ol className="transition-transform duration-300 ease-out" style={{ transform: `translateY(-${rankWindow.start * ROW_HEIGHT}px)` }}>
                {players.map((player, rank) => {
                  const visible = visibleNames.has(player.name);
                  const emphasized = highlighted === player.name;
                  const color = getStandingsRankColor(rank, players.length);
                  const rowClass = cn("grid h-7 w-full grid-cols-[0.45rem_1.35rem_minmax(0,1fr)_auto] items-center gap-1.5 rounded-md px-2 text-left text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", emphasized && "bg-accent", highlighted && !emphasized && "opacity-40");
                  const row = <>
                    <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
                    <span className="numeric text-right text-xs text-muted-foreground">{rank + 1}</span>
                    <span className="truncate font-semibold" title={player.name}>{player.name}</span>
                    <span className={cn("numeric whitespace-nowrap text-xs font-semibold", player.netProfit > 0 ? "text-positive" : player.netProfit < 0 ? "text-negative" : "text-muted-foreground")}>{formatSignedMoney(player.netProfit)}</span>
                  </>;
                  return (
                    <li key={player.name} aria-hidden={!visible || undefined} style={{ height: ROW_HEIGHT }} className="flex items-center">
                      {tapMode ? (
                        <button type="button" tabIndex={visible ? undefined : -1} aria-pressed={emphasized} onClick={() => setActive((current) => current === player.name ? null : player.name)} className={rowClass}>{row}</button>
                      ) : (
                        <Link href={`/players/${player.slug}?mode=cash-games`} tabIndex={visible ? undefined : -1} onPointerEnter={() => setActive(player.name)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(player.name)} onBlur={() => setActive(null)} className={rowClass}>{row}</Link>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
            {rankWindow.maxOffset > 0 && <div className="mt-2 flex items-center justify-center gap-2">
              <button type="button" aria-label="Show higher-ranked players" onClick={() => move(-1)} disabled={rankWindow.start === 0} className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-primary disabled:opacity-25"><ChevronUp className="size-5" /></button>
              <button type="button" aria-label="Show lower-ranked players" onClick={() => move(1)} disabled={rankWindow.start === rankWindow.maxOffset} className="grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-primary disabled:opacity-25"><ChevronDown className="size-5" /></button>
            </div>}
          </div>
        </div>
      ) : <div><h1 id="cash-history-heading" className="text-xl font-semibold tracking-tight">Standings</h1><p className="py-12 text-center text-sm text-muted-foreground">No cash-game standings yet.</p></div>}
    </section>
  );
}
