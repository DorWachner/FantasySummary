import { ESPN_STANDINGS_URL, getCurrentSeasonId, getLeagueUrl } from "./config.js";
import { fetchLeague, getLatestPeriod } from "./espnApi.js?v=hot-2";
import { loadPeriodPoints } from "./history.js";
import { buildSeasonHistory, getRankMovement, toTeamSummaries } from "./standings.js";
import { initTable, renderStatus, setMovements, setTeams } from "./tableView.js?v=pace-1";
import { initChart, renderChartStatus, setChartData } from "./chartView.js";
import { initRoster, openRoster, resetRosters } from "./rosterView.js";
import { initCompare, setCompareContext, showCompare } from "./compareView.js?v=2";
import { initMenu } from "./menu.js";
import { setRankingContext, showRanking } from "./rankingView.js";
import { setLast30Context, showLast30 } from "./last30View.js?v=2";
import { initWhatsNew, showWhatsNewOnce } from "./whatsNew.js?v=crybaby";

import { setSalesContext, showSales } from "./salesView.js?v=rankings-7";
import { setCrybabyContext, showCrybaby } from "./crybabyView.js?v=1";
import { openNightFirst, setNightContext, shouldOpenNightFirst, showNightWinner } from "./nightWinnerView.js?v=night-4";
const VIEWS = ["table", "night", "ranking", "last30", "compare", "sales", "kills", "crybaby"];
const refreshButton = document.getElementById("refresh");
const updatedAtElement = document.getElementById("updated-at");
const lightbox = document.getElementById("lightbox");

let teams = [];
let seasonId = getCurrentSeasonId();
// ESPN moves on to a new night at about 03:00 in New York (10:00 in Israel), but not at a
// fixed minute. While the page is visible, ask ESPN every few minutes whether another night
// has finished, and reload everything when one has.
const NEW_NIGHT_CHECK_MS = 5 * 60000;
const getLastNight = (league) => getLatestPeriod(league) - (league.status?.isExpired ? 0 : 1);
let loadedNight;
let lastNightCheck = 0;

const showView = () => {
  const requestedView = location.hash.replace("#", "");
  const view = VIEWS.includes(requestedView) ? requestedView : "table";
  VIEWS.forEach((name) => {
    document.getElementById(`view-${name}`).hidden = name !== view;
    document.querySelector(`[data-nav="${name}"]`).classList.toggle("active", name === view);
  });
  if (view === "sales" || view === "kills") showSales();
  if (view === "night") showNightWinner();
  if (view === "crybaby") showCrybaby();
  if (view === "ranking") showRanking();
  if (view === "last30") showLast30();
  if (view === "compare") showCompare();
};

const loadHistory = (latestPeriod) =>
  loadPeriodPoints(seasonId, latestPeriod)
    .then((periodPoints) => {
      const seasonHistory = buildSeasonHistory(periodPoints, teams.map((team) => team.teamId), latestPeriod);
      setMovements(Object.fromEntries(teams.map((team) => [team.teamId, getRankMovement(seasonHistory, team.teamId)])));
      setChartData({ teams, seasonHistory, latestPeriod });
    })
    .catch(() => {
      setMovements(Object.fromEntries(teams.map((team) => [team.teamId, null])));
      renderChartStatus("לא הצלחנו לטעון את היסטוריית העונה מ-ESPN.");
    });

const load = () => {
  refreshButton.disabled = true;
  updatedAtElement.textContent = "טוען...";
  resetRosters();
  return fetchLeague(getCurrentSeasonId())
    .then((league) => {
      seasonId = league.seasonId;
      lastNightCheck = Date.now();
      teams = toTeamSummaries(league);
      const leagueName = league.settings?.name ?? "Fantasy Summary";
      document.getElementById("league-name").textContent = leagueName;
      document.title = `Fantasy Summary · ${leagueName}`;
      updatedAtElement.textContent =
        "עודכן: " + new Intl.DateTimeFormat("he-IL", { dateStyle: "medium", timeStyle: "short" }).format(new Date());
      setTeams(teams);
      const latestPeriod = getLatestPeriod(league);
      const lastNight = getLastNight(league);
      loadedNight = lastNight;
      const teamsById = new Map(teams.map((team) => [team.teamId, team]));
      setSalesContext({ seasonId, latestPeriod, period: lastNight, teams: teamsById });
      setNightContext({ seasonId, latestPeriod, period: lastNight, teams: teamsById });
      setCrybabyContext({ seasonId, latestPeriod, period: lastNight, teams: teamsById });
      const isOnTable = ["", "#table"].includes(location.hash);
      if (isOnTable && shouldOpenNightFirst(lastNight)) {
        openNightFirst();
        history.replaceState(null, "", "#night");
      }
      setRankingContext({ seasonId, teams: teamsById });
      setLast30Context({ seasonId, period: lastNight, teams: teamsById });
      setCompareContext({ seasonId, teams: teamsById });
      showView();
      return loadHistory(latestPeriod);
    })
    .catch((error) => {
      updatedAtElement.textContent = "הטעינה נכשלה";
      renderStatus(`לא הצלחנו לטעון את הנתונים מ-ESPN (${error.message}). נסו לרענן.`, true);
    })
    .finally(() => {
      document.body.classList.remove("is-booting");
      showWhatsNewOnce();
      refreshButton.disabled = false;
    });
};

const initLightbox = () => {
  document.addEventListener("click", (event) => {
    const photoButton = event.target.closest("[data-photo]");
    if (!photoButton) {
      return;
    }
    document.getElementById("lightbox-image").src = photoButton.dataset.photo;
    document.getElementById("lightbox-caption").textContent = photoButton.dataset.caption;
    lightbox.showModal();
  });
  lightbox.addEventListener("click", () => lightbox.close());
};

document.getElementById("espn-link").href = ESPN_STANDINGS_URL;
refreshButton.addEventListener("click", load);
window.addEventListener("hashchange", showView);
function checkForNewNight() {
  if (document.hidden || refreshButton.disabled || loadedNight === undefined) return;
  if (Date.now() - lastNightCheck < NEW_NIGHT_CHECK_MS) return;
  lastNightCheck = Date.now();
  fetch(getLeagueUrl(seasonId, ["mStatus"]), { headers: { accept: "application/json" } })
    .then((response) => (response.ok ? response.json() : null))
    .then((league) => {
      if (league && getLastNight(league) > loadedNight && !refreshButton.disabled) load();
    })
    .catch(() => {});
}
document.addEventListener("visibilitychange", checkForNewNight);
setInterval(checkForNewNight, 60000);
setInterval(() => {
  if (!document.hidden && ["#sales", "#kills"].includes(location.hash)) showSales();
}, 5 * 60000);
initTable({
  onTeamSelected: (teamId) => {
    const team = teams.find((candidate) => candidate.teamId === teamId);
    if (team) {
      openRoster(team, seasonId);
    }
  }
});
initChart();
initRoster();
initCompare();
initMenu();
initWhatsNew();
initLightbox();
showView();
load();
