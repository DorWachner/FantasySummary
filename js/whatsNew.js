// A small "what's new" note, shown once per browser. To announce something new later,
// change WHATS_NEW_ID and the text in index.html, and everyone sees the note once more.
const WHATS_NEW_ID = "roster-by-average";
const SEEN_KEY = "whatsNewSeen";

const dialog = document.getElementById("whats-new-dialog");

const hasSeen = () => {
  try { return localStorage.getItem(SEEN_KEY) === WHATS_NEW_ID; } catch { return true; }
};

const markSeen = () => {
  try { localStorage.setItem(SEEN_KEY, WHATS_NEW_ID); } catch { /* storage blocked: nothing to remember */ }
};

export const showWhatsNewOnce = () => {
  if (hasSeen() || dialog.open) return;
  markSeen();
  dialog.showModal();
};

export const initWhatsNew = () => {
  document.getElementById("whats-new-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
};
