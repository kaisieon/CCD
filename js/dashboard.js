"use strict";

const sb = window.supabase.createClient(CCD_CONFIG.SUPABASE_URL, CCD_CONFIG.SUPABASE_ANON_KEY);

const NOTICE_BUCKET = "notice-images";

// How each role is shown on posts. Add new roles here later, e.g. council: "Student Council"
const ROLE_LABELS = { admin: "Admin Office" };

// -----> references to page elements
const pageEl = document.getElementById("website-page");
const welcomeNameEl = document.getElementById("welcome-name");
const accountAvatarEl = document.getElementById("account-avatar");
const accountUsernameEl = document.getElementById("account-username");
const accountNameEl = document.getElementById("account-name");
const newPostLink = document.getElementById("new-post-link");
const feedTabsEl = document.getElementById("feed-tabs");
const noticeFeedEl = document.getElementById("notice-feed");
const datesListEl = document.getElementById("dates-list");
const logoutButton = document.getElementById("logout-btn");

// -----> page state
let currentType = "all";   // which tab is selected
let isAdmin = false;
let noticeRequestId = 0;   // lets us ignore out-of-date results when tabs are clicked quickly

// -----> functions/helpers
function goToAuth() {
    window.location.href = CCD_CONFIG.LOGIN_PAGE || "auth.html";
}

function firstName(fullName) {
    return fullName.trim().split(/\s+/)[0];
}

// "Jane Q Doe" -> "JD", "Jane" -> "J"
function initials(fullName) {
    const parts = fullName.trim().split(/\s+/);
    const first = parts[0].charAt(0);
    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
    return (first + last).toUpperCase();
}

function formatDate(isoString) {
    const date = new Date(isoString);
    const options = { day: "numeric", month: "short" };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = "numeric";
    return date.toLocaleDateString("en-GB", options);
}

// Today as YYYY-MM-DD in the visitor's own time zone
function todayString() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

// "2026-12-15" -> a Date at local midnight (avoids the off-by-one-day time zone bug)
function parseDateOnly(text) {
    const [year, month, day] = text.split("-").map(Number);
    return new Date(year, month - 1, day);
}

function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

const DOTS_ICON = '<svg class="icon icon--fill" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
const SAVE_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';

function iconButton(label, iconMarkup) {
    const button = makeElement("button", "icon-btn");
    button.type = "button";
    button.setAttribute("aria-label", label);
    button.innerHTML = iconMarkup; // fixed icon markup only, never user text
    return button;
}

function showFeedStatus(text) {
    noticeFeedEl.replaceChildren(makeElement("p", "feed-status", text));
}

// -----> tabs (filter the notices by type)
function renderTabs() {
    const tabs = [{ value: "all", label: "All" }, ...POST_TYPES];
    feedTabsEl.replaceChildren(...tabs.map((tab) => {
        const button = makeElement("button", null, tab.label);
        button.type = "button";
        button.dataset.type = tab.value;
        button.setAttribute("aria-pressed", String(tab.value === currentType));
        button.addEventListener("click", () => selectType(tab.value));
        return button;
    }));
}

function selectType(value) {
    if (value === currentType) return;
    currentType = value;
    feedTabsEl.querySelectorAll("button").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.type === currentType));
    });
    loadNotices();
}

function emptyMessage() {
    if (currentType === "all") {
        return isAdmin
            ? "No notices yet. Use New Post to publish the first one."
            : "No notices yet. Check back soon.";
    }
    const text = "There are no " + postTypeLabel(currentType) + " notices yet.";
    return isAdmin ? text + " Use New Post to add one." : text;
}

// -----> notices
// Builds one post. All user-written text goes in with textContent, so it can't inject HTML.
function renderNotice(notice, imageUrl) {
    const label = ROLE_LABELS[notice.author_role] || "CCD";

    const post = makeElement("article", "post");

    // header: avatar, name, type pill, date, buttons
    const header = makeElement("div", "post-header");
    const ring = makeElement("div", "avatar-ring");
    const avatar = makeElement("div", "avatar", "CCD");
    avatar.setAttribute("aria-hidden", "true");
    ring.append(avatar);

    const author = makeElement("p", "post-author", label + " ");
    const pill = makeElement("span", "type-pill", postTypeLabel(notice.post_type));
    pill.dataset.type = notice.post_type;
    author.append(pill, " ");
    const time = makeElement("time", null, formatDate(notice.created_at));
    time.dateTime = notice.created_at;
    const when = makeElement("span", "post-time", "\u00b7 ");
    when.append(time);
    author.append(when);

    header.append(ring, author, iconButton("Save notice", SAVE_ICON), iconButton("More options", DOTS_ICON));
    post.append(header);

    // image
    if (imageUrl) {
        const image = makeElement("img", "post-image");
        image.src = imageUrl;
        image.alt = "Image for this notice";
        image.loading = "lazy";
        post.append(image);
    }

    // caption (optional)
    if (notice.caption) {
        const caption = makeElement("p", "post-caption");
        caption.append(makeElement("strong", null, label), " " + notice.caption);
        post.append(caption);
    }

    return post;
}

async function loadNotices() {
    const requestId = ++noticeRequestId;
    showFeedStatus("Loading notices...");

    let query = sb
        .from("notices")
        .select("id, caption, image_path, post_type, author_role, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
    if (currentType !== "all") query = query.eq("post_type", currentType);

    const { data: notices, error } = await query;
    if (requestId !== noticeRequestId) return; // another tab was clicked meanwhile

    if (error) return showFeedStatus("We couldn't load the notices. Please refresh the page.");
    if (!notices.length) return showFeedStatus(emptyMessage());

    // Images are private, so each one needs a temporary signed link (valid for 1 hour)
    const { data: signed } = await sb.storage
        .from(NOTICE_BUCKET)
        .createSignedUrls(notices.map((notice) => notice.image_path), 3600);
    if (requestId !== noticeRequestId) return;

    const urlByPath = {};
    (signed || []).forEach((item) => {
        if (item.signedUrl) urlByPath[item.path] = item.signedUrl;
    });

    noticeFeedEl.replaceChildren(
        ...notices.map((notice) => renderNotice(notice, urlByPath[notice.image_path]))
    );
}

// -----> upcoming dates (right panel)
function showDatesStatus(text) {
    datesListEl.replaceChildren(makeElement("li", "panel-empty", text));
}

function renderDate(item) {
    const date = parseDateOnly(item.event_date);

    const row = makeElement("li");

    const chip = makeElement("div", "date-chip");
    chip.setAttribute("aria-hidden", "true");
    chip.append(
        makeElement("span", "date-chip-month", date.toLocaleDateString("en-GB", { month: "short" })),
        makeElement("span", "date-chip-day", String(date.getDate()))
    );

    const text = makeElement("div");
    const when = makeElement("time", "row-sub", date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
    when.dateTime = item.event_date;
    text.append(makeElement("p", "row-title", item.title), when);
    if (item.description) text.append(makeElement("p", "row-desc", item.description));

    row.append(chip, text);
    return row;
}

async function loadDates() {
    const { data: dates, error } = await sb
        .from("important_dates")
        .select("id, title, event_date, description")
        .gte("event_date", todayString())
        .order("event_date", { ascending: true })
        .limit(5);

    if (error) return showDatesStatus("We couldn't load the dates.");
    if (!dates.length) return showDatesStatus("No upcoming dates.");
    datesListEl.replaceChildren(...dates.map(renderDate));
}

// -----> start-up
async function loadDashboard() {
    // 1. Only logged-in users may see this page
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return goToAuth();

    // 2. Load the logged-in user's profile
    const { data: profile } = await sb
        .from("profiles")
        .select("full_name, username, role")
        .eq("id", session.user.id)
        .single();

    // Fall back to the name saved at sign-up if the profile couldn't be loaded
    const fullName = (profile && profile.full_name) || session.user.user_metadata.full_name || "";

    // 3. Fill in the page (textContent keeps names safe from injected HTML)
    if (fullName) {
        welcomeNameEl.textContent = firstName(fullName);
        accountNameEl.textContent = fullName;
        accountAvatarEl.textContent = initials(fullName);
    }
    if (profile && profile.username) {
        accountUsernameEl.textContent = "@" + profile.username;
    }

    // 4. Admins get the New Post button (the database blocks everyone else anyway)
    isAdmin = Boolean(profile) && profile.role === "admin";
    newPostLink.hidden = !isAdmin;

    // 5. Show the page, then load the notices and dates
    renderTabs();
    pageEl.hidden = false;
    await Promise.all([loadNotices(), loadDates()]);
}

// -----> log out
logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
        // "local" logs out this browser only, not the student's other devices
        await sb.auth.signOut({ scope: "local" });
    } finally {
        goToAuth();
    }
});

// If the user logs out in another tab, send this one to the auth page too
sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") goToAuth();
});

// Pressing the Back button after logging out can show a saved copy of this page, so check again
window.addEventListener("pageshow", (event) => {
    if (event.persisted) loadDashboard();
});

// -----> start
loadDashboard();