const year = 2026;

const dates = [];

let currentDate = new Date(year, 0, 1);

while (currentDate.getFullYear() === year) {
    dates.push(new Date(currentDate));

    currentDate.setDate(currentDate.getDate() + 1);
}

console.log("Total dates:", dates.length);

console.log("First date:", dates[0]);
console.log("Last date:", dates[dates.length - 1]);