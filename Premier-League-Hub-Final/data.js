// data.js - every MongoDB read and write for teams and fixtures.
// server.js calls these functions and never talks to the database itself.
const mongoose = require("mongoose");
const Team = require("./models/Team");
const Fixture = require("./models/Fixture");

// Turn a database error into a message for the user
function errorMessage(err) {
    if (err.name === "ValidationError") return Object.values(err.errors)[0].message;   // schema rule broken
    if (err.code === 11000) return "There is already a team with that name.";        // unique index
    throw err;   // anything else is a real server problem -> 500 page
}

async function findTeam(id) {
    return mongoose.isValidObjectId(id) ? Team.findById(id) : null;
}

// ---------- Teams ----------

async function getTeams() {
    return Team.find({}).sort({ name: 1 }).lean();   // READ: empty query = all teams
}

// Used by add AND edit: set the values, then save() validates and writes (CREATE or UPDATE)
async function saveTeam(team, input) {
    team.name = input.name;
    team.stadium = (input.stadium || "").trim() || "To be confirmed";
    try {
        await team.save();
        return { team: team };
    } catch (err) {
        return { error: errorMessage(err) };
    }
}

async function addTeam(input) {
    return saveTeam(new Team(), input);
}

async function editTeam(id, input) {
    const team = await findTeam(id);
    if (!team) return { error: "Team not found." };
    return saveTeam(team, input);
}

// Deleting a team AND its fixtures touches two collections, so we use a TRANSACTION (Week 10):
// either both deletes happen, or neither does.
async function removeTeam(id) {
    const team = await findTeam(id);
    if (!team) return { error: "Team not found." };
    if (team.featured) return { error: team.name + " is the featured club and cannot be removed." };

    const session = await mongoose.startSession();
    try {
        session.startTransaction();
        await Fixture.deleteMany({ $or: [{ home: team._id }, { away: team._id }] }, { session });
        await Team.deleteOne({ _id: team._id }, { session });
        await session.commitTransaction();
    } catch (err) {
        await session.abortTransaction();
        throw err;
    } finally {
        await session.endSession();
    }
    return { team: team };
}

// ---------- League table (calculated from results, never stored) ----------

async function computeTable() {
    const teams = await getTeams();
    const played = await Fixture.find({ played: true }).lean();

    const rows = {};
    for (const t of teams) {
        rows[t._id] = { id: String(t._id), name: t.name, featured: t.featured,
                        played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
    }

    // Add one result to a team's row
    function add(row, scored, conceded) {
        if (!row) return;   // team was removed
        row.played++;
        row.gf += scored;
        row.ga += conceded;
        if (scored > conceded) { row.won++; row.points += 3; }
        else if (scored === conceded) { row.drawn++; row.points += 1; }
        else { row.lost++; }
    }
    for (const f of played) {
        add(rows[f.home], f.homeGoals, f.awayGoals);
        add(rows[f.away], f.awayGoals, f.homeGoals);
    }

    const table = Object.values(rows);
    table.forEach(r => { r.gd = r.gf - r.ga; });
    // Points, then goal difference, then goals scored, then name
    table.sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
    table.forEach((r, i) => { r.position = i + 1; });
    return table;
}

// ---------- Fixtures ----------

// filters: { status: "played" | "upcoming", team: <team id> }. We build a QUERY DOCUMENT (Week 9).
async function getFixtures(filters = {}) {
    const query = {};
    if (filters.status === "played") query.played = true;
    if (filters.status === "upcoming") query.played = false;
    if (mongoose.isValidObjectId(filters.team)) query.$or = [{ home: filters.team }, { away: filters.team }];

    const fixtures = await Fixture.find(query).sort({ matchday: 1, _id: 1 }).lean();

    // Swap the team ids for the team documents, so templates can show names
    const teamById = {};
    for (const t of await getTeams()) teamById[t._id] = t;
    for (const f of fixtures) {
        f.home = teamById[f.home] || { name: "Unknown" };
        f.away = teamById[f.away] || { name: "Unknown" };
    }
    return fixtures;
}

async function recordResult(id, input) {
    const fixture = mongoose.isValidObjectId(id) ? await Fixture.findById(id) : null;
    if (!fixture) return { error: "Fixture not found." };
    if (input.homeGoals === "" || input.awayGoals === "") return { error: "Enter both scores." };

    fixture.played = true;
    fixture.homeGoals = input.homeGoals;   // Mongoose turns "2" into 2 and checks 0-20
    fixture.awayGoals = input.awayGoals;
    try {
        await fixture.save();
    } catch (err) {
        return { error: errorMessage(err) };
    }
    const home = await Team.findById(fixture.home);
    const away = await Team.findById(fixture.away);
    return { text: `${home.name} ${fixture.homeGoals}-${fixture.awayGoals} ${away.name}` };
}

// ---------- Arsenal dashboard ----------

async function getDashboard() {
    const team = await Team.findOne({ featured: true }).lean();
    if (!team) return null;
    const table = await computeTable();
    const row = table.find(r => r.id === String(team._id));
    const fixtures = await getFixtures({ team: team._id });

    // Each match from OUR side: who we played, home or away, and the result
    const matches = fixtures.map(f => {
        const home = String(f.home._id) === String(team._id);
        const us = home ? f.homeGoals : f.awayGoals;
        const them = home ? f.awayGoals : f.homeGoals;
        return {
            matchday: f.matchday,
            played: f.played,
            opponent: home ? f.away.name : f.home.name,
            venue: home ? "Home" : "Away",
            score: us + "-" + them,
            result: us > them ? "W" : us === them ? "D" : "L"
        };
    });
    const results = matches.filter(m => m.played);
    const upcoming = matches.filter(m => !m.played);

    return {
        team, row,
        totalTeams: table.length,
        leader: table[0],
        form: results.slice(-5),            // last five, oldest first
        results: results.reverse(),         // newest first
        upcoming: upcoming
    };
}

module.exports = { getTeams, addTeam, editTeam, removeTeam, computeTable, getFixtures, recordResult, getDashboard };
