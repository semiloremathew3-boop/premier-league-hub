// common.js - the only client-side JavaScript, loaded on every page by layout.njk

const liveArea = document.getElementById("live-area");

// Small pop-up message in the corner
function toast(message, isError) {
    const box = document.getElementById("toast");
    box.textContent = message;
    box.className = "toast show" + (isError ? " error" : "");
    setTimeout(() => { box.className = "toast"; }, 3500);
}

// FETCH (Week 7): ask the server for fresh HTML and swap it into the page.
// e.g. data-fragment="table" -> GET /fragment/table. location.search keeps the fixture filters.
// innerHTML is safe here: Nunjucks already escaped everything on the server.
async function refresh() {
    const response = await fetch("/fragment/" + liveArea.dataset.fragment + location.search);
    liveArea.innerHTML = await response.text();
}

// SERVER-SENT EVENTS (Week 5): only on pages that have a live area
if (liveArea) {
    const status = document.getElementById("live-status");
    const events = new EventSource("/sse");

    events.addEventListener("connected", () => {
        status.textContent = "Live";
        status.className = "live on";
    });
    events.onerror = () => {               // connection lost; the browser reconnects by itself
        status.textContent = "Reconnecting";
        status.className = "live";
    };
    events.addEventListener("update", (e) => {
        toast(JSON.parse(e.data));
        // Don't refresh while the user is typing a score, or it would be wiped out
        if (!liveArea.contains(document.activeElement)) refresh();
    });

    // AJAX for the score forms on the fixtures page: send with fetch instead of reloading the page.
    // One listener on the area catches the submit of every form inside it (events bubble up).
    liveArea.addEventListener("submit", async (e) => {
        e.preventDefault();
        const form = e.target;
        const response = await fetch(form.action, { method: "POST", body: new URLSearchParams(new FormData(form)) });
        if (!response.ok) {
            toast((await response.json()).error, true);
        } else {
            document.activeElement.blur();   // let the live update refresh the list
            refresh();
        }
    });
}
