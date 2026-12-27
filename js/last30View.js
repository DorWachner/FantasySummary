import { getPlayerHeadshotUrl } from "./config.js";
import { escapeHtml, formatNumber, renderTeamAvatar } from "./format.js";
import { loadPeriodPoints } from "./history.js";
import {
  buildLast30, buildRecentStandings, buildTeamNightAverages, fetchLast30Cards, fetchRecentScores, getFullLineup,
  mergeRecentPoints
} from "./last30.js";

const panel = document.getElementById("last30-content");
const filterPanel = document.getElementById("last30-filter");
const teamsPanel = document.getElementById("last30-teams");
const standingsPanel = document.getElementById("last30-standings");
const SORT_DIGITS = { totalPoints: 0, averagePointsPerGame: 2 };

let context = null;
let rowsPromise = null;
let playerRows = [];
// Teams whose players are shown; empty means every team.
const selectedTeams = new Set();
let standings = null;
let sortKey = "totalPoints";
let isDescending = true;

const formatAverage = (value) => (value === null ? "—" : formatNumber(value, 1));

const renderChange = (change) => {
  if (change === null) return "";
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return `<span class="change muted" dir="ltr">0.0</span>`;
  const isUp = rounded > 0;
  return `<span class="change ${isUp ? "up" : "down"}" dir="ltr">${isUp ? "▲ +" : "▼ −"}${formatNumber(Math.abs(rounded), 1)}</span>`;
};

const renderTeam = (team) =>
  team ? `${renderTeamAvatar(team, "small")}<span>${escapeHtml(team.teamName)}</span>` : "—";

const renderRow = ({ row, rank }) => `
  <tr>
    <td class="rank">${rank}</td>
    <td class="player">
      <img class="headshot" src="${getPlayerHeadshotUrl(row.playerId)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <span><bdi>${escapeHtml(row.name)}</bdi>${row.injuryLabel ? ` <span class="badge">${escapeHtml(row.injuryLabel)}</span>` : ""}<small class="muted">${row.position} · ${row.proTeam}</small></span>
    </td>
    <td class="number average"><strong dir="ltr">${formatAverage(row.average)}</strong></td>
    <td class="number games-played">${formatNumber(row.games)}<span class="unit"> משחקים</span></td>
    <td class="season-average"><span class="unit">עונה: </span><span dir="ltr">${formatAverage(row.seasonAverage)}</span> ${renderChange(row.change)}</td>
    <td class="fantasy-team">${renderTeam(context.teams.get(row.teamId))}</td>
  </tr>`;

const renderFilterButton = (teamId, content, isActive) =>
  `<button type="button" data-last30-team="${teamId}" aria-pressed="${isActive}"${isActive ? ' class="active"' : ""}>${content}</button>`;

const renderFilter = () => {
  filterPanel.innerHTML = renderFilterButton("all", "כל הקבוצות", selectedTeams.size === 0) +
    [...context.teams.values()].map((team) =>
      renderFilterButton(team.teamId, `<bdi>${escapeHtml(team.teamName)}</bdi>`, selectedTeams.has(team.teamId))).join("");
};

// The rank stays the player's rank in the whole league, also when only some teams are shown.
const renderRows = () => {
  const rows = playerRows
    .map((row, index) => ({ row, rank: index + 1 }))
    .filter(({ row }) => selectedTeams.size === 0 || selectedTeams.has(row.teamId));
  panel.innerHTML = rows.length
    ? `<table class="ranking-table last30-table">
        <thead><tr><th>#</th><th>שחקן</th><th>ממוצע 30 יום</th><th>משחקים ב-30 יום</th><th>ממוצע עונתי והפרש</th><th>קבוצה</th></tr></thead>
        <tbody>${rows.map(renderRow).join("")}</tbody>
      </table>`
    : `<p class="status">אין שחקנים ששיחקו ב-30 הימים האחרונים.</p>`;
};

filterPanel.addEventListener("click", (event) => {
  const key = event.target.closest("[data-last30-team]")?.dataset.last30Team;
  if (!key) return;
  if (key === "all") selectedTeams.clear();
  else if (!selectedTeams.delete(Number(key))) selectedTeams.add(Number(key));
  renderFilter();
  renderRows();
  filterPanel.querySelector(`[data-last30-team="${key}"]`).focus();
});

const renderTeamRow = ({ teamId, season, recent, lineup }) => `
  <tr>
    <td class="fantasy-team">${renderTeam(context.teams.get(teamId))}</td>
    <td class="number" dir="ltr">${formatAverage(season)}</td>
    <td class="number" dir="ltr"><strong>${formatAverage(recent)}</strong></td>
    <td class="number"><span dir="ltr">${formatAverage(lineup.points)}</span>${lineup.players > 0 && lineup.players < 10 ? `<small class="muted">רק ${lineup.players} שחקנים</small>` : ""}</td>
  </tr>`;

const renderTeams = (rows) => {
  teamsPanel.innerHTML = `<table class="last30-teams-table">
    <thead><tr><th>קבוצה</th><th>ממוצע לערב</th><th>לערב ב-30 יום</th><th title="סכום ממוצעי 30 הימים של 10 השחקנים הזמינים הטובים בקבוצה">לערב מלא (10 הטובים)</th></tr></thead>
    <tbody>${rows.map(renderTeamRow).join("")}</tbody>
  </table>`;
};

const renderSortHeader = (key, label) => {
  const isActive = key === sortKey;
  const direction = isActive ? (isDescending ? "descending" : "ascending") : "none";
  return `<th class="sortable${isActive ? " active" : ""}" data-last30-sort="${key}" tabindex="0" aria-sort="${direction}">` +
    `${label} <span class="arrow">${isActive ? (isDescending ? "▼" : "▲") : ""}</span></th>`;
};

const renderStandingsRow = (row, index, leaderValue) => {
  const team = context.teams.get(row.teamId);
  const gap = leaderValue - row[sortKey];
  return `
  <tr class="${gap === 0 ? "leader" : ""}">
    <td class="rank">${index + 1}</td>
    <td class="fantasy-team">${renderTeam(team)}</td>
    <td class="wide-only">${escapeHtml(team.managerName)}</td>
    <td class="number">${formatNumber(row.gamesPlayed)}</td>
    <td class="number">${formatNumber(row.totalPoints)}</td>
    <td class="number">${formatNumber(row.averagePointsPerGame, 2)}</td>
    <td class="number muted wide-only">${gap === 0 ? "—" : `<span dir="ltr">-${formatNumber(gap, SORT_DIGITS[sortKey])}</span>`}</td>
  </tr>`;
};

const renderStandings = () => {
  const direction = isDescending ? -1 : 1;
  const rows = [...standings].sort((first, second) => (first[sortKey] - second[sortKey]) * direction);
  const leaderValue = Math.max(...rows.map((row) => row[sortKey]));
  standingsPanel.innerHTML = `<table class="last30-standings-table">
    <thead><tr>
      <th>#</th><th>קבוצה</th><th class="wide-only">שם המנג'ר</th><th>משחקים</th>
      ${renderSortHeader("totalPoints", "נקודות")}${renderSortHeader("averagePointsPerGame", "ממוצע למשחק")}
      <th class="wide-only">פער מהראשון</th>
    </tr></thead>
    <tbody>${rows.map((row, index) => renderStandingsRow(row, index, leaderValue)).join("")}</tbody>
  </table>`;
};

const changeSort = (event) => {
  const key = event.target.closest("[data-last30-sort]")?.dataset.last30Sort;
  if (!key) return;
  isDescending = key === sortKey ? !isDescending : true;
  sortKey = key;
  renderStandings();
  if (event.type === "keydown") standingsPanel.querySelector(`[data-last30-sort="${key}"]`).focus();
};
standingsPanel.addEventListener("click", changeSort);
standingsPanel.addEventListener("keydown", (event) => {
  if (event.key === "Enter") changeSort(event);
});

const loadTeams = (request) => {
  const { seasonId, period, teams } = context;
  teamsPanel.innerHTML = `<p class="status">טוען את ממוצעי הקבוצות...</p>`;
  standingsPanel.innerHTML = `<p class="status">טוען את טבלת 30 הימים...</p>`;
  const teamIds = [...teams.keys()];
  const scoresRequest = fetchRecentScores(seasonId, period);
  scoresRequest
    .then((scores) => {
      if (rowsPromise !== request) return;
      standings = buildRecentStandings(scores, teamIds);
      renderStandings();
    })
    .catch(() => {
      if (rowsPromise === request) standingsPanel.innerHTML = `<p class="status error">לא הצלחנו לטעון את טבלת 30 הימים. נסו לרענן.</p>`;
    });
  Promise.all([loadPeriodPoints(seasonId, period), scoresRequest, request.catch(() => [])])
    .then(([points, scores, playerRows]) => {
      if (rowsPromise !== request) return;
      renderTeams(buildTeamNightAverages(mergeRecentPoints(points, scores), teamIds, period)
        .map((row) => ({ ...row, lineup: getFullLineup(playerRows, row.teamId) })));
    })
    .catch(() => {
      if (rowsPromise === request) teamsPanel.innerHTML = `<p class="status error">לא הצלחנו לטעון את ממוצעי הקבוצות.</p>`;
    });
};

// Called after every league load; the table reloads the next time the view is shown.
export const setLast30Context = (nextContext) => {
  context = nextContext;
  rowsPromise = null;
};

export const showLast30 = () => {
  if (!context || rowsPromise) {
    return;
  }
  const { seasonId } = context;
  filterPanel.innerHTML = "";
  panel.innerHTML = `<p class="status">טוען את הממוצעים מ-ESPN...</p>`;
  const request = fetchLast30Cards(seasonId).then((cards) => buildLast30(cards, seasonId));
  rowsPromise = request;
  loadTeams(request);
  request
    .then((rows) => {
      if (rowsPromise !== request) return;
      playerRows = rows;
      renderFilter();
      renderRows();
    })
    .catch((error) => {
      if (rowsPromise !== request) return;
      rowsPromise = null;
      panel.innerHTML = `<p class="status error">לא הצלחנו לטעון את הממוצעים (${escapeHtml(error.message)}).</p>`;
    });
};
