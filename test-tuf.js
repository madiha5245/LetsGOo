const username = "beginner25";

async function getTUFActivity() {
    try {
        const url =
            `https://tuf-stats.tashif.codes/${username}/heatmap`;

        const response = await fetch(url);
        const result = await response.json();

        if (result.status !== "success") {
            throw new Error("Could not retrieve activity");
        }

        console.log("Username:", result.username);
        console.log("Total submissions:", result.data.totalSubmissions);
        console.log("Active days:", result.data.totalActiveDays);

        console.log("\nDaily contributions:");

        for (const day of result.data.dailyContributions) {
            console.log(day.date, "->", day.count, "submissions");
        }

    } catch (error) {
        console.error("Error:", error.message);
    }
}

getTUFActivity();