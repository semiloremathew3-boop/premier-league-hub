// db.js - connect to MongoDB Atlas, and fill an empty database with the sample league
const mongoose = require("mongoose");
const Team = require("./models/Team");
const Fixture = require("./models/Fixture");

async function connect() {
    // The connection string (with DB user + password) lives in .env, never in the code
    await mongoose.connect(process.env.MONGODB_URI, { dbName: "premierLeagueHub" });
    console.log("Connected to MongoDB");
}

const TEAMS = [
    ["Arsenal", "Emirates Stadium"], ["Man City", "Etihad Stadium"], ["Liverpool", "Anfield"],
    ["Chelsea", "Stamford Bridge"], ["Tottenham", "Tottenham Hotspur Stadium"], ["Newcastle", "St James' Park"],
    ["Aston Villa", "Villa Park"], ["Man United", "Old Trafford"]
];

// [matchday, home, away, homeGoals, awayGoals]. No score = not played yet.
const FIXTURES = [
    [1, "Arsenal", "Man United", 3, 0], [1, "Man City", "Tottenham", 2, 1], [1, "Liverpool", "Newcastle", 2, 0], [1, "Chelsea", "Aston Villa", 1, 1],
    [2, "Aston Villa", "Arsenal", 1, 2], [2, "Tottenham", "Chelsea", 1, 2], [2, "Liverpool", "Man City", 1, 1], [2, "Newcastle", "Man United", 2, 1],
    [3, "Arsenal", "Liverpool", 2, 2], [3, "Man City", "Chelsea", 3, 1], [3, "Tottenham", "Man United", 2, 2], [3, "Newcastle", "Aston Villa", 0, 1],
    [4, "Chelsea", "Arsenal", 1, 3], [4, "Man United", "Man City", 0, 2], [4, "Aston Villa", "Tottenham", 2, 2], [4, "Newcastle", "Liverpool", 1, 3],
    [5, "Arsenal", "Tottenham"], [5, "Man City", "Aston Villa"], [5, "Liverpool", "Chelsea"], [5, "Man United", "Newcastle"],
    [6, "Newcastle", "Arsenal"], [6, "Chelsea", "Man City"], [6, "Tottenham", "Liverpool"], [6, "Aston Villa", "Man United"],
    [7, "Arsenal", "Man City"], [7, "Liverpool", "Aston Villa"], [7, "Chelsea", "Man United"], [7, "Tottenham", "Newcastle"],
    [8, "Man United", "Arsenal"], [8, "Man City", "Newcastle"], [8, "Tottenham", "Aston Villa"], [8, "Chelsea", "Liverpool"]
];

async function seedIfEmpty() {
    if (await Team.countDocuments() > 0) return;

    // CREATE many documents at once (Week 9: insertMany)
    const teams = await Team.insertMany(TEAMS.map(([name, stadium]) => ({ name, stadium, featured: name === "Arsenal" })));
    const id = {};
    teams.forEach(t => { id[t.name] = t._id; });

    await Fixture.insertMany(FIXTURES.map(([matchday, home, away, homeGoals = null, awayGoals = null]) =>
        ({ matchday, home: id[home], away: id[away], played: homeGoals !== null, homeGoals, awayGoals })));
    console.log("Empty database: inserted the sample league");
}

module.exports = { connect, seedIfEmpty };
