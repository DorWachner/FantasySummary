import test from "node:test";
import assert from "node:assert/strict";
import { buildLast30, buildRecentStandings, buildTeamNightAverages, getFullLineup, mergeRecentPoints } from "../js/last30.js";

const stat = (split, average, games, seasonId = 2027) =>
  ({ seasonId, statSourceId: 0, statSplitTypeId: split, appliedAverage: average, stats: games ? { 42: games } : {} });
const card = (id, stats) => ({ onTeamId: 1, player: { id, fullName: `P${id}`, stats } });

test("sorts by the last 30 days, compares to the season, and leaves out players without a recent game", () => {
  const rows = buildLast30([
    card(1, [stat(0, 50, 20), stat(3, 0, 0)]),
    card(2, [stat(0, 40, 20), stat(3, 30, 10)]),
    card(3, [stat(0, 20, 20), stat(3, 35, 8)]),
    card(4, [stat(3, 90, 10, 2026)])
  ], 2027);
  assert.deepEqual(rows.map((row) => row.playerId), [3, 2]);
  assert.deepEqual(rows.map((row) => row.change), [15, -10]);
  assert.equal(rows[0].games, 8);
});

test("team averages per night skip empty days, tonight, and nights older than 30 days", () => {
  const points = { 1: { 1: 400, 2: 100 }, 5: { 1: 0, 2: 0 }, 31: { 1: 100, 2: 200 }, 32: { 1: 0, 2: 300 }, 33: { 1: 999, 2: 0 } };
  assert.deepEqual(buildTeamNightAverages(points, [1, 2], 32), [
    { teamId: 2, season: 200, recent: 250 },
    { teamId: 1, season: 500 / 3, recent: 50 }
  ]);
});

test("recent standings sum games and points per team, and live scores replace stored ones", () => {
  const scores = { 31: [{ teamId: 1, points: 100, games: 2 }, { teamId: 2, points: 0, games: 0 }], 32: [{ teamId: 1, points: 50, games: 3 }] };
  assert.deepEqual(buildRecentStandings(scores, [1, 2]), [
    { teamId: 1, gamesPlayed: 5, totalPoints: 150, averagePointsPerGame: 30 },
    { teamId: 2, gamesPlayed: 0, totalPoints: 0, averagePointsPerGame: 0 }
  ]);
  assert.deepEqual(mergeRecentPoints({ 30: { 1: 7 }, 32: { 1: 49 } }, scores), { 30: { 1: 7 }, 31: { 1: 100, 2: 0 }, 32: { 1: 50 } });
});

test("ignores ESPN's stale one-game split for a player who missed the 30 days", () => {
  const stale = { ...stat(3, 0, 1), appliedTotal: 29 };
  assert.deepEqual(buildLast30([card(1, [stat(0, 45, 2), stale])], 2027), []);
});

test("a full lineup is the 10 best of the team who are not out", () => {
  const cards = Array.from({ length: 13 }, (_, index) => card(index + 1, [stat(3, 13 - index, 5)]));
  cards[0].player.injuryStatus = "OUT";
  cards[1].player.injuryStatus = "DAY_TO_DAY";
  const rows = buildLast30(cards, 2027);
  assert.deepEqual(getFullLineup(rows, 1), { players: 10, points: 75 });
  assert.deepEqual(getFullLineup(rows, 2), { players: 0, points: null });
});
