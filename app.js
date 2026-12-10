// Electronics 101 — public sign-up page
const cfg = window.SITE_CONFIG || {};
const DEMO = !cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY;

let supabasePromise = null;
function getClient() {
  if (DEMO) return null;
  supabasePromise ??= import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm").then(
    ({ createClient }) =>
      createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
  );
  return supabasePromise;
}

// Where did this visitor come from? Add ?src=tiktok-ep1 to the link in each video.
const params = new URLSearchParams(location.search);
const SOURCE = (params.get("src") || params.get("utm_source") || "").slice(0, 100) || null;

// ── copy from config ─────────────────────────────────────────
if (cfg.CITY) document.querySelectorAll("[data-city]").forEach((el) => (el.textContent = cfg.CITY));
if (cfg.TAGLINE) document.querySelector("[data-tagline]").textContent = cfg.TAGLINE;
const socials = document.getElementById("socials");
const socialLinks = Object.entries(cfg.SOCIALS || {}).filter(([, url]) => /^https:\/\//.test(url || ""));
socialLinks.forEach(([name, url]) => {
  const a = document.createElement("a");
  a.href = url; a.target = "_blank"; a.rel = "noopener";
  a.textContent = name[0].toUpperCase() + name.slice(1);
  socials.append(a);
});
if (cfg.CONTACT_EMAIL) {
  const a = document.createElement("a");
  a.href = `mailto:${cfg.CONTACT_EMAIL}`; a.textContent = "Email us";
  socials.append(a);
}
if (!socials.children.length) socials.remove();

const partnerLine = document.querySelector("[data-partner-email-line]");
if (cfg.PARTNER_EMAIL) {
  const a = partnerLine.querySelector("[data-partner-email]");
  a.href = `mailto:${cfg.PARTNER_EMAIL}`;
  a.textContent = cfg.PARTNER_EMAIL;
} else partnerLine.remove();

// ── simple hash router: #attend, #partner (link straight to these from videos) ──
const views = {
  choose: document.getElementById("view-choose"),
  attend: document.getElementById("view-attend"),
  partner: document.getElementById("view-partner"),
  done: document.getElementById("view-done"),
};
const hero = document.querySelector(".hero");
function show(name) {
  Object.entries(views).forEach(([k, el]) => (el.hidden = k !== name));
  hero.hidden = name !== "choose"; // big title only on the home screen
  document.body.classList.toggle("is-home", name === "choose");
}
function route() {
  const h = location.hash.replace("#", "");
  show(h === "attend" || h === "partner" ? h : "choose");
  if (h === "attend" || h === "partner") window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", route);
route();

// Show venue details only when they have a venue
const partnerForm = document.getElementById("partner-form");
const venueField = document.getElementById("venue-details-field");
partnerForm.addEventListener("change", (e) => {
  if (e.target.name === "has_venue") venueField.hidden = e.target.value !== "yes";
});

// ── helpers ─────────────────────────────────────────────────
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const clean = (v) => {
  const s = (v ?? "").toString().trim();
  return s.length ? s : null;
};

function validate(form) {
  let firstBad = null;
  form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  form.querySelectorAll(".seg.invalid").forEach((el) => el.classList.remove("invalid"));

  form.querySelectorAll("input[required], select[required], textarea[required]").forEach((el) => {
    if (el.type === "radio") {
      const group = form.querySelectorAll(`input[name="${el.name}"]`);
      if (![...group].some((r) => r.checked)) {
        el.closest(".seg").classList.add("invalid");
        firstBad ??= el.closest(".seg");
      }
      return;
    }
    const bad = !el.value.trim() || (el.type === "email" && !EMAIL_RE.test(el.value.trim()));
    if (bad) {
      el.setAttribute("aria-invalid", "true");
      firstBad ??= el;
    }
  });
  return firstBad;
}

function setError(form, msg) {
  const box = form.querySelector(".form-error");
  box.textContent = msg || "";
  box.hidden = !msg;
}

function done(title, body) {
  document.getElementById("done-title").textContent = title;
  document.getElementById("done-body").textContent = body;
  history.replaceState(null, "", location.pathname + location.search);
  show("done");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function submit(form, table, row, onSuccess) {
  setError(form, "");
  const bad = validate(form);
  if (bad) {
    setError(form, "A couple of fields need a look — they're highlighted in red.");
    bad.focus?.({ preventScroll: true });
    bad.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  // bots fill the hidden field; pretend it worked
  if (form.elements.company_url?.value) return onSuccess(false);

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    if (DEMO) {
      console.info(`[demo mode] would insert into ${table}:`, row);
      await new Promise((r) => setTimeout(r, 500));
      return onSuccess(false);
    }
    const supabase = await getClient();
    // insert only — the public key can't read rows back, by design
    const { error } = await supabase.from(table).insert(row);
    if (error) {
      if (error.code === "23505") return onSuccess(true); // already signed up
      console.error(error);
      throw error;
    }
    onSuccess(false);
  } catch {
    setError(form, "Hmm, that didn't go through. Check your connection and try again?");
  } finally {
    btn.disabled = false;
  }
}

// ── attend ──────────────────────────────────────────────────
const attendForm = document.getElementById("attend-form");
attendForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = attendForm.elements;
  const row = {
    name: clean(f.name.value),
    email: clean(f.email.value)?.toLowerCase(),
    source: SOURCE,
  };
  submit(attendForm, "attendees", row, (dupe) => {
    attendForm.reset();
    done(
      dupe ? "You're already signed up 💚" : "You're all set! 🎉",
      dupe
        ? "That email is already signed up. We'll email you once the workshop dates drop."
        : "We'll email you once the workshop dates drop."
    );
  });
});

// ── sponsor / host ─────────────────────────────────────────
partnerForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = partnerForm.elements;
  const hasVenue = f.has_venue.value || null;
  const row = {
    brand: clean(f.brand.value),
    website: clean(f.website.value),
    contact_name: clean(f.contact_name.value),
    contact_role: clean(f.contact_role.value),
    email: clean(f.email.value)?.toLowerCase(),
    phone: clean(f.phone.value),
    preferred_dates: clean(f.preferred_dates.value),
    has_venue: hasVenue,
    venue_details: hasVenue === "yes" ? clean(f.venue_details.value) : null,
    budget: f.budget.value || null,
    target_audience: clean(f.target_audience.value),
    goals: clean(f.goals.value),
    source: SOURCE,
  };
  submit(partnerForm, "partners", row, () => {
    partnerForm.reset();
    venueField.hidden = true;
    done(
      "Thank you — we got it! 🤝",
      "We read every one of these personally and will reach out within a few days to talk next steps."
    );
  });
});

if (DEMO) console.info("Electronics 101: running in demo mode — add Supabase keys in config.js to save sign-ups.");
