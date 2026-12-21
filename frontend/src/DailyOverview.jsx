import { sampleDailyActivities } from "./sampleDashboardData.js";

const now = new Date();

function getGreeting(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function DailyOverview() {
  const completedCount = sampleDailyActivities.filter(
    (activity) => activity.completed,
  ).length;
  const remainingCount = sampleDailyActivities.length - completedCount;
  const progress = Math.round(
    (completedCount / sampleDailyActivities.length) * 100,
  );
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(now);

  return (
    <section className="daily-overview-card" aria-labelledby="daily-overview-title">
      <header className="daily-overview-header">
        <div>
          <p className="dashboard-eyebrow">DAILY OVERVIEW</p>
          <h2 id="daily-overview-title">{getGreeting()}!</h2>
          <time className="daily-overview-date" dateTime={now.toISOString()}>
            {dateLabel}
          </time>
        </div>
        <div className="daily-overview-progress-summary">
          <strong>{progress}%</strong>
          <span>daily progress</span>
        </div>
      </header>

      <div className="daily-overview-metrics">
        <div className="daily-overview-metric">
          <span>Completed today</span>
          <strong>{completedCount}</strong>
        </div>
        <div className="daily-overview-metric">
          <span>Activities remaining</span>
          <strong>{remainingCount}</strong>
        </div>
        <div className="daily-overview-metric daily-overview-metric-progress">
          <div className="daily-overview-progress-label">
            <span>Overall progress</span>
            <strong>{progress}%</strong>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Daily activity progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <ul className="daily-activity-list">
        {sampleDailyActivities.map((activity) => (
          <li className="daily-activity-item" key={activity.id}>
            <span
              className={`daily-activity-indicator${activity.completed ? " is-complete" : ""}`}
              aria-hidden="true"
            >
              {activity.completed ? "✓" : ""}
            </span>
            <div className="daily-activity-details">
              <strong>{activity.name}</strong>
              <span>{activity.detail}</span>
            </div>
            <span
              className={`activity-status${activity.completed ? " is-complete" : ""}`}
            >
              {activity.completed ? "Completed" : "Remaining"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default DailyOverview;
