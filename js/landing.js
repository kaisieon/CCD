"use strict";

const sb = window.supabase.createClient(CCD_CONFIG.SUPABASE_URL, CCD_CONFIG.SUPABASE_ANON_KEY);

// -----> references to page elements
const loginLink = document.getElementById("login-link");
const heroLoginLink = document.getElementById("hero-login-link");
const logoutButton = document.getElementById("landing-logout-btn");

// Show "Log In" when logged out, "Log Out" when logged in
function render(loggedIn) {
    loginLink.hidden = loggedIn;
    heroLoginLink.hidden = loggedIn;
    logoutButton.hidden = !loggedIn;
}

logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
        await sb.auth.signOut({ scope: "local" });
    } finally {
        logoutButton.disabled = false;
        render(false);
    }
});

// Keep the buttons in sync with the real login state (including other tabs)
sb.auth.onAuthStateChange((event, session) => render(Boolean(session)));
sb.auth.getSession().then(({ data }) => render(Boolean(data.session)));