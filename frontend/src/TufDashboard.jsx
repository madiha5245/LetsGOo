import { useEffect, useState } from "react";
import ContributionCalendar from "./ContributionCalender";
import "./App.css";

function StatCard(props) {
  return (
    <div className="stat-card">
      <h2>{props.value}</h2>
      <p>{props.title}</p>
    </div>
  );
}

function TufDashboard() {
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchActivity() {
      try {
        const response = await fetch("http://localhost:5000/tuf");

        if (!response.ok) {
          throw new Error("Could not fetch activity");
        }

        const data = await response.json();
        setActivity(data.data ?? data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    fetchActivity();
  }, []);

  if (loading) return <h2>Loading your activity...</h2>;
  if (error) return <h2>Error: {error}</h2>;
  if (!activity) return <h2>No activity found.</h2>;

  return (
    <div className="dashboard">
      <h1>Let'sGOo</h1>
      <p className="subtitle">Your progress, one day at a time.</p>

      <div className="stats">
        <StatCard value={activity.data.totalSubmissions} title="Total Submissions" />
        <StatCard value={activity.data.totalActiveDays} title="Active Days" />
        <StatCard value={activity.data.currentStreak} title="Current Streak 🔥" />
        <StatCard value={activity.data.longestStreak} title="Longest Streak" />
      </div>

      <h2>DSA Activity</h2>
      <ContributionCalendar contributions={activity.data.dailyContributions} />
      <p>TakeUForward · {activity.data.username || "beginner25"}</p>
    </div>
  );
}

export default TufDashboard;
