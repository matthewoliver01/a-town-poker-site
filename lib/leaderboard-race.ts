import type { CashGame, Tournament } from "./poker-types";

export type RaceMode = "cash" | "tournaments" | "overall";
export type RacePlayer = { name: string; profit: number };
export type RaceFrame = { date: string; players: RacePlayer[] };
export type RaceSeries = { frames: RaceFrame[]; eventCount: number; attendance: Record<string, number> };
export type RaceHistory = Record<RaceMode, RaceSeries>;

/** Cumulative net profit after each completed event date, in chronological order. */
export function buildRaceHistory(cashGames: readonly CashGame[], tournaments: readonly Tournament[]): RaceHistory {
  const events = [
    ...cashGames.flatMap((event) => event.status === "completed" ? [{
      date: event.date, mode: "cash" as const,
      players: event.players.map((p) => ({ name: p.name, profit: p.amountAtEnd - p.amountBuyIn })),
    }] : []),
    ...tournaments.flatMap((event) => event.status === "completed" ? [{
      date: event.date, mode: "tournaments" as const,
      players: event.players.map((p) => ({ name: p.name, profit: p.placementPayout + p.bonusPayout - p.totalBuyIn })),
    }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const build = (mode: RaceMode): RaceSeries => {
    const totals = new Map<string, number>();
    const attendance = new Map<string, number>();
    const frames: RaceFrame[] = [];
    let eventCount = 0;
    for (const event of events) {
      if (mode !== "overall" && event.mode !== mode) continue;
      eventCount += 1;
      for (const name of new Set(event.players.map((p) => p.name))) {
        attendance.set(name, (attendance.get(name) ?? 0) + 1);
      }
      for (const p of event.players) {
        totals.set(p.name, (totals.get(p.name) ?? 0) + Math.round(p.profit * 100));
      }
      const frame = { date: event.date, players: [...totals].map(([name, cents]) => ({ name, profit: cents / 100 })) };
      if (frames.at(-1)?.date === event.date) frames[frames.length - 1] = frame;
      else frames.push(frame);
    }
    return { frames, eventCount, attendance: Object.fromEntries(attendance) };
  };
  return { cash: build("cash"), tournaments: build("tournaments"), overall: build("overall") };
}

export function filterRaceAttendance(series: RaceSeries, minimum: number): RaceFrame[] {
  return series.frames.map((frame) => ({
    ...frame,
    players: frame.players.filter((player) => (series.attendance[player.name] ?? 0) >= minimum),
  }));
}

export function defaultRaceMinimum(series: RaceSeries): number {
  return Math.ceil(series.eventCount / 4);
}

export type RaceDisplayFrame = RaceFrame & { positions: Record<string, number> };

const rankPlayers = (players: readonly RacePlayer[], limit: number) =>
  [...players].sort((a, b) => b.profit - a.profit || a.name.localeCompare(b.name)).slice(0, limit);

const ease = (value: number) => value * value * (3 - 2 * value);

/** Each event holds, resizes bars in place, then moves them to their new ranks. */
export function raceSnapshot(frames: readonly RaceFrame[], progress: number, limit = 10): RaceDisplayFrame | undefined {
  if (!frames.length) return undefined;
  const position = Math.max(0, Math.min(1, progress)) * (frames.length - 1);
  const index = Math.floor(position);
  const from = frames[index];
  const to = frames[Math.min(index + 1, frames.length - 1)];
  const fraction = position - index;
  const oldTop = rankPlayers(from.players, limit);
  const newTop = rankPlayers(to.players, limit);
  const ordered = (date: string, players: RacePlayer[]): RaceDisplayFrame => ({
    date, players, positions: Object.fromEntries(players.map((player, rank) => [player.name, rank])),
  });

  // Keep the prior result briefly, then spend most of the interval visibly animating.
  const holdEnd = 0.08;
  const resizeEnd = 0.43;
  const reorderEnd = 0.96;
  if (fraction < holdEnd || from === to) return ordered(from.date, oldTop);
  if (fraction >= reorderEnd) return ordered(to.date, newTop);

  const start = new Map(from.players.map((p) => [p.name, p.profit]));
  const end = new Map(to.players.map((p) => [p.name, p.profit]));
  const oldNames = new Set(oldTop.map((p) => p.name));
  // Fill unused rows with newcomers, without displacing anyone until reordering.
  const before = [...oldTop, ...newTop.filter((p) => !oldNames.has(p.name)).slice(0, limit - oldTop.length)];
  if (fraction < resizeEnd) {
    const amount = ease((fraction - holdEnd) / (resizeEnd - holdEnd));
    return ordered(to.date, before.map(({ name }) => {
      const prior = start.get(name) ?? 0;
      const next = end.get(name) ?? prior;
      return { name, profit: prior + (next - prior) * amount };
    }));
  }

  // Incoming top-ten players take the vacated rows; all visible bars hold their new lengths.
  const previousRanks = new Map(before.map((p, rank) => [p.name, rank]));
  const nextNames = new Set(newTop.map((p) => p.name));
  const vacantRanks = before.flatMap((p, rank) => nextNames.has(p.name) ? [] : [rank]);
  const amount = ease((fraction - resizeEnd) / (reorderEnd - resizeEnd));
  const positions = Object.fromEntries(newTop.map((player, rank) => {
    const prior = previousRanks.get(player.name) ?? vacantRanks.shift() ?? rank;
    return [player.name, prior + (rank - prior) * amount];
  }));
  return { date: to.date, players: newTop, positions };
}
