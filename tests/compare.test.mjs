import test from "node:test";
import assert from "node:assert/strict";
import { COLUMNS, getGroupValue, getValue, sortPlayers, toPlayers } from "../js/compare.js";

const column = (key) => COLUMNS.find((candidate) => candidate.key === key);
const card = (id, stats, appliedTotal) => ({
  onTeamId: 1,
  player: { id, fullName: `P${id}`, stats: stats ? [{ seasonId: 2027, statSourceId: 0, statSplitTypeId: 0, appliedTotal, stats }] : [] }
});
const players = toPlayers([
  card(1, { 42: 10, 0: 200, 13: 50, 14: 100 }, 300),
  card(2, { 42: 5, 0: 150, 13: 10, 14: 50 }, 200),
  card(3, null),
  card(1, { 42: 10, 0: 200, 13: 50, 14: 100 }, 300)
], [{ playerId: 2, roundId: 4, roundPickNumber: 6 }], 2027);

test("duplicate cards collapse and the draft pick is joined", () => {
  assert.equal(players.length, 3);
  assert.equal(players[1].round, 4);
});

test("averages, totals and percentages come from season totals", () => {
  assert.equal(getValue(column("points"), players[0]), 20);
  assert.equal(getValue(column("fantasyAverage"), players[1]), 40);
  assert.equal(getValue(column("fieldPercent"), players[0]), 50);
  assert.equal(getValue(column("points"), players[2]), null);
  assert.equal(getValue(column("games"), players[2]), 0);
});

test("players without games stay last in both directions", () => {
  assert.deepEqual(sortPlayers(players, column("points"), true).map((p) => p.playerId), [2, 1, 3]);
  assert.deepEqual(sortPlayers(players, column("points"), false).map((p) => p.playerId), [1, 2, 3]);
});

test("the group row averages players and pools percentages", () => {
  assert.equal(getGroupValue(column("points"), players), 25);
  assert.equal(getGroupValue(column("fieldPercent"), players), 40);
});
