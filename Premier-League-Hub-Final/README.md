# Premier League Hub

A small Premier League management server with an Arsenal dashboard.
Node.js + Express, MongoDB Atlas (Mongoose), Nunjucks templates, server-side sessions and logins.
Built for ACS-3909 Advanced Internet Programming (final).

## Run it

1. `npm install`
2. Copy `.env.example` to `.env` and fill in `MONGODB_URI` (from Atlas) and `SESSION_SECRET`
3. In Atlas → Network Access, allow your IP (or `0.0.0.0/0` for the exam)
4. `npm start`, then open http://localhost:3000

The first start fills the empty database with 8 clubs and 32 fixtures.
Register an account to manage teams and enter results.

## Where each milestone is

| Milestone | Where |
|---|---|
| Custom 404 and 500 handlers | end of `server.js`, `views/error.njk` (try `/nothing` and `/boom`) |
| Static files | `app.use("/static", express.static(...))` in `server.js`, files in `public/` |
| Route parameters | `/teams/:id/edit`, `/teams/:id/delete`, `/api/fixtures/:id/result`, `/fragment/:name` |
| Query string parameters | `/fixtures?status=played&team=<id>`, `/teams?edit=<id>` |
| HTTP body parsing | `express.urlencoded` in `server.js` |
| HTML forms | login, register, add/edit team, fixture filters |
| File download | `/download/table` (CSV, `res.download`) |
| AJAX / SSE | `public/js/common.js`: fetch sends scores without reloading; server-sent events (`/sse`) announce changes; fetch reloads HTML fragments |
| Nunjucks | `views/`: `layout.njk` (extends/blocks), `partials/nav.njk` (include), `partials/macros.njk` (macros), `for`/`if` everywhere, custom filters `ordinal`, `signed`, `date` (in `server.js`), built-in `groupby` |
| MongoDB read + write | `data.js` (find, findById, save, deleteMany, deleteOne), `db.js` (insertMany), `auth.js` (findOne, updateOne) |
| Transaction | `removeTeam` in `data.js` (team + its fixtures, all or nothing) |
| Schema validation (Mongoose) | `models/Team.js`, `models/Fixture.js`, `models/User.js` |
| Server-side cookie sessions | `express-session` in `server.js` (memory store, signed cookie, httpOnly, sameSite) |
| Session tracking | page views, last pages, results entered, previous login → `/account` |
| Authentication | `auth.js`: register, login (`session.regenerate`), logout, `requireLogin` middleware |
| Hashed + salted passwords | `models/User.js`: random salt per user + `crypto.scrypt` (instance methods) |

## Deploy on Render

Push to GitHub as in week 1. In the Render service → Environment, add `MONGODB_URI` and `SESSION_SECRET`
(the `.env` file is not uploaded to GitHub). Build: `npm install`, start: `npm start`.
