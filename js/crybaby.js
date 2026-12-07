import { BENCH_SLOT_ID, GAMES_PLAYED_STAT_ID, INJURED_RESERVE_SLOT_ID, getLeagueUrl } from "./config.js";

const RESERVE_SLOT_IDS = new Set([BENCH_SLOT_ID, INJURED_RESERVE_SLOT_ID]);

const games = (player, seasonId) => (player.stats ?? []).filter((stat) =>
  stat.seasonId === seasonId && stat.statSourceId === 0 && stat.statSplitTypeId === 5 &&
  stat.stats?.[GAMES_PLAYED_STAT_ID] > 0 && Number.isFinite(stat.appliedTotal));

const seasonTotal = (player, seasonId) => (player.stats ?? []).find((stat) => stat.id === "00" + seasonId);

// For every team, the players in its active lineup who played that night: what each scored and
// what he averaged over the season before that night. A team's gap is the sum of (points - average),
// so 60 points from two players who average 40 and 50 is a gap of -30.
// nightRosters is ESPN's mRoster for the night; laterRosters (optional) is a later day's mRoster,
// whose per-game stats let us take later games out of the season totals.
export function computeNightGaps(nightRosters, laterRosters, seasonId, period) {
  const laterGames = new Map();
  const totals = new Map();
  for (const data of [laterRosters, nightRosters]) {
    for (const team of data?.teams ?? []) {
      for (const entry of team.roster?.entries ?? []) {
        const player = entry.playerPoolEntry?.player;
        if (!player) continue;
        if (!totals.has(player.id)) totals.set(player.id, seasonTotal(player, seasonId));
        const byPeriod = laterGames.get(player.id) ?? new Map();
        for (const game of games(player, seasonId)) {
          if (game.scoringPeriodId > period) byPeriod.set(game.scoringPeriodId, game.appliedTotal);
        }
        laterGames.set(player.id, byPeriod);
      }
    }
  }
  return (nightRosters.teams ?? []).map((team) => {
    const players = [];
    for (const entry of team.roster?.entries ?? []) {
      if (RESERVE_SLOT_IDS.has(entry.lineupSlotId)) continue;
      const player = entry.playerPoolEntry?.player;
      const game = player && games(player, seasonId).find((stat) => stat.scoringPeriodId === period);
      if (!game) continue;
      const later = [...(laterGames.get(player.id)?.values() ?? [])];
      const total = totals.get(player.id);
      const gamesBefore = (total?.stats?.[GAMES_PLAYED_STAT_ID] ?? 0) - later.length - 1;
      const pointsBefore = (total?.appliedTotal ?? 0) - later.reduce((sum, points) => sum + points, 0) - game.appliedTotal;
      // A player's first game of the season has no average to fall short of.
      const expected = gamesBefore > 0 ? pointsBefore / gamesBefore : game.appliedTotal;
      players.push({ playerId: player.id, name: player.fullName, points: game.appliedTotal, expected,
        gap: game.appliedTotal - expected, debut: gamesBefore <= 0 });
    }
    players.sort((a, b) => a.gap - b.gap);
    const points = players.reduce((sum, row) => sum + row.points, 0);
    const expected = players.reduce((sum, row) => sum + row.expected, 0);
    return { teamId: team.id, players, points, expected, gap: points - expected };
  }).sort((a, b) => a.gap - b.gap || a.teamId - b.teamId);
}

const fetchRosters = (seasonId, period) =>
  fetch(getLeagueUrl(seasonId, ["mRoster"], { scoringPeriodId: period }), { headers: { accept: "application/json" } })
    .then((response) => {
      if (!response.ok) throw new Error(`ESPN החזיר ${response.status}`);
      return response.json();
    });

export const fetchNightGaps = (seasonId, period, latestPeriod) =>
  Promise.all([
    fetchRosters(seasonId, period),
    latestPeriod > period ? fetchRosters(seasonId, latestPeriod) : null
  ]).then(([night, later]) => computeNightGaps(night, later, seasonId, period));
