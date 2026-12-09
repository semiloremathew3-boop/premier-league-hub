// server.js - Premier League Hub
require("dotenv").config();   // loads MONGODB_URI and SESSION_SECRET from .env into process.env

const express = require("express");
const path = require("path");
const fs = require("fs");
const nunjucks = require("nunjucks");
const session = require("express-session");
const db = require("./db");
const data = require("./data");
const { setupAuth, requireLogin } = require("./auth");

const app = express();
const PORT = process.env.PORT || 3000;


// ---------- 1. Nunjucks (Week 8) ----------
// autoescape: everything printed with {{ }} is HTML-escaped, so user input can't inject <script> (XSS)
const env = nunjucks.configure(path.join(__dirname, "views"), { autoescape: true, express: app });
// Custom filters: {{ 3 | ordinal }} -> "3rd",  {{ 5 | signed }} -> "+5"
env.addFilter("ordinal", n => {
    if ([11, 12, 13].includes(n % 100)) return n + "th";
    return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
});
env.addFilter("signed", n => (n > 0 ? "+" + n : n));
env.addFilter("date", d => (d ? new Date(d).toLocaleString("en-CA") : "-"));


// ---------- 2. Middleware (order matters) ----------
app.use((req, res, next) => {                       // our own logger
    console.log(req.method, req.url);
    next();
});
app.use(express.urlencoded({ extended: true }));    // body parser for HTML forms
app.use("/static", express.static(path.join(__dirname, "public")));   // CSS, JS, images

// Server-side sessions (Week 11): the browser only gets a signed cookie with the session ID.
// The data (who is logged in, pages viewed) stays on the server, in memory.
app.use(session({
    secret: process.env.SESSION_SECRET,   // signs the cookie so it can't be faked
    resave: false,
    saveUninitialized: false,             // no cookie until we actually store something
    cookie: { httpOnly: true, sameSite: "lax", maxAge: 2 * 60 * 60 * 1000 }   // JS can't read it; 2 hours
}));

// Available in every template: who is logged in, and which page we are on (for the nav bar)
app.use((req, res, next) => {
    res.locals.user = req.session.user;
    res.locals.currentPath = req.path;
    // Session tracking: count the pages a logged-in user visits and keep the last five
    if (req.session.user && req.method === "GET" && !/^\/(static|fragment|sse)/.test(req.path)) {
        req.session.pages = [...(req.session.pages || []), req.path].slice(-5);
        req.session.pageViews = (req.session.pageViews || 0) + 1;
    }
    next();
});

setupAuth(app);   // /register, /login, /logout, /account  (auth.js)


// ---------- 3. Pages ----------
// Each page's data comes from one of these functions, so the full page and its live-update
// fragment (section 4) always get exactly the same data.
const pageData = {
    table: async () => ({
        table: await data.computeTable(),
        latest: (await data.getFixtures({ status: "played" })).slice(-4).reverse(),
        d: await data.getDashboard()
    }),
    dashboard: async () => ({ d: await data.getDashboard() }),
    // QUERY STRING: /fixtures?status=played&team=<id>
    fixtures: async (req) => ({ fixtures: await data.getFixtures(req.query) })
};

app.get("/", async (req, res) => res.render("index.njk", await pageData.table()));
app.get("/arsenal", async (req, res) => res.render("arsenal.njk", await pageData.dashboard()));
app.get("/fixtures", async (req, res) => {
    res.render("fixtures.njk", { ...(await pageData.fixtures(req)), teams: await data.getTeams(), query: req.query });
});


// ---------- 4. Live updates: server-sent events + HTML fragments ----------
// When data changes, broadcast() tells every open page. The page then fetch()es /fragment/<name>
// and swaps the new HTML in (no reload). The fragment uses the same partial the page includes.
const clients = [];

function broadcast(text) {
    for (const res of clients) res.write("event: update\ndata: " + JSON.stringify(text) + "\n\n");
}

app.get("/sse", (req, res) => {
    res.set({ "Content-Type": "text/event-stream", "Connection": "keep-alive", "Cache-Control": "no-cache" });
    res.write("event: connected\ndata: {}\n\n");
    clients.push(res);
    req.on("close", () => clients.splice(clients.indexOf(res), 1));   // page closed: forget it
});

// ROUTE PARAMETER :name. Unknown names -> next() -> 404 handler.
app.get("/fragment/:name", async (req, res, next) => {
    const load = pageData[req.params.name];
    if (!load) return next();
    res.render("partials/" + req.params.name + ".njk", await load(req));
});


// ---------- 5. Changing data (login required) ----------
// AJAX: the fixtures page sends the score with fetch(). ROUTE PARAMETER = which fixture.
app.post("/api/fixtures/:id/result", requireLogin, async (req, res) => {
    const result = await data.recordResult(req.params.id, req.body);
    if (result.error) return res.status(400).json(result);
    req.session.resultsEntered = (req.session.resultsEntered || 0) + 1;
    broadcast("Result: " + result.text);
    res.json(result);
});

// Teams page: plain HTML forms. Success -> redirect back; error -> show the page with the message.
async function showTeams(req, res, error) {
    const teams = await data.getTeams();
    const editing = teams.find(t => String(t._id) === req.query.edit);   // /teams?edit=<id>
    res.status(error ? 400 : 200).render("teams.njk", { teams, editing, error });
}

app.get("/teams", requireLogin, (req, res) => showTeams(req, res));

app.post("/teams", requireLogin, async (req, res) => {
    const result = await data.addTeam(req.body);
    if (result.error) return showTeams(req, res, result.error);
    broadcast("Team added: " + result.team.name);
    res.redirect("/teams");
});

app.post("/teams/:id/edit", requireLogin, async (req, res) => {
    const result = await data.editTeam(req.params.id, req.body);
    if (result.error) return showTeams(req, res, result.error);
    broadcast("Team updated: " + result.team.name);
    res.redirect("/teams");
});

app.post("/teams/:id/delete", requireLogin, async (req, res) => {
    const result = await data.removeTeam(req.params.id);
    if (result.error) return showTeams(req, res, result.error);
    broadcast("Team removed: " + result.team.name);
    res.redirect("/teams");
});


// ---------- 6. Download, course hub, 404/500 ----------
app.get("/download/table", async (req, res) => {
    let csv = "Position,Team,Played,Won,Drawn,Lost,GF,GA,GD,Points\n";
    for (const r of await data.computeTable()) {
        csv += [r.position, `"${r.name}"`, r.played, r.won, r.drawn, r.lost, r.gf, r.ga, r.gd, r.points].join(",") + "\n";
    }
    const file = path.join(__dirname, "table.csv");
    fs.writeFileSync(file, csv);
    res.download(file, "premier-league-table.csv");   // Content-Disposition: attachment -> browser saves it
});

// For the class website (a different domain, so we allow it with a CORS header)
app.get("/api/getName", (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.json({ name: "Premier League Hub" });
});
app.get("/api/getImage", (req, res) => {
    res.set("Access-Control-Allow-Origin", "*");
    res.sendFile(path.join(__dirname, "public", "img", "badge.png"));
});

app.get("/boom", () => {
    throw new Error("Deliberate test error");   // shows the custom 500 page
});

app.use((req, res) => res.status(404).render("error.njk", { code: 404 }));   // no route matched
app.use((err, req, res, next) => {                                          // 4 parameters = error handler
    console.error(err);
    res.status(500).render("error.njk", { code: 500 });
});


// ---------- 7. Start: database first, then listen ----------
db.connect()
    .then(db.seedIfEmpty)
    .then(() => app.listen(PORT, "0.0.0.0", () => console.log("Listening on port " + PORT)))
    .catch(err => console.error("Could not start (check .env and the Atlas IP whitelist):", err.message));
