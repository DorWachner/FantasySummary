// The navigation drawer: closed by default, slides in from the right over the page.
const toggle = document.getElementById("menu-toggle");
const drawer = document.getElementById("menu");
const backdrop = document.getElementById("menu-backdrop");

const isOpen = () => document.body.classList.contains("menu-open");

const setOpen = (open) => {
  const hadFocus = drawer.contains(document.activeElement);
  document.body.classList.toggle("menu-open", open);
  drawer.inert = !open;
  toggle.setAttribute("aria-expanded", String(open));
  if (open) {
    (drawer.querySelector("a.active") ?? drawer.querySelector("a")).focus({ preventScroll: true });
  } else if (hadFocus) {
    toggle.focus({ preventScroll: true });
  }
};

export const initMenu = () => {
  toggle.addEventListener("click", () => setOpen(!isOpen()));
  backdrop.addEventListener("click", () => setOpen(false));
  document.getElementById("menu-close").addEventListener("click", () => setOpen(false));
  drawer.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      setOpen(false);
      scrollTo(0, 0);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) setOpen(false);
  });
};
