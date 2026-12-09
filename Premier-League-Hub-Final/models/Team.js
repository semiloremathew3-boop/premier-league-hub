// models/Team.js - what a team document must look like (Mongoose schema, Week 10)
const mongoose = require("mongoose");

const teamSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, "Team name is required."],
        unique: true,   // MongoDB refuses a second team with the same name (error code 11000)
        trim: true,
        minlength: [2, "Team name must be 2 to 30 characters."],
        maxlength: [30, "Team name must be 2 to 30 characters."]
    },
    stadium: { type: String, trim: true, maxlength: [40, "Stadium name can be at most 40 characters."] },
    featured: { type: Boolean, default: false }   // Arsenal: gets the dashboard, cannot be removed
});

module.exports = mongoose.model("Team", teamSchema);
