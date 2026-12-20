import { getPlayerHeadshotUrl } from "./config.js";
import { COLUMNS, getGroupValue, getValue, loadPlayers, sortPlayers } from "./compare.js";
import { escapeHtml, formatNumber } from "./format.js";

const MAX_RESULTS = 8;
const MODES = ["player", "round", "team", "group"];

const statusElement = document.getElementById("compare-status");
const form = document.getElementById("compare-form");
const result = document.getElementById("compare-result");
const roundSelect = document.getElementById("compare-round");
const teamSelect = document.getElementById("compare-team");
const modeButtons = [...document.querySelectorAll("[data-compare-mode]")];

let context = null;
let playersPromise = null;
let players = new Map();
let mode = "player";
let mainId = null;
let rivalId = null;
let groupIds = [];
let sortKey = "fantasyAverage";
let isDescending = true;

const fantasyAverage = COLUMNS.find((column) => column.key === "fantasyAverage");
const simplify = (text) => text.normalize("NFD").replace(/[^\p{L}\p{N} ]/gu, "").toLowerCase();

const renderHeadshot = (player) =>
  `<img class="headshot" src="${getPlayerHeadshotUrl(player.playerId)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;

const getTeamName = (player) => context.teams.get(player.teamId)?.teamName ?? "שחקן חופשי";

const search = (text, excludedIds) => {
  const words = simplify(text).split(" ").filter(Boolean);
  const matches = [...players.values()].filter((player) => {
    const name = simplify(player.name);
    return !excludedIds.includes(player.playerId) && words.every((word) => name.includes(word));
  });
  return sortPlayers(matches, fantasyAverage, true).slice(0, MAX_RESULTS);
};

// A search box with a list of matching players, and the chosen players as removable chips under it.
const initPicker = (id, { getIds, onAdd, onRemove }) => {
  const root = document.getElementById(id);
  const input = root.querySelector("input");
  const list = root.querySelector(".picker-results");
  const chips = root.querySelector(".picker-chips");

  const close = () => {
    list.hidden = true;
  };
  const open = () => {
    const matches = search(input.value, [...getIds(), mainId]);
    list.innerHTML = matches.length
      ? matches.map((player) => {
        const value = getValue(fantasyAverage, player);
        return `<button type="button" data-player="${player.playerId}">${renderHeadshot(player)}
          <span><bdi>${escapeHtml(player.name)}</bdi><small>${escapeHtml(getTeamName(player))}</small></span>
          <b dir="ltr">${value === null ? "—" : formatNumber(value, 1)}</b></button>`;
      }).join("")
      : `<p class="muted">לא נמצא שחקן. החיפוש הוא באנגלית.</p>`;
    list.hidden = false;
  };
  const choose = (playerId) => {
    input.value = "";
    close();
    onAdd(playerId);
    render();
  };

  input.addEventListener("input", open);
  input.addEventListener("focus", open);
  input.addEventListener("keydown", (event) => {
    const first = list.querySelector("button");
    if (event.key === "Enter") {
      event.preventDefault();
      if (!list.hidden && first && input.value.trim()) choose(Number(first.dataset.player));
    }
    if (event.key === "ArrowDown" && !list.hidden && first) {
      event.preventDefault();
      first.focus();
    }
    if (event.key === "Escape") close();
  });
  list.addEventListener("keydown", (event) => {
    const step = { ArrowDown: "nextElementSibling", ArrowUp: "previousElementSibling" }[event.key];
    if (step) {
      event.preventDefault();
      (document.activeElement[step] ?? input).focus();
    }
    if (event.key === "Escape") {
      input.focus();
      close();
    }
  });
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-player]");
    if (button) choose(Number(button.dataset.player));
  });
  // Safari does not focus a clicked button, so outside clicks close the list, not focus changes.
  document.addEventListener("pointerdown", (event) => {
    if (!root.contains(event.target)) close();
  });
  root.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
  });
  chips.addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove]");
    if (button) {
      onRemove(Number(button.dataset.remove));
      render();
    }
  });

  return () => {
    chips.innerHTML = getIds().map((playerId) => players.get(playerId)).filter(Boolean).map((player) =>
      `<span class="chip">${renderHeadshot(player)}<bdi>${escapeHtml(player.name)}</bdi>
        <button type="button" data-remove="${player.playerId}" aria-label="הסרת ${escapeHtml(player.name)}">✕</button></span>`).join("");
  };
};

const getRivals = () => {
  const all = [...players.values()];
  const rivals = {
    player: () => all.filter((player) => player.playerId === rivalId),
    round: () => all.filter((player) => player.round === Number(roundSelect.value)),
    team: () => all.filter((player) => player.teamId === Number(teamSelect.value)),
    group: () => all.filter((player) => groupIds.includes(player.playerId))
  }[mode]();
  return rivals.filter((player) => player.playerId !== mainId);
};

const getRivalsName = () => ({
  player: "",
  round: `סיבוב ${roundSelect.value}`,
  team: context.teams.get(Number(teamSelect.value))?.teamName ?? "",
  group: "האוסף"
})[mode];

const formatValue = (column, value, digits = column.digits) =>
  value === null ? "—" : `<span dir="ltr">${formatNumber(value, digits)}${column.suffix ?? ""}</span>`;

// The best value of a column among the compared players, or null when they are all equal.
const getBest = (column, rows) => {
  const values = rows.map((player) => getValue(column, player)).filter((value) => value !== null);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return values.length < 2 || low === high ? null : column.lowerIsBetter ? low : high;
};

const renderHeader = (column) => {
  const isActive = column.key === sortKey;
  const direction = isActive ? (isDescending ? "descending" : "ascending") : "none";
  return `<th class="${isActive ? "active" : ""}" aria-sort="${direction}" title="${column.title}">
    <button type="button" data-sort-column="${column.key}">${column.label}<span class="arrow">${isActive ? (isDescending ? "▼" : "▲") : ""}</span></button></th>`;
};

// The names are a table of their own, outside the scrolling one: a sticky column inside it
// jumped while scrolling on phones. Both tables share fixed row heights (see the CSS).
const renderNameRow = (player, index) => `<tr class="${player.playerId === mainId ? "is-main" : ""}">
    <td><div class="compare-player">
      <span class="compare-rank">${index + 1}</span>${renderHeadshot(player)}
      <span class="compare-name">
        <bdi class="name">${escapeHtml(player.name)}</bdi>
        <small class="compare-team">${player.injuryLabel ? `<span class="badge">${escapeHtml(player.injuryLabel)}</span>` : ""}<bdi>${escapeHtml(getTeamName(player))}</bdi></small>
        <small>${player.round ? `סיבוב ${player.round}, בחירה ${player.pick}` : "לא נבחר בדראפט"}</small>
      </span>
    </div></td></tr>`;

const renderStatsRow = (player, best) => `<tr class="${player.playerId === mainId ? "is-main" : ""}">
    <th scope="row" class="visually-hidden">${escapeHtml(player.name)}</th>
    ${COLUMNS.map((column, columnIndex) => {
      const value = getValue(column, player);
      const classes = [column.key === sortKey ? "sorted" : "", value !== null && value === best[columnIndex] ? "best" : ""].join(" ");
      return `<td class="${classes}">${formatValue(column, value)}</td>`;
    }).join("")}
  </tr>`;

const renderResult = () => {
  const main = players.get(mainId);
  const rivals = getRivals();
  if (!main || !rivals.length) {
    const message = !main
      ? "בחרו שחקן כדי להתחיל."
      : { player: "עכשיו בחרו שחקן להשוות אליו.", group: "עכשיו הוסיפו שחקנים לאוסף.", round: "אין שחקנים אחרים בסיבוב הזה.", team: "אין שחקנים אחרים בקבוצה הזאת." }[mode];
    result.innerHTML = `<p class="status card">${message}</p>`;
    return;
  }
  const column = COLUMNS.find((candidate) => candidate.key === sortKey);
  const rows = sortPlayers([main, ...rivals], column, isDescending);
  const best = COLUMNS.map((candidate) => getBest(candidate, rows));
  const hasAverage = rivals.length > 1;
  const place = rows.indexOf(main) + 1;
  const scrollLeft = result.querySelector(".compare-scroll")?.scrollLeft ?? 0;
  result.innerHTML = `
    <p class="compare-summary"><strong><bdi>${escapeHtml(main.name)}</bdi></strong> במקום <strong>${place}</strong> מתוך ${rows.length} · ${column.title}${isDescending ? "" : " (מהנמוך לגבוה)"}</p>
    <div class="card compare-board">
      <table class="compare-table compare-names">
        <thead><tr><th>שחקן</th></tr></thead>
        <tbody>${rows.map(renderNameRow).join("")}</tbody>
        ${hasAverage ? `<tfoot><tr><td><span class="compare-average">ממוצע <bdi>${escapeHtml(getRivalsName())}</bdi></span><small>בלי <bdi>${escapeHtml(main.name)}</bdi></small></td></tr></tfoot>` : ""}
      </table>
      <div class="compare-scroll" tabindex="0" role="region" aria-label="טבלת השוואה">
        <table class="compare-table compare-stats">
          <thead><tr><th class="visually-hidden">שחקן</th>${COLUMNS.map(renderHeader).join("")}</tr></thead>
          <tbody>${rows.map((player) => renderStatsRow(player, best)).join("")}</tbody>
          ${hasAverage ? `<tfoot><tr><th scope="row" class="visually-hidden">ממוצע</th>
            ${COLUMNS.map((candidate) => `<td>${formatValue(candidate, getGroupValue(candidate, rivals), Math.max(candidate.digits, candidate.kind === "total" ? 1 : 0))}</td>`).join("")}</tr></tfoot>` : ""}
        </table>
      </div>
    </div>
    <p class="hint">לחיצה על כותרת ממיינת לפי השדה, ולחיצה נוספת הופכת את הכיוון. הערך הטוב בכל עמודה מודגש בירוק. גוללים הצידה לשאר השדות.</p>`;
  result.querySelector(".compare-scroll").scrollLeft = scrollLeft;
};

let renderPickers = [];

const render = () => {
  modeButtons.forEach((button) => {
    const isActive = button.dataset.compareMode === mode;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  MODES.forEach((name) => {
    document.getElementById(`compare-${name}-field`).hidden = name !== mode;
  });
  renderPickers.forEach((renderPicker) => renderPicker());
  renderResult();
};

const fillSelect = (select, options) => {
  const previous = select.value;
  select.innerHTML = options.map(([value, label]) => `<option value="${value}">${escapeHtml(label)}</option>`).join("");
  if (options.some(([value]) => String(value) === previous)) select.value = previous;
};

// Called after every league load; the players reload the next time the view is shown.
export const setCompareContext = (nextContext) => {
  context = nextContext;
  playersPromise = null;
};

export const showCompare = () => {
  if (!context || playersPromise) {
    return;
  }
  if (!players.size) statusElement.innerHTML = `<p class="status">טוען את נתוני השחקנים מ-ESPN...</p>`;
  const request = loadPlayers(context.seasonId);
  playersPromise = request;
  request
    .then((loaded) => {
      if (playersPromise !== request) return;
      players = new Map(loaded.map((player) => [player.playerId, player]));
      const rounds = [...new Set(loaded.map((player) => player.round).filter(Boolean))].sort((a, b) => a - b);
      fillSelect(roundSelect, rounds.map((round) => [round, `סיבוב ${round}`]));
      fillSelect(teamSelect, [...context.teams.values()].map((team) => [team.teamId, team.teamName]));
      statusElement.innerHTML = "";
      form.hidden = false;
      render();
    })
    .catch((error) => {
      if (playersPromise !== request) return;
      playersPromise = null;
      statusElement.innerHTML = `<p class="status error">לא הצלחנו לטעון את נתוני השחקנים (${escapeHtml(error.message)}).</p>`;
    });
};

export const initCompare = () => {
  renderPickers = [
    initPicker("compare-main", {
      getIds: () => (mainId ? [mainId] : []),
      onAdd: (playerId) => {
        mainId = playerId;
        if (rivalId === playerId) rivalId = null;
        groupIds = groupIds.filter((id) => id !== playerId);
      },
      onRemove: () => { mainId = null; }
    }),
    initPicker("compare-player-field", {
      getIds: () => (rivalId ? [rivalId] : []),
      onAdd: (playerId) => { rivalId = playerId; },
      onRemove: () => { rivalId = null; }
    }),
    initPicker("compare-group-field", {
      getIds: () => groupIds,
      onAdd: (playerId) => { groupIds = [...groupIds, playerId]; },
      onRemove: (playerId) => { groupIds = groupIds.filter((id) => id !== playerId); }
    })
  ];
  modeButtons.forEach((button) => button.addEventListener("click", () => {
    mode = button.dataset.compareMode;
    render();
  }));
  [roundSelect, teamSelect].forEach((select) => select.addEventListener("change", render));
  result.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sort-column]");
    if (!button) return;
    const key = button.dataset.sortColumn;
    isDescending = key === sortKey ? !isDescending : true;
    sortKey = key;
    renderResult();
    result.querySelector(`[data-sort-column="${key}"]`).focus({ preventScroll: true });
  });
};
