// const handle = process.argv[2];

// if (!handle) {
//     console.log("Please provide your Codeforces username.");
//     process.exit(1);
// }

// async function getSubmissions() {
//     try {
//         const url = new URL("https://codeforces.com/api/user.status");

//         url.searchParams.set("handle", handle);
//         url.searchParams.set("from", "1");
//         url.searchParams.set("count", "10");

//         const response = await fetch(url);
//         const data = await response.json();

//         if (data.status !== "OK") {
//             throw new Error(data.comment || "API request failed");
//         }

//         for (const submission of data.result) {
//             console.log({
//                 problem: submission.problem.name,
//                 verdict: submission.verdict,
//                 date: new Date(
//                     submission.creationTimeSeconds * 1000
//                 ).toLocaleString()
//             });
//         }
//     } catch (error) {
//         console.error("Error:", error.message);
//     }
// }

// getSubmissions();
const handle = process.argv[2];

async function getSubmissions() {
    try {
        console.log("1. Starting API request...");

        const url = new URL("https://codeforces.com/api/user.status");
        url.searchParams.set("handle", handle);
        url.searchParams.set("from", "1");
        url.searchParams.set("count", "10");

        const response = await fetch(url);
        console.log("2. Response received:", response.status);

        const data = await response.json();
        console.log("3. API status:", data.status);

        if (data.status !== "OK") {
            throw new Error(data.comment || "API request failed");
        }

        console.log("4. Number of submissions:", data.result.length);

        for (const submission of data.result) {
            console.log({
                problem: submission.problem.name,
                verdict: submission.verdict
            });
        }

    } catch (error) {
        console.error("Error:", error.message);
    }
}

getSubmissions();