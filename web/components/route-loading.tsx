export function RouteLoading({ page }: { page: string }) {
  return (
    <main className="um-page" aria-busy="true" aria-label={`Loading ${page}`}>
      <aside className="um-sidebar" aria-hidden="true">
        <div className="um-brand">
          <span className="um-brand-mark">H</span>
          Hope, Inc. ERP
        </div>
        <div className="route-loading-sidebar" />
      </aside>
      <div className="um-main">
        <header className="um-topbar">
          <h1>Loading...</h1>
        </header>
        <div className="um-content">
          <div className="route-loading-card route-loading-wide" />
          <div className="route-loading-grid">
            <div className="route-loading-card" />
            <div className="route-loading-card" />
            <div className="route-loading-card" />
          </div>
        </div>
      </div>
    </main>
  );
}
