"use strict";

const sb = window.supabase.createClient(CCD_CONFIG.SUPABASE_URL, CCD_CONFIG.SUPABASE_ANON_KEY);

// -----> references to page elements
const views = {
    login: document.getElementById("view-login"),
    register: document.getElementById("view-register"),
    reset: document.getElementById("view-reset")
};
const tabs = document.querySelectorAll("nav [data-view]");
const messageEl = document.getElementById("message");

// -----> functions/helpers
function showMessage(text, isError = true) {
    messageEl.textContent = text;
    messageEl.dataset.type = isError ? "error" : "success";
    messageEl.hidden = !text;
}
function showView(name) {
    Object.entries(views).forEach(([key, el]) => { el.hidden = key !== name; });
    tabs.forEach(tab => tab.setAttribute("aria-pressed", String(tab.dataset.view === name)));
    showMessage("");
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
function isCollegeEmail(email) {
    return email.toLowerCase().endsWith("@" + CCD_CONFIG.ALLOWED_EMAIL_DOMAIN);
}

// -----> tab/link nagivation
tabs.forEach(tab => tab.addEventListener("click", () => showView(tab.dataset.view)));
document.getElementById("show-reset").addEventListener("click", () => showView("reset"));
document.getElementById("back-to-login").addEventListener("click", () => showView("login"));

// -----> login logic
document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    const button = document.getElementById("login-submit");
    const email = form.email.value.trim();
    const password = form.password.value;

    if (!email || !password) return showMessage("Enter your college email and password.");
    if (!isCollegeEmail(email)) return showMessage("Use your college email address (@" + CCD_CONFIG.ALLOWED_EMAIL_DOMAIN + ").");

    setBusy(button, true, "Logging in...");
    const { error } = await sb.auth.signInWithPassword({ email, password });
    setBusy(button, false);

    if (error) {
        return showMessage("Email or password is incorrect, or account is not verified yet.");
    }
    window.location.href = CCD_CONFIG.HOME_PAGE;
});

// -----> register logic
document.getElementById("register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    const button = document.getElementById("register-submit");
    const fullName = form.fullName.value.trim();
    const studentId = form.studentId.value.trim();
    const email = form.email.value.trim();
    const password = form.password.value;
    const confirm = form.confirm.value; 

    if (!fullName) return showMessage("Enter your full name.");
    if (!CCD_CONFIG.STUDENT_ID_PATTERN.test(studentId)) return showMessage("Enter a valid student ID number.");
    if (!isCollegeEmail(email)) return showMessage("Use your college email address (@" + CCD_CONFIG.ALLOWED_EMAIL_DOMAIN + ").");
    if (password.length < 8) return showMessage("Your password must be at least 8 characters.");
    if (password !== confirm) return showMessage("Passwords do not match.");
    if (!form.agree.checked) return showMessage("You must agree to the community guidelines to register.");

    setBusy(button, true, "Creating account...");
    const { error } = await sb.auth.signUp({
        email, password, 
        options: {
            data: { full_name: fullName, student_id: studentId },
            emailRedirectTo: new URL(CCD_CONFIG.HOME_PAGE, window.location.href).href
        }
    });
    setBusy(button, false);

    if (error) {
        if (error.status === 429) {
            return showMessage("Too many attempts. Please wait a few minutes and try again.");
        }
        return showMessage("We couldn't create your account. Check that your student ID and email haven't already been registered.");
    }

    form.reset();
    showView("login");
    showMessage("Check your college email and click the verification link, then log in. If you do not see an email, try checking spam.", false);
});

// -----> password reset logic
document.getElementById("reset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = document.getElementById("reset-submit");
    const email = event.target.email.value.trim();

    if (!isCollegeEmail(email)) return showMessage("enter your college email address.");

    setBusy(button, true, "Sending...");
    await sb.auth.resetPasswordForEmail(email, { redirectTo: new URL(CCD_CONFIG.RESET_PASSWORD_PAGE, window.location.href).href });
    setBusy(button, false);
    showMessage("If that email belongs to a CCD account, a reset link is on its way.", false);
});

// -----> already logged in? skip the form
sb.auth.getSession().then(({ data }) => {
    if (data.session) window.location.href = CCD_CONFIG.HOME_PAGE;
});