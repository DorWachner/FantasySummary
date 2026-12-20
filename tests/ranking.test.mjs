import test from "node:test";
import assert from "node:assert/strict";
import { buildRanking } from "../js/ranking.js";

const card = (id, average, games = 10, onTeamId = 1) => ({
  onTeamId,
  player: { id, fullName: `P${id}`, stats: games ? [{ seasonId: 2027, statSourceId: 0, statSplitTypeId: 0, appliedAverage: average, stats: { 42: games } }] : [] }
});

test("sorts by average, keeps negative averages above players without games, and joins the pick", () => {
  const picks = [{ playerId: 2, roundId: 3, roundPickNumber: 5, overallPickNumber: 19, teamId: 4 }];
  const rows = buildRanking([card(4, 0, 0), card(1, 30), card(3, -2, 1), card(5, 0, 0), card(2, 50)], picks, 2027);
  assert.deepEqual(rows.map((row) => row.playerId), [2, 1, 3, 4, 5]);
  assert.deepEqual(rows[0].draft, { round: 3, pick: 5, overall: 19, teamId: 4 });
  assert.equal(rows[0].teamId, 1);
  assert.equal(rows[1].draft, null);
});
