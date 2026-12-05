import { BENCH_SLOT_ID, GAMES_PLAYED_STAT_ID, INJURED_RESERVE_SLOT_ID, getLeagueUrl } from "./config.js";

const fetchJson = (url) =>
  fetch(url, { headers: { accept: "application/json" } }).then((response) => {
    if (!response.ok) {
      const error = new Error(`ESPN החזיר ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return response.json();
  });

const LEAGUE_VIEWS = ["mTeam", "mSettings", "mStatus"];

// Before ESPN opens a new season the current id answers 404, so fall back one year.
export const fetchLeague = (seasonId) =>
  fetchJson(getLeagueUrl(seasonId, LEAGUE_VIEWS)).catch((error) => {
    if (error.status === 404) {
      return fetchJson(getLeagueUrl(seasonId - 1, LEAGUE_VIEWS));
    }
    throw error;
  });

// The scoring period in progress: today's games, often not started yet.
export const getLatestPeriod = (league) => league.status?.latestScoringPeriod ?? league.scoringPeriodId;

const toPeriodPoints = (league) => {
  const teamEntries = (league.schedule ?? []).flatMap((matchup) => matchup.teams ?? [matchup.home, matchup.away]);
  return Object.fromEntries(
    teamEntries
      .filter(Boolean)
      .map((entry) => [entry.teamId, entry.rosterForCurrentScoringPeriod?.appliedStatTotal ?? 0])
  );
};

// Fantasy points each team scored in one scoring period (one NBA day): { [teamId]: points }.
export const fetchPeriodPoints = (seasonId, periodId) =>
  fetchJson(getLeagueUrl(seasonId, ["mMatchupScore"], { scoringPeriodId: periodId })).then(toPeriodPoints);

export const fetchRosters = (seasonId) => fetchJson(getLeagueUrl(seasonId, ["mRoster"]));

// Per-game stats come from the player card; enough recent periods to find a player's last 3 games.
const RECENT_PERIODS_WINDOW = 15;
const MAX_FREE_AGENTS = 100;

// ESPN ignores sortAppliedStatTotal when per-game stats are requested, unless the sorted total
// is also listed in additionalValue: without it the free agents came back in an arbitrary order.
const fetchPlayerCards = (seasonId, playersFilter, sortedTotalIds = []) =>
  fetch(getLeagueUrl(seasonId, ["kona_playercard"]), {
    headers: {
      accept: "application/json",
      "x-fantasy-filter": JSON.stringify({
        players: {
          ...playersFilter,
          filterStatsForTopScoringPeriodIds: { value: RECENT_PERIODS_WINDOW, additionalValue: sortedTotalIds }
        }
      })
    }
  }).then((response) => {
    if (!response.ok) {
      throw new Error(`ESPN החזיר ${response.status}`);
    }
    return response.json().then((data) => data.players ?? []);
  });

export const fetchRosteredPlayerCards = (seasonId) =>
  fetchPlayerCards(seasonId, { filterStatus: { value: ["ONTEAM"] } });

// ESPN applied-total windows: "01" is the last 7 days, "02" the last 15.
const FREE_AGENT_WINDOWS = ["01", "02"];

const fetchTopFreeAgentCards = (seasonId, window) =>
  fetchPlayerCards(seasonId, {
    filterStatus: { value: ["FREEAGENT", "WAIVERS"] },
    filterActive: { value: true },
    limit: MAX_FREE_AGENTS,
    sortAppliedStatTotal: { sortAsc: false, sortPriority: 1, value: `${window}${seasonId}` }
  }, [`${window}${seasonId}`]);

// Candidates for the hot list. ESPN can only sort by total points, so a player with a strong
// last 3 games but few games this week ranks low on the 7-day total; the 15-day total catches him.
export const fetchFreeAgentCards = (seasonId) =>
  Promise.all(FREE_AGENT_WINDOWS.map((window) => fetchTopFreeAgentCards(seasonId, window))).then((lists) => {
    const byId = new Map();
    lists.flat().forEach((card) => byId.set(card.player?.id ?? card.id, card));
    return [...byId.values()];
  });
export const fetchSeasonCards = (seasonId) =>
  fetch(getLeagueUrl(seasonId, ["kona_player_info"]), {
    headers: { "x-fantasy-filter": JSON.stringify({ players: {
      filterStatus: { value: ["ONTEAM"] },
      filterStatsForSourceIds: { value: [0] },
      filterStatsForSplitTypeIds: { value: [0] },
      filterStatsForExternalIds: { value: [seasonId] }
    } }) }
  }).then(async response => {
    if (!response.ok) throw Error("ESPN " + response.status);
    return (await response.json()).players;
  });

const RESERVE_SLOT_IDS = new Set([BENCH_SLOT_ID, INJURED_RESERVE_SLOT_ID]);

const playedInPeriod = (entry, periodId) =>
  (entry.playerPoolEntry?.player?.stats ?? []).some((stat) =>
    stat.scoringPeriodId === periodId && stat.statSourceId === 0 && stat.stats?.[GAMES_PLAYED_STAT_ID] > 0);

// Each team's fantasy points and games played by its active lineup in one scoring period.
export const fetchPeriodScores = (seasonId, periodId) =>
  fetchJson(getLeagueUrl(seasonId, ["mMatchupScore"], { scoringPeriodId: periodId })).then((league) =>
    (league.schedule ?? []).flatMap((matchup) => matchup.teams ?? [matchup.home, matchup.away])
      .filter((entry) => entry?.rosterForCurrentScoringPeriod)
      .map(({ teamId, rosterForCurrentScoringPeriod: roster }) => ({
        teamId,
        points: roster.appliedStatTotal ?? 0,
        games: (roster.entries ?? []).filter((entry) =>
          !RESERVE_SLOT_IDS.has(entry.lineupSlotId) && playedInPeriod(entry, periodId)).length
      })));
