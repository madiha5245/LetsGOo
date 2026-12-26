import { useCallback, useEffect, useState } from "react";
import { createTracker,updateTracker, getCalendar, getTrackers, syncTracker } from "./api.js";

const weekdays = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 7, label: "Sun" },
];

const initialForm = {
  name: "",
  description: "",
  tracking_type: "completion",
  target_value: "1",
  unit: "",
  frequency: "daily",
  scheduled_days: [],
  recording_method: "manual",
  reminder_time: "",
  colour: "#2563EB",
};

function CreateTrackerForm({ onClose, onCreated, tracker = null }) {
  const isEditing = Boolean(tracker);

  const [form, setForm] = useState(() => {
    if (!tracker) return initialForm;

    const targetValue =
      tracker.tracking_type === "duration"
        ? Number(tracker.target_value) /
          (tracker.unit === "hours" ? 3600 : 60)
        : Number(tracker.target_value);

    return {
      name: tracker.name || "",
      description: tracker.description || "",
      tracking_type: tracker.tracking_type,
      target_value: String(targetValue),
      unit: tracker.unit || "",
      frequency: tracker.frequency || "daily",
      scheduled_days: tracker.scheduled_days || [],
      recording_method: tracker.recording_method || "manual",
      reminder_time: tracker.reminder_time
        ? tracker.reminder_time.slice(0, 5)
        : "",
      colour: tracker.colour || "#2563EB",
    };
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sourceUrls, setSourceUrls] = useState(() => {
  const existingUrls = tracker?.sources?.map(
    (source) => source.source_url,
  ) || [];

  return existingUrls.length ? existingUrls : [""];
});

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateTrackingType(trackingType) {
    setForm((current) => ({
      ...current,
      tracking_type: trackingType,
      target_value: trackingType === "completion" ? "1" : "",
      unit: trackingType === "duration" ? "minutes" : "",
    }));
  }

  function toggleWeekday(day) {
    setForm((current) => ({
      ...current,
      scheduled_days: current.scheduled_days.includes(day)
        ? current.scheduled_days.filter((value) => value !== day)
        : [...current.scheduled_days, day].sort(),
    }));
  }

  function updateSource(index, value) {
    setSourceUrls((current) => current.map((url, urlIndex) => (
      urlIndex === index ? value : url
    )));
  }

  function removeSource(index) {
    setSourceUrls((current) => current.filter((_, urlIndex) => urlIndex !== index));
  }

  function addSource() {
    setSourceUrls((current) => [...current, ""]);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      tracking_type: form.tracking_type,
      target_value:
        form.tracking_type === "completion"
          ? 1
          : Number(form.target_value),
      frequency: form.frequency,
      recording_method: form.recording_method,
      reminder_time: form.reminder_time || undefined,
      colour: form.colour,
    };

    if (form.tracking_type === "quantity") {
      payload.unit = form.unit.trim();
    } else if (form.tracking_type === "duration") {
      payload.unit = form.unit;
    }

    if (form.frequency === "custom") {
      payload.scheduled_days = form.scheduled_days;
    }

    const trimmedSources = sourceUrls.map((url) => url.trim()).filter(Boolean);
    if (trimmedSources.length !== new Set(trimmedSources).size) {
      setError("Each source URL can only be added once.");
      return;
    }
    try {
      trimmedSources.forEach((url) => {
        const parsed = new URL(url);
        if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) {
          throw new Error();
        }
      });
    } catch {
      setError("Enter valid HTTP or HTTPS source URLs without credentials.");
      return;
    }
    if (trimmedSources.length) payload.source_urls = trimmedSources;

    setSubmitting(true);
    try {
      if (isEditing) {
        await updateTracker(tracker.id, payload);
      } else {
        await createTracker(payload);
      }
      onCreated();
      onClose();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="tracker-form-backdrop" role="presentation">
      <section
        className="tracker-form-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-tracker-title"
      >
        <header className="tracker-form-header">
          <div>
            <p className="dashboard-eyebrow">
              {isEditing ? "UPDATE ROUTINE" : "NEW ROUTINE"}
            </p>
            <h2 id="create-tracker-title">
              {isEditing ? "Edit Tracker" : "Create Tracker"}
            </h2>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Close create tracker form"
            onClick={onClose}
            disabled={submitting}
          >
            ×
          </button>
        </header>

        <form className="tracker-form" onSubmit={handleSubmit}>
          <div className="tracker-form-grid tracker-form-grid-redesigned">
            <label className="form-field">
              <span>Tracker name</span>
              <input
                type="text"
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                required
                autoFocus
              />
            </label>

            <label className="form-field">
              <span>Type</span>
              <select value={form.tracking_type} disabled={isEditing} onChange={(event) => updateTrackingType(event.target.value)}>
                <option value="completion">Completion</option>
                <option value="quantity">Quantity</option>
                <option value="duration">Duration</option>
              </select>
            </label>

            <label className="form-field">
              <span>Unit {form.tracking_type === "completion" && <small>(not required)</small>}</span>
              {form.tracking_type === "duration" ? (
                <select value={form.unit} onChange={(event) => updateField("unit", event.target.value)}>
                  <option value="minutes">Minutes</option>
                  <option value="hours">Hours</option>
                </select>
              ) : (
                <input type="text" value={form.unit} placeholder={form.tracking_type === "quantity" ? "e.g. pages" : "Not needed for completion"} disabled={form.tracking_type === "completion"} onChange={(event) => updateField("unit", event.target.value)} required={form.tracking_type === "quantity"} />
              )}
            </label>

            <label className="form-field">
              <span>Reminder <small>(optional)</small></span>
              <input type="time" value={form.reminder_time} onChange={(event) => updateField("reminder_time", event.target.value)} />
              <small className="form-helper">Shown in your local AM/PM format where supported.</small>
            </label>

            <label className="form-field">
              <span>Colour</span>
              <span className="colour-control"><input type="color" value={form.colour} onChange={(event) => updateField("colour", event.target.value.toUpperCase())} /><output>{form.colour}</output></span>
            </label>

            <fieldset className="form-field form-field-wide source-url-fieldset">
              <legend>Track <small>(source URLs, optional)</small></legend>
              <div className="source-url-list">
                {sourceUrls.map((url, index) => (
                  <div className="source-url-row" key={index}>
                    <input type="url" value={url} placeholder="https://example.com/resource" onChange={(event) => updateSource(index, event.target.value)} />
                    {sourceUrls.length > 1 && <button className="source-remove-button" type="button" onClick={() => removeSource(index)} aria-label={`Remove source URL ${index + 1}`}>×</button>}
                  </div>
                ))}
              </div>
              <button className="source-add-button" type="button" onClick={addSource} aria-label="Add another source URL">+</button>
            </fieldset>

            <label className="form-field form-field-wide">
              <span>Description <small>(optional)</small></span>
              <textarea rows="2" value={form.description} onChange={(event) => updateField("description", event.target.value)} />
            </label>

            {form.tracking_type !== "completion" && (
              <label className="form-field">
                <span>Target</span>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={form.target_value}
                  onChange={(event) =>
                    updateField("target_value", event.target.value)
                  }
                  required
                />
              </label>
            )}

            <label className="form-field">
              <span>Frequency</span>
              <select
                value={form.frequency}
                onChange={(event) =>
                  updateField("frequency", event.target.value)
                }
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom weekdays</option>
              </select>
            </label>

            {form.frequency === "custom" && (
              <fieldset className="form-field form-field-wide">
                <legend>Scheduled weekdays</legend>
                <div className="weekday-options">
                  {weekdays.map((weekday) => (
                    <label key={weekday.value}>
                      <input
                        type="checkbox"
                        checked={form.scheduled_days.includes(weekday.value)}
                        onChange={() => toggleWeekday(weekday.value)}
                      />
                      <span>{weekday.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset className="form-field form-field-wide">
              <legend>Recording method</legend>
              <div className="recording-options">
                <label>
                  <input
                    type="radio"
                    name="recording_method"
                    value="manual"
                    checked={form.recording_method === "manual"}
                    onChange={() =>
                      updateField("recording_method", "manual")
                    }
                  />
                  <span>Manual</span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="recording_method"
                    value="automatic"
                    checked={form.recording_method === "automatic"}
                    onChange={() => updateField("recording_method", "automatic")}
                  />
                  <span>Automatic <small>Configuration only — sync is not available yet</small></span>
                </label>
                <label>
                  <input
                    type="radio"
                    name="recording_method"
                    value="notification"
                    checked={form.recording_method === "notification"}
                    onChange={() => updateField("recording_method", "notification")}
                  />
                  <span>Notification <small>Configuration only — delivery is not available yet</small></span>
                </label>
              </div>
            </fieldset>

          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <footer className="tracker-form-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={submitting}
            >
              {submitting? isEditing? "Saving..." : "Creating..." : isEditing ? "Save Changes" : "Create Tracker"}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function toLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toUtcDateKey(date) {
  return date.toISOString().slice(0, 10);
}

function getCalendarRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 364);
  return { startDate: toLocalDateKey(start), endDate: toLocalDateKey(end) };
}

function getDetailForTracker(day, trackerId) {
  return [...(day.details || []), ...(day.historical_details || [])].find(
    (detail) => detail.tracker_id === trackerId,
  );
}

function hasActivity(detail) {
  return detail && Number(detail.actual_value) > 0;
}

function formatValue(value, unit) {
  const number = Number(value);
  const display = Number.isInteger(number) ? number : number.toFixed(2);
  return unit ? `${display} ${unit}` : display;
}

function getTrackerLabel(tracker) {
  if (tracker.tracking_type === "completion") return "Completion";
  return tracker.unit || tracker.tracking_type;
}

function getDisplayTargetValue(tracker) {
  const rawValue = Number(tracker.target_value);
  if (tracker.tracking_type !== "duration") return rawValue;
  const divisor = tracker.unit === "hours" ? 3600 : 60;
  return rawValue / divisor;
}

const HEX_COLOUR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function getSafeTrackerColour(colour) {
  return typeof colour === "string" && HEX_COLOUR_PATTERN.test(colour)
    ? colour.toUpperCase()
    : "#2563EB";
}

function getTrackerTarget(tracker) {
  if (tracker.tracking_type === "completion") return "Complete once";
  return `${formatValue(getDisplayTargetValue(tracker), tracker.unit)} daily target`;
}

function getStats(days, tracker) {
  const activityDates = new Set();
  let total = 0;

  days.forEach((day) => {
    const detail = getDetailForTracker(day, tracker.id);
    if (!hasActivity(detail)) return;
    activityDates.add(day.date);
    total += Number(detail.actual_value);
  });

  const orderedDates = [...activityDates].sort();
  let longestStreak = 0;
  let run = 0;
  let previous = null;
  orderedDates.forEach((date) => {
    if (previous) {
      const expected = new Date(`${previous}T00:00:00Z`);
      expected.setUTCDate(expected.getUTCDate() + 1);
      run = toUtcDateKey(expected) === date ? run + 1 : 1;
    } else {
      run = 1;
    }
    longestStreak = Math.max(longestStreak, run);
    previous = date;
  });

  let currentStreak = 0;
  const cursor = new Date();
  while (activityDates.has(toLocalDateKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    total,
    activeDays: activityDates.size,
    currentStreak,
    longestStreak,
  };
}

function getIntensity(detail, tracker) {
  if (!hasActivity(detail)) return 0;
  if (tracker.tracking_type === "completion") return 4;
  const progress = Number(detail.actual_value) / Number(detail.target_value);
  if (progress >= 1) return 4;
  if (progress >= 0.75) return 3;
  if (progress >= 0.4) return 2;
  return 1;
}

function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

function DayDetails({ day, tracker }) {
  const detail = getDetailForTracker(day, tracker.id);
  const hasRecordedActivity = hasActivity(detail);
  const actual = hasRecordedActivity
    ? tracker.tracking_type === "completion"
      ? "Completed"
      : formatValue(detail.actual_value, tracker.unit)
    : "No activity recorded";
  const target = getTrackerTarget(tracker);
  const progress =
    detail && tracker.tracking_type !== "completion" && hasRecordedActivity
      ? Math.round((Number(detail.actual_value) / Number(detail.target_value)) * 100)
      : null;

  return (
    <div className="tracker-day-details" role="status">
      <strong>{formatDate(day.date)}</strong>
      <span>{tracker.name}</span>
      <span>{actual}</span>
      <span>{target}</span>
      {progress !== null && <span>{progress}% of daily target</span>}
    </div>
  );
}

function ContributionHeatmap({ days, tracker }) {
  const [selectedDay, setSelectedDay] = useState(null);
  const dayByDate = new Map(days.map((day) => [day.date, day]));
  const start = days[0] ? new Date(`${days[0].date}T00:00:00Z`) : null;
  const end = days.at(-1) ? new Date(`${days.at(-1).date}T00:00:00Z`) : null;
  const cells = [];

  if (start && end) {
    const gridStart = new Date(start);
    gridStart.setUTCDate(start.getUTCDate() - start.getUTCDay());
    const gridEnd = new Date(end);
    gridEnd.setUTCDate(end.getUTCDate() + (6 - end.getUTCDay()));
    for (let date = new Date(gridStart); date <= gridEnd; date.setUTCDate(date.getUTCDate() + 1)) {
      const key = toUtcDateKey(date);
      cells.push(dayByDate.get(key) || null);
    }
  }

  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  const monthLabels = weeks.map((week, index) => {
    const firstDay = week.find(Boolean);
    const previous = index > 0 ? weeks[index - 1].find(Boolean) : null;
    if (!firstDay || (previous && firstDay.date.slice(0, 7) === previous.date.slice(0, 7))) return "";
    return new Intl.DateTimeFormat(undefined, { month: "short", timeZone: "UTC" }).format(
      new Date(`${firstDay.date}T00:00:00Z`),
    );
  });

  const recordedDays = days.filter((day) => hasActivity(getDetailForTracker(day, tracker.id)));
  const trackerColour = getSafeTrackerColour(tracker.colour);

  return (
    <section
      className="tracker-heatmap-panel"
      aria-label={`${tracker.name} activity over the last year`}
      style={{ "--tracker-colour": trackerColour }}
    >
      <div className="tracker-heatmap-heading">
        <div>
          <h2>Activity</h2>
          <p>Last 12 months</p>
        </div>
        <div className="heatmap-legend" aria-label="Activity intensity legend">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((level) => <i key={level} className={`heatmap-cell level-${level}`} />)}
          <span>More</span>
        </div>
      </div>

      {recordedDays.length === 0 && (
        <p className="heatmap-empty-message">No recorded activity in this period yet. Your calendar will fill as you log progress.</p>
      )}

      <div className="heatmap-scroll-area">
        <div className="heatmap-grid" style={{ "--week-count": weeks.length }}>
          <div className="heatmap-month-labels" style={{ gridTemplateColumns: `repeat(${weeks.length}, 14px)` }}>
            {monthLabels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}
          </div>
          <div className="heatmap-body">
            <div className="heatmap-weekday-labels" aria-hidden="true"><span>Sun</span><span>Tue</span><span>Thu</span><span>Sat</span></div>
            <div className="heatmap-weeks" style={{ gridTemplateColumns: `repeat(${weeks.length}, 14px)` }}>
              {weeks.flatMap((week, weekIndex) => week.map((day, dayIndex) => {
                if (!day) return <span className="heatmap-cell heatmap-cell-pad" key={`pad-${weekIndex}-${dayIndex}`} />;
                const detail = getDetailForTracker(day, tracker.id);
                if (detail?.actual_value > 0) {
                  console.log({
                    date: day.date,
                    actual: detail.actual_value,
                    target: detail.target_value,
                    trackerType: tracker.tracking_type
                  });
                }
                const level = getIntensity(detail, tracker);
                return <button key={day.date} type="button" className={`heatmap-cell level-${level}`} aria-label={`${formatDate(day.date)}: ${hasActivity(detail) ? "activity recorded" : "no activity"}`} onMouseEnter={() => setSelectedDay(day)} onFocus={() => setSelectedDay(day)} onClick={() => setSelectedDay(day)} />;
              }))}
            </div>
          </div>
        </div>
      </div>
      {selectedDay && <DayDetails day={selectedDay} tracker={tracker} />}
    </section>
  );
}

const SYNC_STATUS_LABELS = {
  awaiting_sync: "Awaiting sync",
  connected: "Synced",
  error: "Error",
  not_applicable: "Link only",
};

function formatSyncTimestamp(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

function SelectedTrackerDashboard({
  tracker,
  calendar,
  loading,
  error,
  onSync,
  syncing,
  syncFeedback,
  onEdit,
}) {
  if (loading) return <section className="tracker-dashboard-state" role="status">Loading tracker activity...</section>;
  if (error) return <section className="tracker-dashboard-state tracker-state-error" role="alert">{error}</section>;
  if (!calendar) return null;
  const stats = getStats(calendar.days, tracker);
  const totalLabel = tracker.tracking_type === "completion" ? "Total completions" : `Total ${tracker.tracking_type}`;
  const hasSyncableSource = (tracker.sources || []).some(
    (source) => source.is_enabled !== false && Boolean(source.provider),
  );
  return (
    <section className="selected-tracker-dashboard">
      <header className="selected-tracker-heading">
        <div className="selected-tracker-title-row">
          <div>
            <p className="dashboard-eyebrow">SELECTED TRACKER</p>
            <h2>{tracker.name}</h2>
          </div>
          <button
            className="secondary-button"
            type="button"
            onClick={onEdit}
          >
            Edit Tracker
          </button>
        </div>
        {tracker.description && <p>{tracker.description}</p>}
        <div className="selected-tracker-meta"><span>{getTrackerLabel(tracker)}</span><span>{getTrackerTarget(tracker)}</span><span className="tracker-colour-meta"><i style={{ background: tracker.colour || "#2563EB" }} />{tracker.colour || "#2563EB"}</span></div>
        {tracker.sources?.length > 0 && (
          <div className="selected-tracker-sources">
            <div className="selected-tracker-sources-header">
              <strong>Sources</strong>
              {hasSyncableSource && (
                <button
                  className="secondary-button sync-now-button"
                  type="button"
                  onClick={onSync}
                  disabled={syncing}
                >
                  {syncing ? "Syncing..." : "Sync now"}
                </button>
              )}
            </div>
            {syncFeedback && (
              <p
                className={`source-sync-feedback${syncFeedback.tone === "error" ? " is-error" : ""}`}
                role={syncFeedback.tone === "error" ? "alert" : "status"}
              >
                {syncFeedback.message}
              </p>
            )}
            {tracker.sources.map((source) => {
              const isSyncable = Boolean(source.provider);
              const lastSyncedLabel = formatSyncTimestamp(source.last_synced_at);
              const statusLabel = SYNC_STATUS_LABELS[source.sync_status] || source.sync_status;
              return (
                <div key={source.id} className="selected-tracker-source-row">
                  <a href={source.source_url} target="_blank" rel="noreferrer">{source.source_url}</a>
                  {isSyncable && (
                    <div className="source-sync-meta">
                      <span className={`source-sync-status is-${source.sync_status}`}>{statusLabel}</span>
                      {lastSyncedLabel && <span>Last synced: {lastSyncedLabel}</span>}
                      {source.last_error && (
                        <span className="source-sync-error">{source.last_error}</span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </header>
      <div className="tracker-stat-grid">
        <article><strong>{tracker.tracking_type === "completion" ? stats.total : formatValue(stats.total, tracker.unit)}</strong><span>{totalLabel}</span></article>
        <article><strong>{stats.activeDays}</strong><span>Active days</span></article>
        <article><strong>{stats.currentStreak}</strong><span>Current streak</span></article>
        <article><strong>{stats.longestStreak}</strong><span>Longest streak</span></article>
      </div>
      <ContributionHeatmap days={calendar.days} tracker={tracker} />
    </section>
  );
}

function MyTrackers() {
  const [trackers, setTrackers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [selectedTrackerId, setSelectedTrackerId] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState(null);
  const [editingTracker, setEditingTracker] = useState(null);

  const loadTrackers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await getTrackers();
      setTrackers(response.data);
      if (response.data.length > 0) {
        setCalendarLoading(true);
        setCalendarError("");
      } else {
        setCalendar(null);
        setCalendarLoading(false);
        setCalendarError("");
      }
      setSelectedTrackerId((current) =>
        response.data.some((tracker) => tracker.id === current)
          ? current
          : response.data[0]?.id ?? null,
      );
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const selectedTracker = trackers.find((tracker) => tracker.id === selectedTrackerId) ?? null;

  function selectTracker(trackerId) {
    if (trackerId === selectedTrackerId) return;
    setCalendarLoading(true);
    setCalendarError("");
    setSyncFeedback(null);
    setSelectedTrackerId(trackerId);
  }

  async function handleSyncSelectedTracker() {
    if (!selectedTracker || syncing) return;
    setSyncing(true);
    setSyncFeedback(null);
    try {
      const response = await syncTracker(selectedTracker.id);
      const result = response.data || {};
      const imported = result.imported ?? 0;
      const updated = result.updated ?? 0;
      const unchanged = result.unchanged ?? 0;
      const failed = result.failed_sources ?? 0;
      setSyncFeedback({
        tone: failed > 0 ? "error" : "success",
        message:
          failed > 0
            ? `Synced with ${failed} failed source(s): ${imported} imported, ${updated} updated, ${unchanged} unchanged.`
            : `Synced: ${imported} imported, ${updated} updated, ${unchanged} unchanged.`,
      });
      await loadTrackers();
    } catch (requestError) {
      setSyncFeedback({ tone: "error", message: requestError.message });
      await loadTrackers();
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    if (!selectedTracker) {
      return undefined;
    }
    let active = true;
    const { startDate, endDate } = getCalendarRange();
    getCalendar({ startDate, endDate, trackerId: selectedTracker.id })
      .then((response) => { console.log("Calendar response:", response.data); if (active) setCalendar(response.data);})
      .catch((requestError) => active && setCalendarError(requestError.message))
      .finally(() => active && setCalendarLoading(false));
    return () => { active = false; };
  }, [selectedTracker]);

  useEffect(() => {
    let active = true;

    getTrackers()
      .then((response) => {
        if (active) {
          setTrackers(response.data);
          const firstTrackerId = response.data[0]?.id ?? null;
          if (firstTrackerId) {
            setCalendarLoading(true);
            setCalendarError("");
          }
          setSelectedTrackerId((current) =>
            response.data.some((tracker) => tracker.id === current)
              ? current
              : firstTrackerId,
          );
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="my-trackers-page">
      <header className="workspace-page-header">
        <div>
          <p className="dashboard-eyebrow">YOUR ROUTINES</p>
          <h1>My Trackers</h1>
          <p>Keep an eye on the habits and practice you want to build.</p>
        </div>
        <button
          className="primary-button"
          type="button"
          onClick={() => { setEditingTracker(null); setFormOpen(true);}}
        >
          Create Tracker
        </button>
      </header>

      {loading && (
        <p className="tracker-state" role="status">
          Loading your trackers...
        </p>
      )}

      {!loading && error && (
        <section className="tracker-state tracker-state-error" role="alert">
          <p>{error}</p>
          <button className="secondary-button" type="button" onClick={loadTrackers}>
            Try again
          </button>
        </section>
      )}

      {!loading && !error && trackers.length === 0 && (
        <section className="tracker-state">
          <h2>No trackers yet</h2>
          <p>Create your first tracker to start building a routine.</p>
        </section>
      )}

      {!loading && !error && trackers.length > 0 && (
        <section className="my-trackers-dashboard">
          <aside className="tracker-list-panel" aria-label="Your trackers">
            <div className="tracker-list-panel-heading"><h2>Your trackers</h2><span>{trackers.length}</span></div>
            <div className="tracker-list">
              {trackers.map((tracker) => (
                <button key={tracker.id} type="button" className={`tracker-list-item${tracker.id === selectedTrackerId ? " is-selected" : ""}`} onClick={() => selectTracker(tracker.id)}>
                  <strong>{tracker.name}</strong>
                  <span>{getTrackerLabel(tracker)}</span>
                </button>
              ))}
            </div>
          </aside>
          {selectedTracker && (
            <SelectedTrackerDashboard
              tracker={selectedTracker}
              calendar={calendar}
              loading={calendarLoading}
              error={calendarError}
              onSync={handleSyncSelectedTracker}
              syncing={syncing}
              syncFeedback={syncFeedback}
              onEdit={() => { setEditingTracker(selectedTracker); setFormOpen(true); }}
            />
          )}
        </section>
      )}

      {formOpen && (
        <CreateTrackerForm
          tracker={editingTracker}
          onClose={() => {
            setFormOpen(false);
            setEditingTracker(null);
          }}
          onCreated={loadTrackers}
        />
      )}
    </div>
  );
}

export default MyTrackers;
