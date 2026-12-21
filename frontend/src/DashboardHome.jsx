import DailyOverview from "./DailyOverview.jsx";
import TrackerCard from "./TrackerCard.jsx";
import { sampleTrackers } from "./sampleDashboardData.js";

function DashboardHome({ onNavigate }) {
  return (
    <div className="dashboard-home">
      <header className="dashboard-home-header">
        <p className="dashboard-eyebrow">LET'SGOO WORKSPACE</p>
        <h1>Welcome to LetsGOo</h1>
        <p>Your progress, plans, and trackers in one place.</p>
      </header>

      <div className="dashboard-home-grid">
        <DailyOverview />

        <section className="tracker-preview-section">
          <div className="dashboard-section-heading">
            <div>
              <h2>My Trackers</h2>
              <p>Your daily progress at a glance.</p>
            </div>
            <button
              className="text-button"
              type="button"
              onClick={() => onNavigate("My Trackers")}
            >
              View all trackers
            </button>
          </div>
          <div className="tracker-card-grid">
            {sampleTrackers.map((tracker) => (
              <TrackerCard key={tracker.id} tracker={tracker} />
            ))}
          </div>
        </section>

        <section className="dashboard-home-card dashboard-home-card-compact">
          <h2>Goals</h2>
          <p>Your goals and progress will appear here.</p>
        </section>

        <section className="dashboard-home-card dashboard-home-card-compact">
          <h2>Calendar</h2>
          <p>Your upcoming schedule will appear here.</p>
        </section>
      </div>
    </div>
  );
}

export default DashboardHome;
