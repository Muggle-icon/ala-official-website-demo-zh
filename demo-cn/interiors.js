(() => {
  const menu = document.querySelector(".site-menu");
  if (menu) {
    const close = () => { menu.open = false; };
    document.addEventListener("click", (event) => {
      if (menu.open && !menu.contains(event.target)) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.open) {
        close();
        menu.querySelector("summary").focus();
      }
    });
    window.matchMedia("(min-width: 1011px)").addEventListener("change", close);
  }
  const links = [...document.querySelectorAll(".rail a")];
  if (!links.length) return;
  const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
  let scheduled = false;
  function updateRail() {
    scheduled = false;
    const passed = sections.filter((section) => section && section.getBoundingClientRect().top <= 135);
    const selected = passed.at(-1) || sections[0];
    for (const link of links) {
      if (link.hash === "#" + selected.id) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(updateRail);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  updateRail();
})();
