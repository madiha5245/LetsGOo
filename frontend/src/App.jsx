import { useState } from "react";
import DashboardHome from "./DashboardHome.jsx";
import MyTrackers from "./MyTrackers.jsx";
import Sidebar from "./Sidebar.jsx";
import TufDashboard from "./TufDashboard.jsx";
import "./DashboardLayout.css";

const navigationItems = [
  "Dashboard",
  "My Trackers",
  "Goals",
  "Calendar",
  "Worksheets",
  "Insights",
  "Reflections",
  "DSA Tracker",
];

function App() {
  const [activePage, setActivePage] = useState("Dashboard");

  let pageContent;
  if (activePage === "Dashboard") {
    pageContent = <DashboardHome onNavigate={setActivePage} />;
  } else if (activePage === "My Trackers") {
    pageContent = <MyTrackers />;
  } else if (activePage === "DSA Tracker") {
    pageContent = <TufDashboard />;
  } else {
    pageContent = (
      <section className="future-page">
        <p className="dashboard-eyebrow">LET'SGOO WORKSPACE</p>
        <h1>{activePage}</h1>
        <p>This section is a placeholder for a future step.</p>
      </section>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        navigationItems={navigationItems}
        onNavigate={setActivePage}
      />
      <main className="app-main">{pageContent}</main>
    </div>
  );
}

export default App;
