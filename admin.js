// Electronics 101 — organizer dashboard (only emails in public.organizers can see data)
// supabase-js is bundled in /vendor and loaded by admin.html (window.supabase)
const { createClient } = window.supabase;

const cfg = window.SITE_CONFIG || {};
const $ = (id) => document.getElementById(id);

if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
  $("login").hidden = false;
  $("login-note").hidden = false;
  $("login-note").textContent = "Add your Supabase URL and anon key in config.js first.";
  $("login-form").querySelector("button").disabled = true;
  throw new Error("Supabase not configured");
}

const supabase = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

const BUDGET_LABELS = {
  in_kind: "In-kind only", under_5k: "Under $5k", "5k_15k": "$5k–$15k",
  "15k_50k": "$15k–$50k", "50k_plus": "$50k+", not_sure: "Not sure",
};
const VENUE_LABELS = { yes: "Yes", no: "No", not_sure: "Not sure" };
const fmtDate = (s) => new Date(s).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// Build DOM with textContent only — sign-up data is user input, never inject it as HTML.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  Object.assign(n, props);
  kids.flat().forEach((k) => k != null && n.append(k));
  return n;
}

let attendees = [];
let partners = [];

// ── auth ────────────────────────────────────────────────────
$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("login-email").value.trim().toLowerCase();
  const btn = e.target.querySelector("button");
  const err = e.target.querySelector(".form-error");
  err.hidden = true;
  btn.disabled = true;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false, // only pre-invited organizers can log in
      emailRedirectTo: location.origin + location.pathname,
    },
  });
  btn.disabled = false;
  if (error) {
    err.textContent = "Couldn't send a link to that email. Is it an invited organizer account?";
    err.hidden = false;
  } else {
    $("login-note").textContent = `Check ${email} for your login link. You can close this tab.`;
  }
});

$("signout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  location.reload();
});

async function boot() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { show("login"); return; }
  $("signout").hidden = false;

  // 1) Is this email on the organizer list?
  const { data: listed, error } = await supabase.rpc("am_i_organizer");
  if (error || !listed) { show("denied"); return; }

  // 2) Second factor: data is only readable at "aal2" (enforced in the database too)
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal?.currentLevel !== "aal2") { await startMfa(); return; }

  show("dash");
  await Promise.all([loadAttendees(), loadPartners()]);
}

function show(id) {
  ["login", "mfa", "denied", "dash"].forEach((k) => ($(k).hidden = k !== id));
}

let mfaFactorId = null;
async function startMfa() {
  show("mfa");
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = factors?.totp?.find((f) => f.status === "verified");
  if (verified) {
    mfaFactorId = verified.id;
    $("mfa-enroll").hidden = true;
    $("mfa-verify-note").hidden = false;
  } else {
    // clear half-finished setups, then enroll a new authenticator
    for (const f of factors?.all || []) {
      if (f.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Electronics 101 admin" });
    if (error) { setMfaError("Couldn't start 2-step setup. Is MFA enabled in Supabase → Authentication?"); return; }
    mfaFactorId = data.id;
    $("mfa-qr").src = data.totp.qr_code;
    $("mfa-secret").textContent = data.totp.secret;
    $("mfa-enroll").hidden = false;
    $("mfa-verify-note").hidden = true;
  }
  $("mfa-code").focus();
}
function setMfaError(msg) {
  const box = $("mfa-form").querySelector(".form-error");
  box.textContent = msg || ""; box.hidden = !msg;
}
$("mfa-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  setMfaError("");
  const code = $("mfa-code").value.trim();
  if (!/^\d{6}$/.test(code)) { setMfaError("Enter the 6-digit code."); return; }
  const btn = e.target.querySelector("button");
  btn.disabled = true;
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfaFactorId, code });
  btn.disabled = false;
  if (error) { setMfaError("That code didn't work. Codes refresh every 30 seconds — try the current one."); return; }
  $("mfa-code").value = "";
  boot();
});

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_IN" && !$("login").hidden) boot();
});

// ── tabs ────────────────────────────────────────────────────
document.querySelectorAll(".tabs button").forEach((b) =>
  b.addEventListener("click", () => {
    document.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-selected", x === b));
    $("tab-attendees").hidden = b.dataset.tab !== "attendees";
    $("tab-partners").hidden = b.dataset.tab !== "partners";
  })
);

// ── attendees ───────────────────────────────────────────────
async function loadAttendees() {
  const { data, error } = await supabase.from("attendees").select("*").order("created_at", { ascending: false });
  if (error) return console.error(error);
  attendees = data;
  $("n-att").textContent = data.length;
  const weekAgo = Date.now() - 7 * 864e5;
  $("n-week").textContent = data.filter((r) => new Date(r.created_at) > weekAgo).length;
  renderAttendees();
}

function renderAttendees() {
  const q = $("att-search").value.trim().toLowerCase();
  const rows = attendees.filter((r) =>
    !q || [r.name, r.email, r.source].join(" ").toLowerCase().includes(q)
  );
  $("att-rows").replaceChildren(
    ...rows.map((r) =>
      el("tr", {},
        el("td", { textContent: r.name }),
        el("td", {}, el("a", { href: `mailto:${r.email}`, textContent: r.email })),
        el("td", { textContent: r.source || "" }),
        el("td", { className: "nowrap", textContent: fmtDate(r.created_at) })
      )
    )
  );
  $("att-empty").hidden = attendees.length > 0;
}
$("att-search").addEventListener("input", renderAttendees);

// ── partners ────────────────────────────────────────────────
async function loadPartners() {
  const { data, error } = await supabase.from("partners").select("*").order("created_at", { ascending: false });
  if (error) return console.error(error);
  partners = data;
  $("n-par").textContent = data.length;
  renderPartners();
}

function renderPartners() {
  const filter = $("par-filter").value;
  const tpl = $("par-tpl");
  const cards = partners
    .filter((p) => !filter || p.status === filter)
    .map((p) => {
      const node = tpl.content.firstElementChild.cloneNode(true);
      node.querySelector(".par-brand").textContent = p.brand;
      node.querySelector(".par-meta").textContent =
        [p.contact_name, p.contact_role, p.email, p.phone].filter(Boolean).join(" · ") + ` · ${fmtDate(p.created_at)}`;
      node.querySelector(".par-type").textContent = { cohost: "Co-host", sponsor: "Sponsor", host: "Host", both: "Sponsor + host" }[p.partner_type] || "Co-host";

      const fields = [
        ["Website", p.website],
        ["When", p.preferred_dates],
        ["Has venue", VENUE_LABELS[p.has_venue]],
        ["Venue details", p.venue_details],
        ["Budget", BUDGET_LABELS[p.budget]],
        ["Target audience", p.target_audience],
        ["Why partner", p.goals],
        ["Source", p.source],
      ].filter(([, v]) => v);
      node.querySelector(".par-grid").replaceChildren(
        ...fields.map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v })))
      );

      const status = node.querySelector(".par-status");
      const notes = node.querySelector(".par-notes");
      const save = node.querySelector(".par-save");
      status.value = p.status;
      notes.value = p.internal_notes || "";
      save.addEventListener("click", async () => {
        save.disabled = true;
        save.textContent = "Saving…";
        const { error } = await supabase
          .from("partners")
          .update({ status: status.value, internal_notes: notes.value.trim() || null })
          .eq("id", p.id);
        save.disabled = false;
        save.textContent = error ? "Error — retry" : "Saved ✓";
        if (!error) { p.status = status.value; p.internal_notes = notes.value.trim() || null; }
        setTimeout(() => (save.textContent = "Save"), 1800);
      });
      return node;
    });
  $("par-list").replaceChildren(...cards);
  $("par-empty").hidden = cards.length > 0;
}
$("par-filter").addEventListener("change", renderPartners);

// ── CSV export ──────────────────────────────────────────────
function toCSV(rows, cols) {
  // prefix cells starting with = + - @ so spreadsheets don't run them as formulas
  const cell = (v) => {
    let s = Array.isArray(v) ? v.join("; ") : v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}
function download(name, text) {
  const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name });
  a.click();
  URL.revokeObjectURL(a.href);
}
const stamp = () => new Date().toISOString().slice(0, 10);
$("att-csv").addEventListener("click", () =>
  download(`attendees-${stamp()}.csv`, toCSV(attendees, ["created_at", "name", "email", "source"]))
);
$("par-csv").addEventListener("click", () =>
  download(`partners-${stamp()}.csv`, toCSV(partners, [
    "created_at", "status", "brand", "contact_name", "contact_role", "email", "phone", "website",
    "preferred_dates", "has_venue", "venue_details", "budget", "target_audience", "goals", "source", "internal_notes",
  ]))
);

boot();
