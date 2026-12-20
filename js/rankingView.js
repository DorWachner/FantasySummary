import { getPlayerHeadshotUrl } from "./config.js";
import { fetchSeasonCards } from "./espnApi.js?v=hot-2";
import { escapeHtml, formatNumber, renderTeamAvatar } from "./format.js";
import { buildRanking, fetchDraftPicks } from "./ranking.js";

const panel = document.getElementById("ranking-content");

let context = null;
let rankingPromise = null;

const renderDraft = ({ draft, teamId }) => {
  if (!draft) {
    return `<span class="muted">לא נבחר בדראפט</span>`;
  }
  const draftingTeam = draft.teamId === teamId ? null : context.teams.get(draft.teamId);
  return `<span class="draft-pick">סיבוב ${draft.round} · בחירה ${draft.pick}</span>
    <small class="muted">${draft.overall} בסך הכול${draftingTeam ? ` · ע״י <bdi>${escapeHtml(draftingTeam.teamName)}</bdi>` : ""}</small>`;
};

const renderTeam = (team) =>
  team ? `${renderTeamAvatar(team, "small")}<span>${escapeHtml(team.teamName)}</span>` : "—";

const renderRow = (row, index) => `
  <tr>
    <td class="rank">${index + 1}</td>
    <td class="player">
      <img class="headshot" src="${getPlayerHeadshotUrl(row.playerId)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
      <span><bdi>${escapeHtml(row.name)}</bdi>${row.injuryLabel ? ` <span class="badge">${escapeHtml(row.injuryLabel)}</span>` : ""}<small class="muted">${row.position} · ${row.proTeam}</small></span>
    </td>
    <td class="number average"><strong dir="ltr">${row.averagePoints === null ? "—" : formatNumber(row.averagePoints, 1)}</strong></td>
    <td class="number games-played">${formatNumber(row.gamesPlayed)}<span class="unit"> משחקים</span></td>
    <td class="draft">${renderDraft(row)}</td>
    <td class="fantasy-team">${renderTeam(context.teams.get(row.teamId))}</td>
  </tr>`;

const renderRanking = (rows) => {
  panel.innerHTML = rows.length
    ? `<table class="ranking-table">
        <thead><tr><th>#</th><th>שחקן</th><th>ממוצע למשחק</th><th>משחקים</th><th>בחירה בדראפט</th><th>קבוצה</th></tr></thead>
        <tbody>${rows.map(renderRow).join("")}</tbody>
      </table>`
    : `<p class="status">אין עדיין שחקנים בסגלים.</p>`;
};

// Called after every league load; the ranking reloads the next time the view is shown.
export const setRankingContext = (nextContext) => {
  context = nextContext;
  rankingPromise = null;
};

export const showRanking = () => {
  if (!context || rankingPromise) {
    return;
  }
  const { seasonId } = context;
  panel.innerHTML = `<p class="status">טוען את דירוג השחקנים מ-ESPN...</p>`;
  const request = Promise.all([fetchSeasonCards(seasonId), fetchDraftPicks(seasonId)])
    .then(([cards, picks]) => buildRanking(cards, picks, seasonId));
  rankingPromise = request;
  request
    .then((rows) => {
      if (rankingPromise === request) renderRanking(rows);
    })
    .catch((error) => {
      if (rankingPromise !== request) return;
      rankingPromise = null;
      panel.innerHTML = `<p class="status error">לא הצלחנו לטעון את דירוג השחקנים (${escapeHtml(error.message)}).</p>`;
    });
};
