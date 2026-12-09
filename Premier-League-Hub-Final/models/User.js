// models/User.js - users who can log in. We store a salted HASH of the password, never the password.
const mongoose = require("mongoose");
const crypto = require("crypto");   // built into Node

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, "Username is required."],
        unique: true,
        trim: true,
        lowercase: true,
        minlength: [3, "Username must be 3 to 20 characters."],
        maxlength: [20, "Username must be 3 to 20 characters."],
        match: [/^[a-z0-9_]+$/, "Username can only use letters, numbers and _."]
    },
    salt: { type: String, required: true },          // random text, different for every user
    passwordHash: { type: String, required: true },  // hash of (password + salt)
    lastLogin: { type: Date, default: null }
});

// Same password + same salt always gives the same hash. scrypt is slow on purpose (hard to brute-force).
function hash(password, salt) {
    return crypto.scryptSync(password, salt, 64).toString("hex");
}

// Instance method (Week 10): user.setPassword("...") makes a new salt and stores the hash
userSchema.methods.setPassword = function (password) {
    this.salt = crypto.randomBytes(16).toString("hex");
    this.passwordHash = hash(password, this.salt);
};

// Instance method: hash what was typed with THIS user's salt and compare
userSchema.methods.checkPassword = function (password) {
    return hash(password, this.salt) === this.passwordHash;
};

module.exports = mongoose.model("User", userSchema);
