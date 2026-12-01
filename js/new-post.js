"use strict";

const sb = window.supabase.createClient(CCD_CONFIG.SUPABASE_URL, CCD_CONFIG.SUPABASE_ANON_KEY);

const NOTICE_BUCKET = "notice-images";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (the bucket enforces this too)
const FILE_EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// -----> references to page elements
const pageEl = document.getElementById("website-page");
const messageEl = document.getElementById("message");
const tabButtons = document.querySelectorAll("main > nav [data-view]");
const views = {
    post: document.getElementById("view-post"),
    date: document.getElementById("view-date")
};
const postForm = document.getElementById("post-form");
const dateForm = document.getElementById("date-form");
const typeOptionsEl = document.getElementById("type-options");
const imageInput = document.getElementById("post-image");
const previewEl = document.getElementById("image-preview");
const postSubmit = document.getElementById("post-submit");
const dateInput = document.getElementById("date-value");
const dateSubmit = document.getElementById("date-submit");

// -----> functions/helpers
function goTo(page) {
    window.location.href = page;
}

function showMessage(text, isError = true) {
    messageEl.textContent = text;
    messageEl.dataset.type = isError ? "error" : "success";
    messageEl.hidden = !text;
}

function setBusy(button, busy, busyText) {
    if (busy) {
        button.dataset.label = button.textContent;
        button.textContent = busyText;
    } else {
        button.textContent = button.dataset.label || button.textContent;
    }
    button.disabled = busy;
}

function todayString() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
}

// Only admins may see this page (the database enforces this too)
async function checkAdmin() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return goTo(CCD_CONFIG.LOGIN_PAGE);

    const { data: profile } = await sb
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .single();

    if (!profile || profile.role !== "admin") return goTo(CCD_CONFIG.HOME_PAGE);
    pageEl.hidden = false;
}

// -----> Post / Date tabs
function showView(name) {
    Object.entries(views).forEach(([key, el]) => { el.hidden = key !== name; });
    tabButtons.forEach((tab) => tab.setAttribute("aria-pressed", String(tab.dataset.view === name)));
    showMessage("");
}

tabButtons.forEach((tab) => tab.addEventListener("click", () => showView(tab.dataset.view)));

// -----> post type picker (built from the list in post-types.js)
POST_TYPES.forEach((type) => {
    const label = document.createElement("label");
    label.className = "type-option";

    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "postType";
    radio.value = type.value;
    radio.required = true;

    const pill = document.createElement("span");
    pill.className = "type-pill";
    pill.dataset.type = type.value;
    pill.textContent = type.label;

    label.append(radio, pill);
    typeOptionsEl.append(label);
});

// -----> image preview
let previewUrl = null;
imageInput.addEventListener("change", () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;

    const file = imageInput.files[0];
    if (!file) {
        previewEl.hidden = true;
        return;
    }
    previewUrl = URL.createObjectURL(file);
    previewEl.src = previewUrl;
    previewEl.hidden = false;
});

// -----> publish a post
postForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");

    const checkedType = postForm.querySelector('input[name="postType"]:checked');
    const file = imageInput.files[0];
    const caption = postForm.elements.caption.value.trim();

    if (!checkedType) return showMessage("Choose a post type.");
    if (!file) return showMessage("Choose an image for the post.");
    if (!FILE_EXTENSIONS[file.type]) return showMessage("The image must be a JPG, PNG or WebP file.");
    if (file.size > MAX_IMAGE_BYTES) return showMessage("That image is larger than 5 MB. Choose a smaller one.");

    setBusy(postSubmit, true, "Posting...");

    // 1. Upload the image under a random name (never trust the original file name)
    const imagePath = crypto.randomUUID() + "." + FILE_EXTENSIONS[file.type];
    const { error: uploadError } = await sb.storage
        .from(NOTICE_BUCKET)
        .upload(imagePath, file, { contentType: file.type, upsert: false });

    if (uploadError) {
        setBusy(postSubmit, false);
        return showMessage("The image could not be uploaded. Please try again.");
    }

    // 2. Save the notice (the database fills in who posted it)
    const { error: insertError } = await sb
        .from("notices")
        .insert({ caption: caption || null, image_path: imagePath, post_type: checkedType.value });

    if (insertError) {
        // Don't leave an orphaned image behind
        await sb.storage.from(NOTICE_BUCKET).remove([imagePath]);
        setBusy(postSubmit, false);
        return showMessage("The post could not be saved. Please try again.");
    }

    goTo(CCD_CONFIG.HOME_PAGE);
});

// -----> add a date
dateInput.min = todayString();

dateForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage("");

    const title = dateForm.elements.dateTitle.value.trim();
    const eventDate = dateForm.elements.eventDate.value;
    const description = dateForm.elements.description.value.trim();

    if (!title) return showMessage("Enter a title for the date.");
    if (!eventDate) return showMessage("Choose a date.");
    if (eventDate < todayString()) return showMessage("Choose today's date or a future date.");

    setBusy(dateSubmit, true, "Adding...");
    const { error } = await sb
        .from("important_dates")
        .insert({ title, event_date: eventDate, description: description || null });
    setBusy(dateSubmit, false);

    if (error) return showMessage("The date could not be saved. Please try again.");

    dateForm.reset();
    showMessage("Date added. It will show under Upcoming dates on the dashboard.", false);
});

// -----> start
checkAdmin();