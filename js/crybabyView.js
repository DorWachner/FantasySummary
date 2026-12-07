import { TEAMS_WITH_PHOTOS } from "./config.js";
import { fetchNightGaps } from "./crybaby.js";
import { FACES, GENERIC_FACE, faceLayout } from "./faces.js";
import { formatShortDate, getPeriodDate } from "./dates.js";
import { isSoundOn, setSoundOn } from "./drumroll.js";
import { playSadTrombone, stopSadTrombone } from "./sadTrombone.js";

const RAIN_DROPS = 70;
const CULPRITS = 3;
const root = document.getElementById("crybaby-content");
const replayButton = document.getElementById("crybaby-replay");
const soundButton = document.getElementById("crybaby-sound");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const number = new Intl.NumberFormat("he-IL", { maximumFractionDigits: 1 });
const signedFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1, signDisplay: "exceptZero" });
// Isolated left-to-right, so the minus stays in front of the number in the Hebrew page.
const signed = { format: (value) => "\u2066" + signedFormat.format(value).replace("-", "\u2212") + "\u2069" };
let context;
let gaps;

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showSoundState() {
  const on = isSoundOn();
  soundButton.textContent = on ? "🔊 צליל" : "🔇 ללא צליל";
  soundButton.setAttribute("aria-pressed", String(on));
}

soundButton.addEventListener("click", () => {
  setSoundOn(!isSoundOn());
  if (!isSoundOn()) stopSadTrombone();
  showSoundState();
});
window.addEventListener("hashchange", () => {
  if (location.hash !== "#crybaby") stopSadTrombone();
  showSoundState();
});
showSoundState();

function photoUrl(team, full) {
  if (TEAMS_WITH_PHOTOS.has(team?.teamId)) return "photos/" + team.teamId + (full ? "-full.jpg" : ".jpg");
  return team?.espnLogoUrl ?? "";
}

// The loser's face up close, with a tear under each eye.
function cryingFace(team) {
  const face = (TEAMS_WITH_PHOTOS.has(team?.teamId) && FACES[team.teamId]) || GENERIC_FACE;
  const layout = faceLayout(face);
  const frame = element("div", "", "cry-face");
  const layer = element("div", "", "cry-layer");
  Object.assign(layer.style, { left: layout.left + "%", top: layout.top + "%", width: layout.width + "%", height: layout.height + "%" });
  const photo = element("img", "", "cry-photo");
  photo.alt = "";
  const url = photoUrl(team, true);
  if (url) photo.src = url;
  layer.append(photo);
  face.tears.forEach(([x, y], index) => {
    const tear = element("span", "", "cry-tear");
    Object.assign(tear.style, { left: x + "%", top: y + "%" });
    tear.style.setProperty("--tear-delay", index * 0.35 + "s");
    tear.append(element("span", "", "cry-streak"));
    for (let drop = 0; drop < 3; drop++) {
      const node = element("span", "", "cry-drop");
      node.style.setProperty("--drop", String(drop));
      tear.append(node);
    }
    layer.append(tear);
  });
  frame.append(layer);
  return frame;
}

const TISSUE_SVG = '<svg viewBox="0 0 64 56" aria-hidden="true"><path d="M10 22 C12 8 20 6 24 16 C28 4 38 4 40 16 C44 6 54 8 54 22 L51 50 C40 54 24 54 13 50 Z" fill="#fff" stroke="#cbd5e1" stroke-width="1.5"/><path d="M18 26 C22 30 26 30 30 27 M34 30 C38 33 42 32 46 28" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-linecap="round"/></svg>';

function tissue() {
  const node = element("div", "", "cry-tissue");
  const paper = element("span", "", "cry-tissue-paper");
  paper.innerHTML = TISSUE_SVG;
  node.append(element("span", "הנה, טישו 🤧", "cry-bubble"), paper, element("span", "🫴", "cry-hand"));
  return node;
}

function rain() {
  const layer = element("div", "", "cry-rain");
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < RAIN_DROPS; i++) {
    const drop = element("i");
    drop.style.setProperty("--x", (Math.random() * 110 - 5).toFixed(1) + "%");
    drop.style.setProperty("--y", (Math.random() * 95).toFixed(1) + "%");
    drop.style.setProperty("--delay", (-Math.random() * 1.2).toFixed(2) + "s");
    drop.style.setProperty("--speed", (0.55 + Math.random() * 0.5).toFixed(2) + "s");
    drop.style.setProperty("--length", (14 + Math.random() * 22).toFixed(0) + "px");
    layer.append(drop);
  }
  return layer;
}

function playerLine(row) {
  const item = element("li");
  const name = element("strong", row.name);
  name.dir = "auto";
  const detail = row.debut
    ? number.format(row.points) + " נק׳ · משחק ראשון העונה"
    : number.format(row.points) + " נק׳ במקום ממוצע " + number.format(row.expected);
  item.append(name, element("span", detail), element("b", signed.format(row.gap)));
  return item;
}

function verdict(loser, team, date) {
  const card = element("article", "", "cry-card");
  const name = element("h3", team?.teamName ?? "");
  name.dir = "auto";
  const manager = element("p", team?.managerName ?? "", "cry-manager");
  manager.dir = "auto";
  const stat = element("p", "", "cry-stat");
  stat.append(element("strong", signed.format(loser.gap)), element("span", "נקודות מול הצפי"));
  const detail = element("p", number.format(loser.points) + " נקודות במקום " + number.format(loser.expected) +
    " שהשחקנים שעלו לפרקט עושים בממוצע", "cry-detail");
  card.append(element("p", "הבכיין היומי · " + date, "cry-award"), name, manager, stat, detail);
  const culprits = loser.players.filter((row) => row.gap < 0).slice(0, CULPRITS);
  if (culprits.length) {
    const list = element("ul", "", "cry-culprits");
    list.append(...culprits.map(playerLine));
    card.append(element("p", "האשמים:", "cry-culprits-title"), list);
  }
  return card;
}

function numberCell(label, text, active = false) {
  const td = element("td", "", "sales-number night-number" + (active ? " active" : ""));
  td.dataset.label = label;
  td.append(element("span", text));
  return td;
}

function board(date) {
  const section = element("section", "", "card sales-board cry-board");
  const header = element("header", "", "sales-board-header");
  header.append(element("h3", "טבלת הבכי · " + date));
  const table = element("table", "", "sales-table night-table cry-table");
  const headRow = element("tr");
  for (const label of ["מקום", "קבוצה", "נקודות", "צפי", "מול הצפי"]) {
    const th = element("th", label);
    th.scope = "col";
    if (!["מקום", "קבוצה"].includes(label)) th.className = "sales-number";
    headRow.append(th);
  }
  const thead = element("thead");
  thead.append(headRow);
  const tbody = element("tbody");
  gaps.forEach((row, index) => {
    const team = context.teams.get(row.teamId);
    const tr = element("tr");
    const standing = element("td", "", "sales-standing");
    standing.append(element("span", String(index + 1), "sales-rank"));
    const teamCell = element("td", "", "night-team-cell");
    const photo = element("img", "", "night-row-photo");
    photo.alt = "";
    const url = photoUrl(team, false);
    if (url) photo.src = url;
    const names = element("div", "", "night-team-names");
    const name = element("strong", (index === 0 ? "😭 " : "") + (team?.teamName ?? ""));
    name.dir = "auto";
    name.dataset.rank = String(index + 1);
    const manager = element("span", team?.managerName ?? "");
    manager.dir = "auto";
    names.append(name, manager);
    teamCell.append(photo, names);
    const gapCell = numberCell("מול הצפי", signed.format(row.gap), true);
    gapCell.classList.add(row.gap < 0 ? "cry-minus" : "cry-plus");
    tr.append(standing, teamCell,
      numberCell("נקודות", number.format(row.points)),
      numberCell("צפי", number.format(row.expected)),
      gapCell);
    tbody.append(tr);
  });
  table.append(thead, tbody);
  const scroll = element("div", "", "sales-table-wrap");
  scroll.append(table);
  section.append(header, element("p",
    "הצפי הוא סכום הממוצעים העונתיים (עד אותו לילה) של השחקנים בהרכב שעלו לפרקט. מי שהכי רחוק מתחת לצפי הוא הבכיין.",
    "hint"), scroll);
  return section;
}

function render() {
  const played = gaps.filter((row) => row.players.length);
  if (!played.length) {
    root.replaceChildren(element("p", "לא היו משחקים בלילה האחרון, אז אין על מה לבכות.", "status"));
    return;
  }
  const loser = played[0];
  const team = context.teams.get(loser.teamId);
  const date = formatShortDate(getPeriodDate(context.period, context.latestPeriod));
  const stage = element("div", "", "cry-stage");
  stage.setAttribute("role", "img");
  stage.setAttribute("aria-label", "הבכיין היומי: " + (team?.teamName ?? "") + " בוכה בגשם ומקבל טישו");
  const title = element("p", "הבכיין היומי 😭", "cry-title");
  const portrait = element("div", "", "cry-portrait");
  portrait.append(cryingFace(team), tissue());
  stage.append(element("div", "", "cry-clouds"), rain(), title, portrait);
  root.replaceChildren(stage, verdict(loser, team, date), board(date));
  play(stage);
}

function play(stage) {
  stopSadTrombone();
  stage.classList.remove("playing");
  if (reducedMotion.matches) {
    stage.classList.add("still");
    return;
  }
  // Restart the CSS animations from their first frame.
  void stage.offsetWidth;
  stage.classList.add("playing");
  playSadTrombone(2.4);
}

replayButton.addEventListener("click", () => {
  const stage = root.querySelector(".cry-stage");
  if (stage) play(stage);
});

export function setCrybabyContext(value) {
  context = value;
  gaps = undefined;
  root.replaceChildren(element("p", "מחפשים מי בוכה הבוקר…", "status"));
}

export function showCrybaby() {
  if (!context) return;
  if (gaps) {
    render();
    return;
  }
  const current = context;
  fetchNightGaps(current.seasonId, current.period, current.latestPeriod)
    .then((result) => {
      if (current !== context) return;
      gaps = result;
      if (!document.getElementById("view-crybaby").hidden) render();
    })
    .catch(() => {
      if (current !== context) return;
      root.replaceChildren(element("p", "לא הצלחנו לטעון את הלילה האחרון מ-ESPN. נסו לרענן.", "status"));
    });
}
