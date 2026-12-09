// models/Fixture.js - one document = one match. home/away hold the _id of a team.
const mongoose = require("mongoose");

const goals = { type: Number, min: [0, "Goals must be 0 to 20."], max: [20, "Goals must be 0 to 20."], default: null };

const fixtureSchema = new mongoose.Schema({
    matchday: { type: Number, required: true, min: 1 },
    home: { type: mongoose.Schema.Types.ObjectId, required: true },
    away: { type: mongoose.Schema.Types.ObjectId, required: true },
    played: { type: Boolean, default: false },
    homeGoals: goals,
    awayGoals: goals
});

module.exports = mongoose.model("Fixture", fixtureSchema);
