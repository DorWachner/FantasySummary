import test from "node:test";
import assert from "node:assert/strict";
import { computeNightGaps } from "../js/crybaby.js";

const SEASON = 2027;
const game = (period, points) => ({ seasonId: SEASON, statSourceId: 0, statSplitTypeId: 5, scoringPeriodId: period,
  appliedTotal: points, stats: { 42: 1 } });
const total = (games, points) => ({ id: "00" + SEASON, appliedTotal: points, stats: { 42: games } });
const entry = (id, slot, stats) => ({ lineupSlotId: slot, playerPoolEntry: { player: { id, fullName: "P" + id, stats } } });
const rosters = (teams) => ({ teams: teams.map(([id, entries]) => ({ id, roster: { entries } })) });

test("two players who average 40 and 50 and score 60 together put the team 30 under", () => {
  // Before the night: player 1 scored 400 in 10 games, player 2 scored 500 in 10.
  const night = rosters([
    [1, [entry(1, 0, [total(11, 425), game(10, 25)]), entry(2, 1, [total(11, 535), game(10, 35)])]],
    [2, [entry(3, 0, [total(5, 150), game(10, 50)]), entry(4, 12, [total(5, 500), game(10, 100)])]]
  ]);
  const [loser, other] = computeNightGaps(night, null, SEASON, 10);
  assert.equal(loser.teamId, 1);
  assert.equal(loser.points, 60);
  assert.equal(loser.expected, 90);
  assert.equal(loser.gap, -30);
  // The bench player does not count; player 3 averaged 25 before scoring 50.
  assert.equal(other.teamId, 2);
  assert.equal(other.gap, 25);
});

test("games after the night are taken out of the season average", () => {
  // 30 in the night, then 100 the next day; 10 earlier games worth 300.
  const night = rosters([[1, [entry(1, 0, [total(12, 430), game(10, 30)])]]]);
  const later = rosters([[1, [entry(1, 0, [total(12, 430), game(10, 30), game(11, 100)])]]]);
  const [team] = computeNightGaps(night, later, SEASON, 10);
  assert.equal(team.expected, 30);
  assert.equal(team.gap, 0);
});

test("a player's first game of the season counts as exactly what was expected", () => {
  const night = rosters([[1, [entry(1, 0, [total(1, 12), game(10, 12)])]]]);
  const [team] = computeNightGaps(night, null, SEASON, 10);
  assert.equal(team.gap, 0);
  assert.equal(team.players[0].debut, true);
});
