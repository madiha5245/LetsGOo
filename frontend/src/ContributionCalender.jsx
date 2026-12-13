
import "./ContributionCalendar.css";

function ContributionCalendar({ contributions }) {

  const year = 2026;
  const dates = [];

  let currentDate = new Date(year, 0, 1);

  while (currentDate.getFullYear() === year) {
    const dateString = [
      currentDate.getFullYear(),
      String(currentDate.getMonth() + 1).padStart(2, "0"),
      String(currentDate.getDate()).padStart(2, "0")
    ].join("-");

    dates.push(dateString);

    currentDate.setDate(currentDate.getDate() + 1);
  }

  return (
    <div>
      <h2>DSA Contribution Calendar</h2>

      <div className="calendar">
        {dates.map((date) => {

          const activity = contributions.find(
            (day) => day.date === date
          );

          const count = activity ? activity.count : 0;
          console.log(date, count);

          return (
            <div
              key={date}
              className={`calendar-day ${count > 0 ? "active" : "inactive"}`}
              title={`${date}: ${count} submissions`}
            ></div>
          );
        })}
      </div>
    </div>
  );
}

export default ContributionCalendar;
