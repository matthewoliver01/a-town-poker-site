import assert from "node:assert/strict";
import test from "node:test";
import { buildRaceHistory, defaultRaceMinimum, filterRaceAttendance, raceSnapshot } from "../lib/leaderboard-race.ts";

test("race history combines completed events chronologically, with net profits and same-date results", () => {
  const cash = [
    { status: "completed", date: "2026-02-01", players: [{ name: "A", amountBuyIn: 20, amountAtEnd: 10 }, { name: "B", amountBuyIn: 20, amountAtEnd: 30 }] },
    { status: "completed", date: "2026-01-01", players: [{ name: "A", amountBuyIn: 20, amountAtEnd: 35 }] },
    { status: "upcoming", date: "2026-03-01", players: [] },
  ];
  const tournaments = [{ status: "completed", date: "2026-02-01", players: [{ name: "A", totalBuyIn: 20, placementPayout: 60, bonusPayout: 5 }] }];
  const history = buildRaceHistory(cash, tournaments);
  assert.deepEqual(history.cash.frames.map((f) => f.date), ["2026-01-01", "2026-02-01"]);
  assert.deepEqual(raceSnapshot(history.cash.frames, 0).players, [{ name: "A", profit: 15 }]);
  assert.deepEqual(raceSnapshot(history.cash.frames, 1).players, [{ name: "B", profit: 10 }, { name: "A", profit: 5 }]);
  assert.deepEqual(raceSnapshot(history.tournaments.frames, 1).players, [{ name: "A", profit: 45 }]);
  assert.deepEqual(raceSnapshot(history.overall.frames, 1).players, [{ name: "A", profit: 50 }, { name: "B", profit: 10 }]);
  assert.equal(history.overall.frames.length, 2);
  assert.equal(raceSnapshot(history.cash.frames, 0.5).players[0].profit, 10);
  assert.equal(history.overall.eventCount, 3);
  assert.deepEqual(history.overall.attendance, { A: 3, B: 1 });
  assert.deepEqual(history.cash.attendance, { A: 2, B: 1 });
  assert.deepEqual(raceSnapshot(filterRaceAttendance(history.cash, 2), 0).players, [{ name: "A", profit: 15 }]);
  assert.deepEqual(raceSnapshot(filterRaceAttendance(history.cash, 2), 1).players, [{ name: "A", profit: 5 }]);
  assert.deepEqual(filterRaceAttendance(history.cash, 0), history.cash.frames);
  assert.equal(defaultRaceMinimum({ eventCount: 29 }), 8);
});

test("race changes the date and bar lengths before animating rank changes", () => {
  const frames = [
    { date: "2026-01-01", players: [{ name: "A", profit: 20 }, { name: "B", profit: 10 }] },
    { date: "2026-01-08", players: [{ name: "A", profit: 10 }, { name: "B", profit: 30 }] },
  ];
  const held = raceSnapshot(frames, 0.04);
  assert.equal(held.date, "2026-01-01");
  assert.equal(held.players[0].profit, 20);
  const resizing = raceSnapshot(frames, 0.30);
  assert.equal(resizing.date, "2026-01-08");
  assert.deepEqual(resizing.positions, { A: 0, B: 1 });
  assert.ok(resizing.players[0].profit < 20 && resizing.players[0].profit > 10);
  assert.ok(resizing.players[1].profit > 10 && resizing.players[1].profit < 30);
  const moving = raceSnapshot(frames, 0.70);
  assert.deepEqual(moving.players, [{ name: "B", profit: 30 }, { name: "A", profit: 10 }]);
  assert.ok(moving.positions.B > 0 && moving.positions.B < 1);
  assert.ok(moving.positions.A > 0 && moving.positions.A < 1);
  assert.deepEqual(raceSnapshot(frames, 1).positions, { B: 0, A: 1 });
});

test("new top-ten entrants use vacated rows without exceeding the display limit", () => {
  const players = Array.from({ length: 11 }, (_, i) => ({ name: `Player ${i}`, profit: 11 - i }));
  const frames = [
    { date: "2026-01-01", players },
    { date: "2026-01-08", players: players.map((p, i) => ({ ...p, profit: i === 10 ? 50 : p.profit })) },
  ];
  const resizing = raceSnapshot(frames, 0.30);
  assert.equal(resizing.players.length, 10);
  assert.equal(resizing.players.some((p) => p.name === "Player 10"), false);
  const moving = raceSnapshot(frames, 0.70);
  assert.equal(moving.players.length, 10);
  assert.equal(moving.players[0].name, "Player 10");
  assert.ok(moving.positions["Player 10"] > 0 && moving.positions["Player 10"] < 9);
});

test("race shows at most ten players and handles empty history", () => {
  const frames = [{ date: "2026-01-01", players: Array.from({ length: 15 }, (_, i) => ({ name: `Player ${i}`, profit: i - 10 })) }];
  assert.equal(raceSnapshot(frames, 0).players.length, 10);
  assert.equal(raceSnapshot(frames, 0).players[0].name, "Player 14");
  assert.equal(raceSnapshot([], 0), undefined);
});
