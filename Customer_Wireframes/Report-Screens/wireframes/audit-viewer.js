(() => {
  const buttons = [...document.querySelectorAll("[data-audit-state]")];
  const views = [...document.querySelectorAll("[data-audit-view]")];
  const superadminNav = document.querySelector("[data-superadmin-nav]");
  function activate(state) {
    const selected = views.some(view => view.dataset.auditView === state) ? state : "eligible";
    views.forEach(view => { view.hidden = view.dataset.auditView !== selected; });
    if (superadminNav) superadminNav.hidden = selected !== "eligible";
    buttons.forEach(button => {
      const on = button.dataset.auditState === selected;
      button.classList.toggle("is-selected", on);
      button.setAttribute("aria-pressed", String(on));
    });
  }
  buttons.forEach(button => button.addEventListener("click", () => activate(button.dataset.auditState)));
  activate(new URLSearchParams(location.search).get("state") || "eligible");
})();