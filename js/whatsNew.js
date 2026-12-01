// A small "what's new" note, shown once per browser, and only through LAST_DAY (Israel time).
// To announce something new later, change WHATS_NEW_ID, LAST_DAY and the text in index.html.
const WHATS_NEW_ID = "roster-by-average";
const LAST_DAY = "2026-12-01";
const SEEN_KEY = "whatsNewSeen";

const getTodayInIsrael = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

const dialog = document.getElementById("whats-new-dialog");

const hasSeen = () => {
  try { return localStorage.getItem(SEEN_KEY) === WHATS_NEW_ID; } catch { return true; }
};

const markSeen = () => {
  try { localStorage.setItem(SEEN_KEY, WHATS_NEW_ID); } catch { /* storage blocked: nothing to remember */ }
};

export const showWhatsNewOnce = () => {
  if (getTodayInIsrael() > LAST_DAY || hasSeen() || dialog.open) return;
  markSeen();
  dialog.showModal();
};

export const initWhatsNew = () => {
  document.getElementById("whats-new-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
};
