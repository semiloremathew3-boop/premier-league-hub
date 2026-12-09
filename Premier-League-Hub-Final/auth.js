// auth.js - register, log in, log out, account page, and the requireLogin middleware (Weeks 11-12)
const User = require("./models/User");

// MIDDLEWARE: only continue if the session says someone is logged in
function requireLogin(req, res, next) {
    if (req.session.user) return next();
    if (req.path.startsWith("/api/")) return res.status(401).json({ error: "Please log in first." });
    res.redirect("/login");
}

function setupAuth(app) {

    app.get("/register", (req, res) => res.render("register.njk"));

    app.post("/register", async (req, res) => {
        const { username, password, confirm } = req.body;
        const fail = (error) => res.status(400).render("register.njk", { error, username });

        if (!password || password.length < 8) return fail("Password must be at least 8 characters.");
        if (password !== confirm) return fail("The two passwords do not match.");

        const user = new User({ username });
        user.setPassword(password);   // creates the salt and the hash
        try {
            await user.save();        // the schema checks the username rules
        } catch (err) {
            if (err.code === 11000) return fail("That username is taken.");
            if (err.name === "ValidationError") return fail(Object.values(err.errors)[0].message);
            throw err;
        }
        res.redirect("/login?registered=1");
    });

    app.get("/login", (req, res) => {
        res.render("login.njk", { registered: req.query.registered });
    });

    app.post("/login", async (req, res, next) => {
        const username = (req.body.username || "").trim().toLowerCase();
        const user = await User.findOne({ username });

        // Same message whether the user or the password is wrong: we don't reveal which usernames exist
        if (!user || !user.checkPassword(req.body.password || "")) {
            return res.status(401).render("login.njk", { error: "Wrong username or password.", username });
        }

        // New session ID at every login -> protects against SESSION FIXATION (Week 12)
        req.session.regenerate((err) => {
            if (err) return next(err);
            req.session.user = { id: String(user._id), username: user.username };
            req.session.previousLogin = user.lastLogin;
            req.session.loginTime = new Date();
            req.session.pages = [];

            // UPDATE with an update operator (Week 9)
            User.updateOne({ _id: user._id }, { $set: { lastLogin: new Date() } })
                .then(() => res.redirect("/account"))
                .catch(next);
        });
    });

    // Logout is a POST form (see nav.njk), so another website can't log you out with a link
    app.post("/logout", (req, res) => {
        req.session.destroy(() => {        // remove the session from the server
            res.clearCookie("connect.sid"); // and tell the browser to drop the cookie
            res.redirect("/login");
        });
    });

    app.get("/account", requireLogin, (req, res) => {
        res.render("account.njk", { session: req.session });
    });
}

module.exports = { setupAuth, requireLogin };
