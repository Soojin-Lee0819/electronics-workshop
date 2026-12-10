// ─────────────────────────────────────────────────────────────
//  Site settings — the only file you need to edit.
//
//  Leave the backend settings empty to run in demo mode
//  (forms work, nothing is saved).
// ─────────────────────────────────────────────────────────────
window.SITE_CONFIG = {
  // ── Where sign-ups go. Fill in ONE of these. ──
  // Google Sheet (recommended, free): paste your Apps Script web-app URL.
  // Setup: google-sheets/SETUP.md
  GOOGLE_SCRIPT_URL: "",

  // Or Supabase (optional alternative): see README → "Option B".
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  SERIES_NAME: "Electronics 101",
  TAGLINE: "Learn electronics with zero experience! Come build with us IRL!",
  CITY: "New York City",

  // Shown in the footer. Leave a value empty to hide that link.
  SOCIALS: {
    tiktok: "",      // e.g. "https://www.tiktok.com/@yourhandle"
    instagram: "",   // e.g. "https://www.instagram.com/yourhandle"
    youtube: "",
  },
  CONTACT_EMAIL: "", // optional footer link, e.g. "hello@yourdomain.com"

  // Shown on the co-host / sponsor form. Leave empty to hide that line.
  PARTNER_EMAIL: "soojinmedia@gmail.com",
};
