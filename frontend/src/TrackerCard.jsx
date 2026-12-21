function formatDurationTargetValue(targetValue, unit) {
  const divisor = unit === "hours" ? 3600 : 60;
  const converted = targetValue / divisor;
  return Number.isInteger(converted) ? converted : converted.toFixed(2);
}

function TrackerCard({ tracker }) {
  const isSampleTracker = tracker.target !== undefined;
  const targetValue = Number(tracker.target_value);
  const targetLabel = isSampleTracker
    ? tracker.target
    : tracker.tracking_type === "completion"
      ? "Complete once"
      : `${targetValue} ${tracker.unit}`;

  const frequencyLabel =
    tracker.frequency === "custom"
      ? "Custom schedule"
      : tracker.frequency === "weekly"
        ? "Weekly"
        : "Daily";

  if (isSampleTracker) {
    const isComplete = tracker.progress === 100;

    return (
      <article className="tracker-card">
        <header className="tracker-card-header">
          <div>
            <h3>{tracker.name}</h3>
            <p>{tracker.target}</p>
          </div>
          <span
            className={`tracker-status${isComplete ? " is-complete" : ""}`}
          >
            {isComplete ? "Completed" : "In progress"}
          </span>
        </header>

        <div className="tracker-progress-label">
          <span>Today's progress</span>
          <strong>{tracker.todayProgress}</strong>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`${tracker.name} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={tracker.progress}
        >
          <span
            className="progress-fill"
            style={{ width: `${tracker.progress}%` }}
          />
        </div>
      </article>
    );
  }

  const targetDescription =
    tracker.tracking_type === "completion"
      ? "Complete once"
      : tracker.tracking_type === "duration"
        ? `${formatDurationTargetValue(targetValue, tracker.unit)} ${tracker.unit}`
        : `${targetValue} ${tracker.unit}`;

  return (
    <article className="tracker-card">
      <header className="tracker-card-header">
        <div>
          <h3>{tracker.name}</h3>
          <p>{tracker.description || targetDescription}</p>
        </div>
        <span className="tracker-status">
          {tracker.is_active === false ? "Archived" : "Active"}
        </span>
      </header>

      <div className="tracker-card-details">
        <span>{targetDescription}</span>
        <span>{frequencyLabel}</span>
        <span>{tracker.recording_method || "manual"}</span>
      </div>
    </article>
  );
}

export default TrackerCard;
