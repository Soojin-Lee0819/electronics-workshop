// ─────────────────────────────────────────────────────────────
//  Site settings — the only file you need to edit.
//
//  SUPABASE_URL / SUPABASE_ANON_KEY: Supabase → Project Settings → API.
//  The anon (publishable) key is SAFE to put here: the database only
//  lets it insert sign-ups (see supabase/schema.sql). Never put the
//  service_role / secret key in this repo.
//
//  Leave them empty to run in demo mode (forms work, nothing is saved).
// ─────────────────────────────────────────────────────────────
window.SITE_CONFIG = {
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
