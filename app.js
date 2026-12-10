// Electronics 101 — public sign-up page
const cfg = window.SITE_CONFIG || {};
const USE_SHEETS = /^https:\/\/script\.google\.com\//.test(cfg.GOOGLE_SCRIPT_URL || "");
const USE_SUPABASE = !USE_SHEETS && !!cfg.SUPABASE_URL && !!cfg.SUPABASE_ANON_KEY;
const DEMO = !USE_SHEETS && !USE_SUPABASE;

let supabasePromise = null;
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src; s.onload = resolve; s.onerror = reject;
    document.head.append(s);
  });
}
// supabase-js is bundled in /vendor (no third-party CDN at runtime)
function getClient() {
  if (DEMO) return null;
  supabasePromise ??= loadScript("vendor/supabase-2.120.0.js").then(() =>
    window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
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
const ICONS = {
  instagram: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
};
const socialLinks = Object.entries(cfg.SOCIALS || {})
  .flatMap(([name, urls]) => [].concat(urls || []).map((url) => [name, url]))
  .filter(([, url]) => /^https:\/\//.test(url || ""));
socialLinks.forEach(([name, url]) => {
  const a = document.createElement("a");
  a.href = url; a.target = "_blank"; a.rel = "noopener";
  const site = name[0].toUpperCase() + name.slice(1);
  // icon + "@handle" so several accounts on one site are told apart
  const handle = new URL(url).pathname.split("/").filter(Boolean)[0];
  if (ICONS[name]) {
    a.insertAdjacentHTML("beforeend", ICONS[name]);
    a.append(handle ? `@${handle.replace(/^@/, "")}` : site);
    a.setAttribute("aria-label", handle ? `${site} @${handle.replace(/^@/, "")}` : site);
    a.classList.add("social-icon");
  } else {
    a.textContent = handle ? `${site} @${handle.replace(/^@/, "")}` : site;
  }
  socials.append(a);
});
if (cfg.CONTACT_EMAIL) {
  const a = document.createElement("a");
  a.href = `mailto:${cfg.CONTACT_EMAIL}`; a.textContent = "Email us";
  socials.append(a);
}
if (!socials.children.length) socials.remove();

const partnerLine = document.querySelector("[data-partner-email-line]");
const partnerEmails = [].concat(cfg.PARTNER_EMAILS || cfg.PARTNER_EMAIL || []).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
if (partnerEmails.length) {
  const holder = partnerLine.querySelector("[data-partner-emails]");
  const links = partnerEmails.map((e) => {
    const a = document.createElement("a");
    a.href = `mailto:${e}`;
    a.textContent = e;
    return a;
  });
  holder.replaceChildren(...links.flatMap((a, i) =>
    i === 0 ? [a] : [i === links.length - 1 ? " and " : ", ", a]));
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

// Same fields for Google Sheets, minus the "p_" prefixes used by Supabase.
function toSheetPayload(rpcName, args) {
  const out = { form: rpcName === "join_waitlist" ? "waitlist" : "partner" };
  for (const [k, v] of Object.entries(args)) out[k.replace(/^p_/, "")] = v;
  return out;
}

async function submit(form, rpcName, args, onSuccess) {
  setError(form, "");
  const bad = validate(form);
  if (bad) {
    setError(form, "A couple of fields need a look — they're highlighted in red.");
    bad.focus?.({ preventScroll: true });
    bad.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  // bots fill the hidden field; pretend it worked
  if (form.elements.e101_trap?.value) return onSuccess(false);

  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    if (DEMO) {
      console.info(`[demo mode] would call ${rpcName}:`, args);
      await new Promise((r) => setTimeout(r, 500));
      return onSuccess(false);
    }
    let data;
    if (USE_SHEETS) {
      // text/plain keeps this a "simple" request that Google Apps Script accepts
      const res = await fetch(cfg.GOOGLE_SCRIPT_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(toSheetPayload(rpcName, args)),
      });
      const out = await res.json();
      if (out.result === "rate_limited") throw Object.assign(new Error("rate_limited"), { rate: true });
      if (out.result !== "ok" && out.result !== "duplicate") throw new Error(out.message || "save failed");
      data = out.result;
    } else {
      const supabase = await getClient();
      // The public key can only call these two functions — it can't read or touch the tables.
      const res = await supabase.rpc(rpcName, args);
      if (res.error) {
        if (/rate_limited/.test(res.error.message)) throw Object.assign(res.error, { rate: true });
        throw res.error;
      }
      data = res.data;
    }
    onSuccess(data === "duplicate");
  } catch (e) {
    console.error(e);
    setError(form, e.rate
      ? "Lots of sign-ups right now! Please wait a minute and try again."
      : "Hmm, that didn't go through. Check your connection and try again?");
  } finally {
    btn.disabled = false;
  }
}

// ── attend ──────────────────────────────────────────────────
const attendForm = document.getElementById("attend-form");
attendForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = attendForm.elements;
  const args = {
    p_name: clean(f.name.value),
    p_email: clean(f.email.value)?.toLowerCase(),
    p_source: SOURCE,
  };
  submit(attendForm, "join_waitlist", args, (dupe) => {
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
  const args = {
    p_brand: clean(f.brand.value),
    p_website: clean(f.website.value),
    p_contact_name: clean(f.contact_name.value),
    p_contact_role: clean(f.contact_role.value),
    p_email: clean(f.email.value)?.toLowerCase(),
    p_phone: clean(f.phone.value),
    p_preferred_dates: clean(f.preferred_dates.value),
    p_has_venue: hasVenue,
    p_venue_details: hasVenue === "yes" ? clean(f.venue_details.value) : null,
    p_budget: f.budget.value || null,
    p_target_audience: clean(f.target_audience.value),
    p_goals: clean(f.goals.value),
    p_source: SOURCE,
  };
  submit(partnerForm, "submit_partner", args, () => {
    partnerForm.reset();
    venueField.hidden = true;
    done(
      "Thank you — we got it! 🤝",
      "We read every one of these personally and will reach out within a few days to talk next steps."
    );
  });
});

// ───── photo stack: click / tap / Enter to shuffle ─────
const stack = document.querySelector(".photos");
if (stack) {
  const cards = [...stack.querySelectorAll(".photo")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let busy = false;
  const shuffle = () => {
    if (busy) return;
    busy = true;
    const front = cards.find((c) => c.dataset.pos === "0");
    const advance = () => {
      cards.forEach((c) => { c.dataset.pos = String((Number(c.dataset.pos) + cards.length - 1) % cards.length); });
      front.classList.remove("is-leaving");
      busy = false;
    };
    if (reduce) return advance();
    front.classList.add("is-leaving");
    setTimeout(advance, 280);
  };
  stack.addEventListener("click", shuffle);
  stack.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); shuffle(); }
  });
}

if (DEMO) console.info("Electronics 101: running in demo mode — add Supabase keys in config.js to save sign-ups.");
