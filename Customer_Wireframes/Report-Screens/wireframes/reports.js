(() => {
  const pages = [...document.querySelectorAll("[data-report]")];
  const navButtons = [...document.querySelectorAll("[data-report-button]")];
  let activeId = "product-master-list";
  const params = new URLSearchParams(location.search);
  function setState(page, state) {
    page.querySelectorAll("[data-state-view]").forEach(panel => { panel.hidden = panel.dataset.stateView !== state; });
    page.querySelectorAll("[data-state-button]").forEach(button => {
      const selected = button.dataset.stateButton === state;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    const tools = page.querySelector(".tool-actions");
    if (tools) tools.hidden = state === "denied" || state === "no-report" || state === "report-only";
    const filters = page.querySelector(".filter-panel");
    if (filters) filters.hidden = state === "denied" || state === "no-report" || state === "report-only";
  }
  function activate(id, state) {
    const page = pages.find(item => item.dataset.report === id) || pages[0];
    activeId = page.dataset.report;
    pages.forEach(item => { item.hidden = item !== page; });
    navButtons.forEach(button => {
      const selected = button.dataset.reportButton === activeId;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-current", selected ? "page" : "false");
    });
    const allowed = [...page.querySelectorAll("[data-state-button]")].map(button => button.dataset.stateButton);
    setState(page, allowed.includes(state) ? state : "results");
    document.title = page.querySelector(".screen-heading h2").textContent + " | Hope, Inc. Reports";
    window.scrollTo(0, 0);
  }
  navButtons.forEach(button => button.addEventListener("click", () => activate(button.dataset.reportButton, "results")));
  document.querySelectorAll("[data-state-button]").forEach(button => button.addEventListener("click", () => setState(button.closest("[data-report]"), button.dataset.stateButton)));
  document.querySelectorAll("[data-state-return]").forEach(button => button.addEventListener("click", () => setState(button.closest("[data-report]"), button.dataset.stateReturn)));
  document.querySelectorAll("[data-print]").forEach(button => button.addEventListener("click", () => window.print()));
  const toast = document.querySelector(".toast");
  document.querySelectorAll("[data-generate]").forEach(button => button.addEventListener("click", () => {
    toast.textContent = "Static prototype only. No report was generated and no data request was sent.";
    toast.hidden = false;
    window.setTimeout(() => { toast.hidden = true; }, 2600);
  }));
  activate(params.get("report") || "product-master-list", params.get("state") || "results");
})();