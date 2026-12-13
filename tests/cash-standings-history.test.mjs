import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildCashStandingsHistory, getStandingsRankColor, getStandingsWindow } from "../lib/cash-standings-history.ts";
import { getQualifiedCashGameStandings } from "../lib/poker-data.ts";

test("cash history follows real event dates, carries missed sessions forward, and matches current qualified standings", () => {
  const games = JSON.parse(readFileSync(new URL("../data/cash-games.json", import.meta.url), "utf8"));
  const history = buildCashStandingsHistory(games);
  const standings = getQualifiedCashGameStandings(games);
  assert.deepEqual(history.players.map(({ name, netProfit }) => ({ name, netProfit })), standings.map(({ name, netProfit }) => ({ name, netProfit })));
  assert.equal(history.dates.at(-1), games.filter((game) => game.status === "completed").map((game) => game.date).sort().at(-1));
  assert.deepEqual(history.dates, [...new Set(history.dates)].sort());
  for (const player of history.players) {
    assert.equal(player.values[0], 0);
    assert.equal(player.values.length, history.dates.length);
    assert.equal(Math.round(player.values.at(-1) * 100), Math.round(player.netProfit * 100));
    for (let i = 1; i < history.dates.length; i++) {
      const hasPlayed = games.some((game) => game.status === "completed" && game.date === history.dates[i] && game.players.some((entry) => entry.name === player.name));
      if (!hasPlayed) assert.equal(player.values[i], player.values[i - 1]);
    }
  }
});

test("rank windows keep fifteen players visible and stop at the bounds", () => {
  const players = Array.from({ length: 20 }, (_, i) => ({ name: `Player ${i + 1}`, slug: `player-${i + 1}`, values: [0], netProfit: 0 }));
  assert.deepEqual(getStandingsWindow(players, 0).players, players.slice(0, 15));
  assert.deepEqual(getStandingsWindow(players, 1).players, players.slice(1, 16));
  assert.deepEqual(getStandingsWindow(players, 100).players, players.slice(5));
  assert.equal(getStandingsWindow(players, -1).start, 0);
  assert.equal(getStandingsWindow(players.slice(0, 4), 10).players.length, 4);
  assert.deepEqual(buildCashStandingsHistory([]), { dates: [], players: [] });
});

test("rank colors anchor the leader, median and final player at green, yellow and red", () => {
  assert.equal(getStandingsRankColor(0, 15), "#075d36");
  assert.equal(getStandingsRankColor(7, 15), "#d4a50c");
  assert.equal(getStandingsRankColor(14, 15), "#941b2e");
  assert.equal(new Set(Array.from({ length: 15 }, (_, rank) => getStandingsRankColor(rank, 15))).size, 15);
  assert.equal(getStandingsRankColor(0, 1), "#075d36");
});
