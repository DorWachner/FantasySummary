import { INJURY_LABELS, POSITION_NAMES, PRO_TEAM_ABBREVIATIONS, getLeagueUrl } from "./config.js";
import { fetchDraftPicks } from "./ranking.js";

const MAX_PLAYERS = 500;

const fetchCards = (seasonId, filter) =>
  fetch(getLeagueUrl(seasonId, ["kona_player_info"]), {
    headers: {
      accept: "application/json",
      "x-fantasy-filter": JSON.stringify({
        players: {
          ...filter,
          filterStatsForSourceIds: { value: [0] },
          filterStatsForSplitTypeIds: { value: [0] },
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

// ESPN stat ids. "average" is per game, "total" is the season's sum, "ratio" is one total over another.
const average = (key, label, title, statId, options) => ({ key, label, title, digits: 1, kind: "average", statId, ...options });
const total = (key, label, title, statId) => ({ key, label, title, digits: 0, kind: "total", statId });
const ratio = (key, label, title, top, bottom, options) => ({ key, label, title, digits: 1, scale: 100, suffix: "%", kind: "ratio", top, bottom, ...options });

export const COLUMNS = [
  total("games", "משחקים", "משחקים ששיחק העונה", "42"),
  { key: "fantasyAverage", label: "ממוצע פנטזי", title: "ממוצע נקודות פנטזי למשחק", digits: 1, kind: "fantasyAverage" },
  { key: "fantasyTotal", label: "סך פנטזי", title: "סך נקודות פנטזי העונה", digits: 0, kind: "fantasyTotal" },
  average("points", "נק׳", "נקודות שקלע למשחק", "0"),
  average("rebounds", "ריב׳", "ריבאונדים למשחק", "6"),
  average("assists", "אס׳", "אסיסטים למשחק", "3"),
  average("blocks", "חסימות", "חסימות למשחק", "1"),
  average("steals", "חטיפות", "חטיפות למשחק", "2"),
  average("turnovers", "איבודים", "איבודי כדור למשחק", "11", { lowerIsBetter: true }),
  average("minutes", "דקות", "דקות למשחק", "40"),
  average("threes", "שלשות", "שלשות שקלע למשחק", "17"),
  average("threeAttempts", "ניסיונות ל-3", "ניסיונות לשלוש למשחק", "18"),
  ratio("threePercent", "% ל-3", "אחוז קליעה לשלוש", "17", "18"),
  average("fieldGoals", "סלי שדה", "סלי שדה שקלע למשחק", "13"),
  average("fieldAttempts", "ניסיונות שדה", "ניסיונות קליעה מהשדה למשחק", "14"),
  ratio("fieldPercent", "% שדה", "אחוז קליעה מהשדה", "13", "14"),
  average("freeThrows", "עונשין", "זריקות עונשין שקלע למשחק", "15"),
  average("freeAttempts", "ניסיונות עונשין", "ניסיונות מהעונשין למשחק", "16"),
  ratio("freePercent", "% עונשין", "אחוז קליעה מהעונשין", "15", "16"),
  average("offensiveRebounds", "ריב׳ התקפה", "ריבאונדים בהתקפה למשחק", "4"),
  average("defensiveRebounds", "ריב׳ הגנה", "ריבאונדים בהגנה למשחק", "5"),
  average("fouls", "עבירות", "עבירות אישיות למשחק", "9", { lowerIsBetter: true }),
  ratio("assistRatio", "אס׳/איבוד", "אסיסטים לכל איבוד כדור", "3", "11", { scale: 1, suffix: "" }),
  total("starts", "בחמישייה", "משחקים שפתח בחמישייה", "41"),
  total("doubleDoubles", "דאבל-דאבל", "מספר משחקי דאבל-דאבל", "37"),
  total("tripleDoubles", "טריפל-דאבל", "מספר משחקי טריפל-דאבל", "38")
];

// A player without games has no values at all, so he never counts as a zero.
export const getValue = (column, player) => {
  const games = player.totals["42"] ?? 0;
  if (column.key === "games") return games;
  if (!games) return null;
  const stat = (id) => player.totals[id] ?? 0;
  if (column.kind === "fantasyTotal") return player.fantasyTotal;
  if (column.kind === "fantasyAverage") return player.fantasyTotal / games;
  if (column.kind === "total") return stat(column.statId);
  if (column.kind === "average") return stat(column.statId) / games;
  return stat(column.bottom) ? (stat(column.top) / stat(column.bottom)) * column.scale : null;
};

// The group's average row: the mean of its players, and shooting percentages from its summed shots.
export const getGroupValue = (column, players) => {
  if (column.kind === "ratio") {
    const sum = (id) => players.reduce((result, player) => result + (player.totals[id] ?? 0), 0);
    return sum(column.bottom) ? (sum(column.top) / sum(column.bottom)) * column.scale : null;
  }
  const values = players.map((player) => getValue(column, player)).filter((value) => value !== null);
  return values.length ? values.reduce((result, value) => result + value, 0) / values.length : null;
};

// Players without a value stay last in both directions.
export const sortPlayers = (players, column, isDescending) =>
  [...players].sort((first, second) => {
    const [a, b] = [getValue(column, first), getValue(column, second)];
    if (a === null || b === null) return (a === null) - (b === null) || first.name.localeCompare(second.name);
    return (isDescending ? b - a : a - b) || first.name.localeCompare(second.name);
  });

export const toPlayers = (cards, picks, seasonId) => {
  const picksByPlayer = new Map(picks.map((pick) => [pick.playerId, pick]));
  const byId = new Map(cards.map((card) => [card.player.id, card]));
  return [...byId.values()].map(({ player, onTeamId }) => {
    const stat = (player.stats ?? []).find((candidate) =>
      candidate.seasonId === seasonId && candidate.statSourceId === 0 && candidate.statSplitTypeId === 0);
    const pick = picksByPlayer.get(player.id);
    return {
      playerId: player.id,
      name: player.fullName,
      position: POSITION_NAMES[player.defaultPositionId] ?? "—",
      proTeam: PRO_TEAM_ABBREVIATIONS[player.proTeamId] ?? "—",
      injuryLabel: INJURY_LABELS[player.injuryStatus],
      teamId: onTeamId,
      round: pick?.roundId,
      pick: pick?.roundPickNumber,
      totals: stat?.stats ?? {},
      fantasyTotal: stat?.appliedTotal ?? 0
    };
  });
};

// The season's top players by fantasy points, free agents included, plus everyone rostered or
// drafted: a player who has hardly played is not among the top ones.
export const loadPlayers = async (seasonId) => {
  const [top, rostered, picks] = await Promise.all([
    fetchCards(seasonId, {
      limit: MAX_PLAYERS,
      sortAppliedStatTotal: { sortAsc: false, sortPriority: 1, value: `00${seasonId}` }
    }),
    fetchCards(seasonId, { filterStatus: { value: ["ONTEAM"] } }),
    fetchDraftPicks(seasonId)
  ]);
  const known = new Set([...top, ...rostered].map((card) => card.player.id));
  const missing = picks.map((pick) => pick.playerId).filter((playerId) => !known.has(playerId));
  const drafted = missing.length ? await fetchCards(seasonId, { filterIds: { value: missing } }) : [];
  return toPlayers([...top, ...rostered, ...drafted], picks, seasonId);
};
