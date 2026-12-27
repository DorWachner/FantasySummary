import { fetchPeriodScores } from "./espnApi.js?v=hot-2";
import { INJURY_LABELS, POSITION_NAMES, PRO_TEAM_ABBREVIATIONS, getLeagueUrl } from "./config.js";

const SEASON_SPLIT_ID = 0;
const LAST_30_DAYS_SPLIT_ID = 3;
const OUT_STATUSES = new Set(["OUT", "SUSPENSION"]);
// The league starts 10 players a night.
const LINEUP_SIZE = 10;

// Every rostered player with ESPN's own season and last-30-days totals.
export const fetchLast30Cards = (seasonId) =>
  fetch(getLeagueUrl(seasonId, ["kona_player_info"]), {
    headers: {
      accept: "application/json",
      "x-fantasy-filter": JSON.stringify({
        players: {
          filterStatus: { value: ["ONTEAM"] },
          filterStatsForSourceIds: { value: [0] },
          filterStatsForSplitTypeIds: { value: [SEASON_SPLIT_ID, LAST_30_DAYS_SPLIT_ID] },
          filterStatsForExternalIds: { value: [seasonId] }
        }
      })
    }
  }).then((response) => {
    if (!response.ok) {
      throw new Error(`ESPN החזיר ${response.status}`);
    }
    return response.json().then((data) => data.players ?? []);
  });

const getSplit = (player, seasonId, splitId) => {
  const stat = (player.stats ?? []).find((candidate) =>
    candidate.seasonId === seasonId && candidate.statSourceId === 0 && candidate.statSplitTypeId === splitId);
  // For players who missed the whole period, some ESPN servers answer with one game, a stale total and
  // a zero average. Others answer with no stats at all, which is right.
  const isStale = stat?.appliedAverage === 0 && stat.appliedTotal !== 0;
  const games = isStale ? 0 : stat?.stats?.["42"] ?? 0;
  return { games, average: games > 0 ? stat.appliedAverage ?? stat.appliedTotal / games : null };
};

// Rostered players who played in the last 30 days, best average in that time first.
export const buildLast30 = (playerCards, seasonId) =>
  playerCards
    .map(({ player, onTeamId }) => {
      const recent = getSplit(player, seasonId, LAST_30_DAYS_SPLIT_ID);
      const season = getSplit(player, seasonId, SEASON_SPLIT_ID);
      return {
        playerId: player.id,
        name: player.fullName,
        position: POSITION_NAMES[player.defaultPositionId] ?? "—",
        proTeam: PRO_TEAM_ABBREVIATIONS[player.proTeamId] ?? "—",
        injuryLabel: INJURY_LABELS[player.injuryStatus],
        isOut: OUT_STATUSES.has(player.injuryStatus),
        teamId: onTeamId,
        games: recent.games,
        average: recent.average,
        seasonAverage: season.average,
        change: recent.average === null || season.average === null ? null : recent.average - season.average
      };
    })
    .filter((row) => row.games > 0)
    .sort((first, second) => second.average - first.average || first.name.localeCompare(second.name));

// What a team would score on a night when its 10 best available players all play: the sum of their
// last-30-days averages. Injured-out and suspended players do not count. playerRows come sorted, best first.
export const getFullLineup = (playerRows, teamId) => {
  const best = playerRows.filter((row) => row.teamId === teamId && !row.isOut).slice(0, LINEUP_SIZE);
  return { players: best.length, points: best.length ? best.reduce((sum, row) => sum + row.average, 0) : null };
};

const RECENT_DAYS = 30;
const REQUESTS_PER_BATCH = 10;

// Points and games of every team on each of the last 30 days: { [periodId]: [{ teamId, points, games }] }.
export const fetchRecentScores = async (seasonId, lastNight) => {
  const firstPeriod = Math.max(lastNight - RECENT_DAYS + 1, 1);
  const periods = Array.from({ length: Math.max(lastNight - firstPeriod + 1, 0) }, (_, index) => firstPeriod + index);
  const scores = {};
  for (let start = 0; start < periods.length; start += REQUESTS_PER_BATCH) {
    await Promise.all(periods.slice(start, start + REQUESTS_PER_BATCH).map((periodId) =>
      fetchPeriodScores(seasonId, periodId).then((rows) => { scores[periodId] = rows; })));
  }
  return scores;
};

// Each team's games, total points and average per game over the given days.
export const buildRecentStandings = (recentScores, teamIds) => {
  const rows = Object.values(recentScores).flat();
  return teamIds.map((teamId) => {
    const teamRows = rows.filter((row) => row.teamId === teamId);
    const gamesPlayed = teamRows.reduce((sum, row) => sum + row.games, 0);
    const totalPoints = teamRows.reduce((sum, row) => sum + row.points, 0);
    return { teamId, gamesPlayed, totalPoints, averagePointsPerGame: gamesPlayed > 0 ? totalPoints / gamesPlayed : 0 };
  });
};

// Stored daily points with the last 30 days replaced by the fresher live ones.
export const mergeRecentPoints = (periodPoints, recentScores) => ({
  ...periodPoints,
  ...Object.fromEntries(Object.entries(recentScores).map(([periodId, rows]) =>
    [periodId, Object.fromEntries(rows.map((row) => [row.teamId, row.points]))]))
});

const getMean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

// Each team's average points per night, over the season and over the last 30 days up to lastNight.
// Days on which no team scored (no NBA games) are not nights and do not count.
export const buildTeamNightAverages = (periodPoints, teamIds, lastNight) => {
  const nights = Object.keys(periodPoints).map(Number).filter((periodId) =>
    periodId <= lastNight && teamIds.some((teamId) => periodPoints[periodId][teamId]));
  const recentNights = nights.filter((periodId) => periodId > lastNight - RECENT_DAYS);
  const getAverage = (teamId, periods) => getMean(periods.map((periodId) => periodPoints[periodId][teamId] ?? 0));
  return teamIds
    .map((teamId) => ({ teamId, season: getAverage(teamId, nights), recent: getAverage(teamId, recentNights) }))
    .sort((first, second) => (second.recent ?? -Infinity) - (first.recent ?? -Infinity));
};
