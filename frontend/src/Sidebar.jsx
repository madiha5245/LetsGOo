function Sidebar({ activePage, navigationItems, onNavigate }) {
  return (
    <aside className="app-sidebar">
      <div className="sidebar-brand">
        <span className="sidebar-brand-mark" aria-hidden="true">
          L
        </span>
        <div>
          <strong>LetsGOo</strong>
          <span className="sidebar-brand-caption">College workspace</span>
        </div>
      </div>

      <nav className="sidebar-navigation" aria-label="Main navigation">
        {navigationItems.map((item) => (
          <button
            key={item}
            className={`sidebar-navigation-item${activePage === item ? " is-active" : ""}`}
            type="button"
            aria-current={activePage === item ? "page" : undefined}
            onClick={() => onNavigate(item)}
          >
            {item}
          </button>
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;
