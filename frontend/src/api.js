const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(payload?.message || "The request could not be completed.");
  }

  return payload;
}

export function getTrackers() {
  return request("/api/trackers");
}

export function createTracker(tracker) {
  return request("/api/trackers", {
    method: "POST",
    body: JSON.stringify(tracker),
  });
}

export function getCalendar({ startDate, endDate, trackerId }) {
  const query = new URLSearchParams({
    start_date: startDate,
    end_date: endDate,
    tracker_id: trackerId,
  });

  return request(`/api/calendar?${query.toString()}`);
}
