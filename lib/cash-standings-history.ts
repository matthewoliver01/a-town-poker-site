import type { CashGame } from "./poker-types";
import { getCompletedCashGames, getQualifiedCashGameStandings, toPlayerSlug } from "./poker-data";

export type CashProfitSeries = {
  name: string;
  slug: string;
  netProfit: number;
  values: number[];
};

export type CashStandingsHistory = {
  dates: string[];
  players: CashProfitSeries[];
};

/** All qualified players, in current standings order, on a shared date axis. */
export function buildCashStandingsHistory(games: readonly CashGame[]): CashStandingsHistory {
  const completed = getCompletedCashGames(games).toReversed();
  const standings = getQualifiedCashGameStandings(games);
  if (!completed.length) return { dates: [], players: [] };

  const first = new Date(`${completed[0].date}T00:00:00Z`);
  first.setUTCDate(first.getUTCDate() - 1);
  const dates = [first.toISOString().slice(0, 10), ...new Set(completed.map((game) => game.date))];
  const byDate = new Map<string, Map<string, number>>();
  for (const game of completed) {
    const totals = byDate.get(game.date) ?? new Map<string, number>();
    for (const player of game.players) {
      const cents = Math.round((player.amountAtEnd - player.amountBuyIn) * 100);
      totals.set(player.name, (totals.get(player.name) ?? 0) + cents);
    }
    byDate.set(game.date, totals);
  }

  const players = standings.map(({ name, netProfit }) => {
    let cents = 0;
    const values = dates.map((date) => {
      cents += byDate.get(date)?.get(name) ?? 0;
      return cents / 100;
    });
    return { name, slug: toPlayerSlug(name), netProfit, values };
  });
  return { dates, players };
}

export const STANDINGS_WINDOW_SIZE = 15;

/** Stable color by overall rank, independent of the player's historical profit. */
export function getStandingsRankColor(rank: number, total: number): string {
  const stops = ["#075d36", "#168344", "#7fa52b", "#d4a50c", "#dd7626", "#c43d35", "#941b2e"];
  const position = Math.max(0, Math.min(1, rank / Math.max(1, total - 1))) * (stops.length - 1);
  const index = Math.min(stops.length - 2, Math.floor(position));
  const fraction = position - index;
  const channel = (offset: number) => {
    const a = parseInt(stops[index].slice(offset, offset + 2), 16);
    const b = parseInt(stops[index + 1].slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * fraction).toString(16).padStart(2, "0");
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

export function getStandingsWindow(players: readonly CashProfitSeries[], offset: number) {
  const maxOffset = Math.max(0, players.length - STANDINGS_WINDOW_SIZE);
  const start = Math.max(0, Math.min(maxOffset, Math.floor(offset)));
  return { start, maxOffset, players: players.slice(start, start + STANDINGS_WINDOW_SIZE) };
}
