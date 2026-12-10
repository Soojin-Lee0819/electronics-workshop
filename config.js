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
  GOOGLE_SCRIPT_URL: "https://script.google.com/macros/s/AKfycbwNLv1C-bYUAG1C0S1cAM3cEcXg8NXZZzxORLYRzC5XqSn8no0XjBZ9Obs_ybHBo75pbg/exec",

  // Or Supabase (optional alternative): see README → "Option B".
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  SERIES_NAME: "Electronics 101",
  TAGLINE: "Learn electronics with zero experience! Come build with us IRL!",
  CITY: "New York City",

  // Shown in the footer. Leave a value empty to hide that link.
  SOCIALS: {
    tiktok: "",      // e.g. "https://www.tiktok.com/@yourhandle"
    instagram: [     // one link or a list, e.g. "https://www.instagram.com/yourhandle"
      "https://www.instagram.com/genzbestie/",
      "https://www.instagram.com/soojintech/",
    ],
    youtube: "",
  },
  CONTACT_EMAIL: "", // optional footer link, e.g. "hello@yourdomain.com"

  // Shown on the co-host / sponsor form. Leave empty ([]) to hide that line.
  PARTNER_EMAILS: ["soojinmedia@gmail.com", "genzbestie@gmail.com"],
};
