/* ============================================================
   Knights of St. John International — Christ the King Commandery
   No: 393-Sunyani — Front-end app (vanilla JS, hash router)

   Backend: Supabase (Auth + Postgres)
    - Public "Register" page → INSERTs into `members` table (anon policy)
    - Admin panel requires Supabase Auth (email + password) sign-in
    - Members / Dues Receipts / Transactions are all read & written
      via Supabase from the admin panel
    - Run supabase-schema.sql in your Supabase project's SQL editor
      before using this app, and create one admin user under
      Authentication → Users.
   ============================================================ */

const $ = (sel, ctx=document) => ctx.querySelector(sel);
const $$ = (sel, ctx=document) => [...ctx.querySelectorAll(sel)];

/* ---------------- SUPABASE CLIENT ---------------- */
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ---------------- SAMPLE OFFICER DIRECTORY (static info, not in DB) ---------------- */
const SAMPLE_OFFICERS = [
  { name: "Sir Kn. Christopher Owusu-Tabiri", role: "Commander", tel: "0244 000 393" },
  { name: "Sir Kn. Solomon Agyeman-Duah", role: "Vice Commander", tel: "0209 111 393" },
  { name: "Sir Kn. Ernest Owusu Bennett", role: "Chancellor / Secretary", tel: "0277 222 393" },
  { name: "Sir Kn. Philip Sogle", role: "Financial Secretary", tel: "0246 333 393" },
  { name: "Sir Kn. Ernest Ofori", role: "Treasurer", tel: "0208 444 393" },
  { name: "Rev. Bro. Evans Mensah", role: "Chaplain", tel: "0271 555 393" },
  { name: "Sir Kn. Anastatius B. Lamuoh", role: "Marshal", tel: "0245 666 393" },
  { name: "Sir Kn. Alex Nana Ofei", role: "Inner Guard", tel: "0203 777 393" },
];

const RANKS = ["Gold", "Silver", "Bronze"];
const RANK_ICON = { Gold: "🥇", Silver: "🥈", Bronze: "🥉" };

/* ============================================================
   DATE FILTER HELPERS (Day / Month / Year / All-time)
   Used by Dues Receipts, Transactions, and Members tabs.
   ============================================================ */
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function todayISO(){ return new Date().toISOString().slice(0,10); }
function thisMonthISO(){ return new Date().toISOString().slice(0,7); }
function thisYearISO(){ return String(new Date().getFullYear()); }

function getDateFilterState(key){
  if (!window.__dateFilters) window.__dateFilters = {};
  if (!window.__dateFilters[key]) {
    window.__dateFilters[key] = { mode: "all", day: todayISO(), month: thisMonthISO(), year: thisYearISO() };
  }
  return window.__dateFilters[key];
}

function applyDateFilter(records, dateField, state){
  if (!state || state.mode === "all") return records;
  return records.filter(r => {
    const v = r[dateField];
    if (!v) return false;
    if (state.mode === "day") return v === state.day;
    if (state.mode === "month") return v.slice(0,7) === state.month;
    if (state.mode === "year") return v.slice(0,4) === state.year;
    return true;
  });
}

function dateFilterBarHtml(key, state){
  const modes = [
    { id: "all", label: "All Time", icon: "📅" },
    { id: "day", label: "Day", icon: "☀️" },
    { id: "month", label: "Month", icon: "🗓️" },
    { id: "year", label: "Year", icon: "📆" },
  ];
  const modeButtons = modes.map(m => `<button data-df-mode="${key}:${m.id}" class="${state.mode===m.id?'active':''}">${m.icon} ${m.label}</button>`).join("");

  let inputHtml = "";
  if (state.mode === "day") {
    inputHtml = `<div class="df-input-wrap"><input type="date" data-df-input="${key}:day" value="${state.day}"></div>`;
  } else if (state.mode === "month") {
    inputHtml = `<div class="df-input-wrap"><input type="month" data-df-input="${key}:month" value="${state.month}"></div>`;
  } else if (state.mode === "year") {
    const curYear = new Date().getFullYear();
    const years = [];
    for (let y = curYear + 1; y >= curYear - 8; y--) years.push(y);
    inputHtml = `<div class="df-input-wrap"><select data-df-input="${key}:year">${years.map(y=>`<option value="${y}" ${String(y)===state.year?'selected':''}>${y}</option>`).join("")}</select></div>`;
  }

  return `
    <div class="date-filter-bar" id="dfBar-${key}">
      <span class="df-label">📊 Filter by:</span>
      <div class="df-modes">${modeButtons}</div>
      ${inputHtml}
      <div class="df-summary" id="dfSummary-${key}"></div>
    </div>
  `;
}

function wireDateFilterBar(key, onChange){
  $$(`[data-df-mode^="${key}:"]`).forEach(btn => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.dfMode.split(":")[1];
      getDateFilterState(key).mode = mode;
      onChange();
    });
  });
  $$(`[data-df-input^="${key}:"]`).forEach(input => {
    input.addEventListener("change", () => {
      const field = input.dataset.dfInput.split(":")[1];
      getDateFilterState(key)[field] = input.value;
      onChange();
    });
  });
}

function dateFilterRangeLabel(state){
  if (state.mode === "day") return `on ${state.day}`;
  if (state.mode === "month") {
    const [y,m] = state.month.split("-");
    return `in ${MONTH_NAMES[parseInt(m,10)-1]} ${y}`;
  }
  if (state.mode === "year") return `in ${state.year}`;
  return "for all time";
}

/* ---------------- THEME ---------------- */
function initTheme(){
  const saved = localStorage.getItem("ksji_theme")
    || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", saved);
  updateThemeIcon();
}
function toggleTheme(){
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "light" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("ksji_theme", next);
  updateThemeIcon();
  snack(next === "dark" ? "🌙 Dark theme enabled." : "☀️ Light theme enabled.");
}
function updateThemeIcon(){
  const cur = document.documentElement.getAttribute("data-theme");
  $("#tsIconSun")?.classList.toggle("active", cur === "light");
  $("#tsIconMoon")?.classList.toggle("active", cur === "dark");
  const thumb = $("#tsThumb");
  if (thumb) thumb.textContent = cur === "dark" ? "🌙" : "☀️";
  $("#themeToggle")?.setAttribute("aria-pressed", cur === "dark");
}
$("#themeToggle").addEventListener("click", toggleTheme);

/* ---------------- SNACKBAR ---------------- */
let snackTimer;
function snack(msg, kind){
  const bar = $("#snackbar");
  bar.textContent = msg;
  bar.className = "snackbar show" + (kind ? " " + kind : "");
  clearTimeout(snackTimer);
  snackTimer = setTimeout(()=> bar.classList.remove("show"), 3200);
}

/* ---------------- GLOBAL LOADING OVERLAY ---------------- */
let loadingDepth = 0;
function showLoading(text){
  loadingDepth++;
  $("#loadingText").textContent = text || "Loading…";
  $("#loadingOverlay").classList.add("open");
}
function hideLoading(){
  loadingDepth = Math.max(0, loadingDepth - 1);
  if (loadingDepth === 0) $("#loadingOverlay").classList.remove("open");
}
async function withLoading(text, fn){
  showLoading(text);
  try {
    return await fn();
  } finally {
    hideLoading();
  }
}

/* inline button-spinner helper: disables button + shows spinner + restores label */
function setBtnBusy(btn, busy, busyLabel){
  if (!btn) return;
  if (busy){
    btn.dataset.originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="btn-spinner"></span> ${busyLabel || "Please wait…"}`;
  } else {
    btn.disabled = false;
    if (btn.dataset.originalHtml) btn.innerHTML = btn.dataset.originalHtml;
  }
}

/* ---------------- DIALOG ---------------- */
function openDialog(html){
  $("#dialogBox").innerHTML = html;
  $("#overlay").classList.add("open");
}
function closeDialog(){
  $("#overlay").classList.remove("open");
  $("#dialogBox").innerHTML = "";
}
$("#overlay").addEventListener("click", (e)=>{ if(e.target.id === "overlay") closeDialog(); });

/* ---------------- PASSWORD SHOW/HIDE TOGGLE ---------------- */
function passwordFieldHtml(id, labelText, opts){
  opts = opts || {};
  const val = opts.value ? escapeAttr(opts.value) : "";
  return `
    <div class="field password-field">
      <input type="password" id="${id}" value="${val}" placeholder=" " ${opts.required !== false ? 'required' : ''} ${opts.minlength ? `minlength="${opts.minlength}"` : ''} autocomplete="${opts.autocomplete || 'current-password'}">
      <label for="${id}">${labelText}</label>
      <button type="button" class="pw-toggle" data-toggle-for="${id}" title="Show/Hide password">👁️</button>
    </div>
  `;
}
function wirePasswordToggles(scope){
  $$(".pw-toggle", scope || document).forEach(btn => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.toggleFor);
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.textContent = showing ? "👁️" : "🙈";
    });
  });
}

/* ---------------- ROUTER ---------------- */
function currentRoute(){
  const h = location.hash.replace(/^#/, "") || "/";
  return h;
}
function setActiveNav(route){
  $$(".rail-item").forEach(a=>{
    a.classList.toggle("active", a.dataset.route === route || (route.startsWith("/admin") && a.dataset.route === "/admin"));
  });
}

let currentSession = null;

async function render(){
  const route = currentRoute();
  setActiveNav(route);
  const content = $("#content");

  if (route === "/register") {
    content.innerHTML = viewRegister();
    afterRenderRegister();
  } else if (route.startsWith("/admin")) {
    content.innerHTML = skeletonAdminShell();
    await refreshSessionAndRenderAdmin(route);
  } else {
    content.innerHTML = skeletonDashboard();
    await renderDashboardAsync();
  }
  window.scrollTo({top:0, behavior:"instant"});
}
window.addEventListener("hashchange", render);

/* ============================================================
   SKELETON LOADERS
   ============================================================ */
function skeletonDashboard(){
  return `
    <div class="skeleton skeleton-card" style="margin-bottom:32px;"></div>
    <div class="grid grid-4">
      ${Array(4).fill('<div class="skeleton skeleton-card"></div>').join("")}
    </div>
  `;
}
function skeletonAdminShell(){
  return `
    <div class="skeleton skeleton-line" style="width:220px; height:28px; margin-bottom:20px;"></div>
    <div class="skeleton skeleton-card" style="height:220px;"></div>
  `;
}

/* ============================================================
   DASHBOARD VIEW
   ============================================================ */
async function renderDashboardAsync(){
  let members = [];
  let dbError = null;
  try {
    const { data, error } = await sb.from("members").select("rank");
    if (error) throw error;
    members = data || [];
  } catch (e) {
    dbError = e.message || String(e);
  }

  const counts = { Gold:0, Silver:0, Bronze:0 };
  members.forEach(m => { if(counts[m.rank] !== undefined) counts[m.rank]++; });

  const officerCards = SAMPLE_OFFICERS.map(o => `
    <div class="card hoverable officer-card">
      <div class="officer-avatar">${initials(o.name)}</div>
      <div>
        <div class="officer-name">${escapeHtml(o.name)}</div>
        <div class="officer-role">${escapeHtml(o.role)}</div>
        <div class="officer-tel">📞 <a href="tel:${o.tel.replace(/\s/g,'')}">${escapeHtml(o.tel)}</a></div>
      </div>
    </div>
  `).join("");

  $("#content").innerHTML = `
    <div class="hero">
      <div class="hero-logo"><img src="${LOGO_SRC}" alt="Logo"></div>
      <div class="hero-text">
        <h1>Knights Of St. John International</h1>
        <p class="sub">CHRIST THE KING COMMANDERY NO: 393-SUNYANI</p>
        <p>A Catholic fraternal society dedicated to charity, service, and the defense of the faith. Welcome to our commandery's official portal — explore our leadership, ranks, and register as a member below.</p>
      </div>
    </div>

    ${dbError ? `<div class="note-box" style="background:var(--md-error-container); color:var(--md-error);">⚠️ Could not load live member counts (${escapeHtml(dbError)}). Showing zeros — check your Supabase schema/connection.</div>` : ""}

    <div class="note-box">ℹ️ Officer names &amp; phone numbers shown are sample placeholders — update them in <code>app.js</code> (SAMPLE_OFFICERS) with the commandery's actual current executives.</div>

    <div class="section">
      <div class="eyebrow">Overview</div>
      <h2 class="headline">Commandery at a Glance</h2>
      <div class="grid grid-4">
        <div class="card stat-card"><div class="stat-icon">👥</div><div><div class="stat-num">${members.length}</div><div class="stat-label">Total Members</div></div></div>
        <div class="card stat-card"><div class="stat-icon" style="background:linear-gradient(135deg,var(--gold-a),var(--gold-b)); color:#3a2b00;">🥇</div><div><div class="stat-num">${counts.Gold}</div><div class="stat-label">Gold Rank</div></div></div>
        <div class="card stat-card"><div class="stat-icon" style="background:linear-gradient(135deg,var(--silver-a),var(--silver-b)); color:#22282c;">🥈</div><div><div class="stat-num">${counts.Silver}</div><div class="stat-label">Silver Rank</div></div></div>
        <div class="card stat-card"><div class="stat-icon" style="background:linear-gradient(135deg,var(--bronze-a),var(--bronze-b)); color:#fff;">🥉</div><div><div class="stat-num">${counts.Bronze}</div><div class="stat-label">Bronze Rank</div></div></div>
      </div>
    </div>

    <div class="section">
      <div class="eyebrow">Ranks</div>
      <h2 class="headline">Membership Ranks</h2>
      <div class="grid grid-3">
        <div class="rank-card gold"><span class="medal">🥇</span><h3>Gold</h3><p>Senior distinguished members recognized for long-standing service, leadership, and exceptional dedication to the Order.</p></div>
        <div class="rank-card silver"><span class="medal">🥈</span><h3>Silver</h3><p>Established members in good standing who have progressed beyond initiation, actively contributing to commandery activities.</p></div>
        <div class="rank-card bronze"><span class="medal">🥉</span><h3>Bronze</h3><p>Newly initiated members beginning their journey of faith, fraternity, and charitable service within the Order.</p></div>
      </div>
    </div>

    <div class="section">
      <div class="eyebrow">Leadership</div>
      <h2 class="headline">Officers &amp; Contacts</h2>
      <div class="grid grid-4">${officerCards}</div>
    </div>

    <div class="section">
      <div class="card" style="text-align:center; padding:36px 20px; background:linear-gradient(135deg,var(--md-primary-container),var(--md-surface));">
        <h2 class="headline" style="margin-bottom:8px;">Ready to Join?</h2>
        <p class="body" style="max-width:520px; margin:0 auto 18px;">Register as a member of Christ the King Commandery No: 393-Sunyani today.</p>
        <a href="#/register" class="btn btn-filled">📝 Register Now</a>
      </div>
    </div>

    <footer class="site-footer">© ${new Date().getFullYear()} Knights Of St. John International — Christ the King Commandery No: 393-Sunyani, Ghana.</footer>
  `;
}

function initials(name){
  const parts = name.replace(/^(Sir Kn\.|Rev\. Bro\.|Sis\.)\s*/,'').split(" ").filter(Boolean);
  return (parts[0]?.[0]||"") + (parts[1]?.[0]||"");
}
function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function escapeAttr(str){ return escapeHtml(str).replace(/"/g,'&quot;'); }

/* ============================================================
   REGISTRATION VIEW
   ============================================================ */
function viewRegister(){
  return `
    <div class="section">
      <div class="eyebrow">Membership</div>
      <h1 class="display">Register a Member</h1>
      <p class="body" style="max-width:640px;">Fill in the form below to register a new member of Christ the King Commandery No: 393-Sunyani. All fields marked required must be completed.</p>
    </div>

    <div class="two-col">
      <div class="card" style="padding:28px;">
        <form id="registerForm" novalidate>
          <div class="field">
            <input type="text" id="f_membershipNo" placeholder=" " required>
            <label for="f_membershipNo">Membership No. *</label>
            <div class="hint">e.g. KSJI-393-004</div>
          </div>

          <div class="field-row">
            <div class="field">
              <input type="date" id="f_doi" placeholder=" " required>
              <label for="f_doi">Date of Initiation *</label>
            </div>
            <div class="field">
              <input type="date" id="f_dofup" placeholder=" " required>
              <label for="f_dofup">Date of First Uniform Purchase *</label>
            </div>
          </div>

          <div class="field-row">
            <div class="field">
              <input type="text" id="f_firstName" placeholder=" " required>
              <label for="f_firstName">First Name *</label>
            </div>
            <div class="field">
              <input type="text" id="f_lastName" placeholder=" " required>
              <label for="f_lastName">Last Name *</label>
            </div>
          </div>

          <div class="field">
            <input type="text" id="f_otherName" placeholder=" ">
            <label for="f_otherName">Other Name (optional)</label>
          </div>

          <div class="field">
            <select id="f_rank" required>
              <option value="" disabled selected></option>
              <option value="Gold">Gold</option>
              <option value="Silver">Silver</option>
              <option value="Bronze">Bronze</option>
            </select>
            <label for="f_rank">Rank *</label>
          </div>

          <div style="display:flex; gap:12px; margin-top:10px;">
            <button type="submit" class="btn btn-filled" id="registerSubmitBtn">✅ Register Member</button>
            <button type="reset" class="btn btn-outlined" id="resetFormBtn">Clear</button>
          </div>
        </form>
      </div>

      <div>
        <div class="card-outlined" style="margin-bottom:20px;">
          <h3 class="title" style="margin-bottom:10px;">📋 Registration Guidelines</h3>
          <p class="body">• Membership No. should follow the commandery format (e.g. KSJI-393-XXX).<br>
          • Date of Initiation is when the member was formally inducted.<br>
          • Date of First Uniform Purchase records when regalia was first bought.<br>
          • Rank determines the member's current standing: Gold, Silver, or Bronze.</p>
        </div>
        <div class="card-outlined">
          <h3 class="title" style="margin-bottom:10px;">📈 Recently Registered</h3>
          <div id="recentList"><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div></div>
        </div>
      </div>
    </div>
  `;
}

function afterRenderRegister(){
  $("#registerForm").addEventListener("submit", handleRegisterSubmit);
  renderRecentList();
}

async function handleRegisterSubmit(e){
  e.preventDefault();
  const membershipNo = $("#f_membershipNo").value.trim();
  const doi = $("#f_doi").value;
  const dofup = $("#f_dofup").value;
  const firstName = $("#f_firstName").value.trim();
  const lastName = $("#f_lastName").value.trim();
  const otherName = $("#f_otherName").value.trim();
  const rank = $("#f_rank").value;

  if(!membershipNo || !doi || !dofup || !firstName || !lastName || !rank){
    snack("⚠️ Please fill in all required fields.", "error");
    return;
  }

  const btn = $("#registerSubmitBtn");
  setBtnBusy(btn, true, "Registering…");
  showLoading("Submitting your registration…");
  try {
    const { error } = await sb.from("members").insert({
      membership_no: membershipNo,
      date_of_initiation: doi,
      date_of_first_uniform: dofup,
      first_name: firstName,
      last_name: lastName,
      other_name: otherName || null,
      rank: rank,
    });
    if (error) {
      if (error.code === "23505" || /duplicate/i.test(error.message)) {
        snack("⚠️ That Membership No. already exists.", "error");
      } else {
        snack("❌ Registration failed: " + error.message, "error");
      }
      return;
    }
    snack("🎉 Member registered successfully!", "success");
    e.target.reset();
    renderRecentList();
  } catch (err) {
    snack("❌ Network error — please try again.", "error");
  } finally {
    setBtnBusy(btn, false);
    hideLoading();
  }
}

async function renderRecentList(){
  const el = $("#recentList");
  if(!el) return;
  el.innerHTML = `<div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line"></div>`;
  try {
    const { data, error } = await sb.from("members")
      .select("membership_no, first_name, last_name, rank, created_at")
      .order("created_at", { ascending: false })
      .limit(5);
    if (error) throw error;
    if (!data || data.length === 0){
      el.innerHTML = `<div class="body">No members registered yet.</div>`;
      return;
    }
    el.innerHTML = data.map(m => `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 0; border-bottom:1px solid var(--md-outline-variant);">
        <div>
          <div style="font-weight:700; font-size:13.5px;">${escapeHtml(m.first_name)} ${escapeHtml(m.last_name)}</div>
          <div style="font-size:11.5px; color:var(--md-on-surface-variant);">${escapeHtml(m.membership_no)}</div>
        </div>
        <span class="rank-chip rank-${m.rank.toLowerCase()}"><span class="dot" style="background:currentColor;"></span>${m.rank}</span>
      </div>
    `).join("");
  } catch (e) {
    el.innerHTML = `<div class="body">Could not load recent registrations.</div>`;
  }
}

/* ============================================================
   ADMIN VIEWS
   ============================================================ */
async function refreshSessionAndRenderAdmin(route){
  showLoading("Checking session…");
  try {
    const { data } = await sb.auth.getSession();
    currentSession = data.session;
  } catch (e) {
    currentSession = null;
  } finally {
    hideLoading();
  }

  const content = $("#content");
  if (!currentSession) {
    content.innerHTML = viewAdminLogin();
    afterRenderAdminLogin();
    return;
  }
  const sub = route.split("/")[2] || "overview";
  content.innerHTML = viewAdminShell(sub);
  await afterRenderAdminShell(sub);
}

function viewAdminLogin(){
  return `
    <div class="login-wrap">
      <div class="card">
        <div class="login-logo"><img src="${LOGO_SRC}" alt="Logo"></div>
        <h2 class="headline" style="margin-bottom:4px;">Admin Sign In</h2>
        <p class="body" style="margin-bottom:22px;">Restricted access — Commandery officers only.</p>
        <form id="adminLoginForm">
          <div class="field">
            <input type="email" id="adminEmail" placeholder=" " required autocomplete="username">
            <label for="adminEmail">Email</label>
          </div>
          ${passwordFieldHtml("adminPass", "Password", { autocomplete: "current-password" })}
          <button type="submit" class="btn btn-filled" id="adminLoginBtn" style="width:100%; justify-content:center;">🔐 Sign In</button>
        </form>
        <p class="body" style="margin-top:16px; font-size:11.5px;">Access is managed via Supabase Auth. Contact the webmaster if you need an admin account created.</p>
      </div>
    </div>
  `;
}

function afterRenderAdminLogin(){
  wirePasswordToggles();
  $("#adminLoginForm").addEventListener("submit", handleAdminLogin);
}

async function handleAdminLogin(e){
  e.preventDefault();
  const email = $("#adminEmail").value.trim();
  const password = $("#adminPass").value;
  const btn = $("#adminLoginBtn");
  setBtnBusy(btn, true, "Signing in…");
  showLoading("Signing you in…");
  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      snack("❌ " + error.message, "error");
      return;
    }
    currentSession = data.session;
    snack("✅ Welcome, Admin.", "success");
    location.hash = "#/admin/overview";
    await render();
  } catch (err) {
    snack("❌ Network error — please try again.", "error");
  } finally {
    setBtnBusy(btn, false);
    hideLoading();
  }
}

function viewAdminShell(sub){
  const tabs = [
    { key:"overview", label:"Overview", icon:"📊" },
    { key:"dues", label:"Dues Receipts", icon:"🧾" },
    { key:"transactions", label:"Transactions", icon:"💰" },
    { key:"members", label:"Members by Rank", icon:"👥" },
    { key:"account", label:"My Account", icon:"⚙️" },
  ];
  const tabsHtml = tabs.map(t => `<button data-adm="${t.key}" class="${sub===t.key?'active':''}">${t.icon} ${t.label}</button>`).join("");

  return `
    <div class="section" style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px;">
      <div>
        <div class="eyebrow">Admin Panel</div>
        <h1 class="display" style="margin-bottom:0;">Society Administration</h1>
        <p class="body" style="margin-top:4px;">Signed in as <strong>${escapeHtml(currentSession?.user?.email || "")}</strong></p>
      </div>
      <button class="btn btn-outlined" id="adminLogoutBtn">🚪 Sign Out</button>
    </div>
    <div class="segmented" id="adminTabs">${tabsHtml}</div>
    <div id="adminBody"><div class="skeleton skeleton-card" style="height:180px;"></div></div>
  `;
}

async function afterRenderAdminShell(sub){
  $("#adminLogoutBtn")?.addEventListener("click", async ()=>{
    showLoading("Signing out…");
    try { await sb.auth.signOut(); } catch(e){}
    currentSession = null;
    hideLoading();
    location.hash = "#/admin";
    render();
  });
  $$("#adminTabs button").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      location.hash = "#/admin/" + btn.dataset.adm;
      render();
    });
  });

  const body = $("#adminBody");
  if (sub === "dues") { body.innerHTML = await adminDuesView(); wireDuesEvents(); }
  else if (sub === "transactions") { body.innerHTML = await adminTransactionsView(); wireTransactionsEvents(); }
  else if (sub === "members") { body.innerHTML = await adminMembersView(); wireMembersEvents(); }
  else if (sub === "account") { body.innerHTML = adminAccountView(); wireAccountEvents(); }
  else { body.innerHTML = await adminOverviewView(); }
}

/* ---------- Admin: Overview ---------- */
async function adminOverviewView(){
  try {
    const [membersRes, duesRes, txnsRes] = await Promise.all([
      sb.from("members").select("id", { count: "exact", head: true }),
      sb.from("dues_receipts").select("amount"),
      sb.from("transactions").select("type, amount"),
    ]);
    const memberCount = membersRes.count || 0;
    const dues = duesRes.data || [];
    const txns = txnsRes.data || [];
    const totalDues = dues.reduce((s,d)=>s+Number(d.amount||0),0);
    const income = txns.filter(t=>t.type==="Income").reduce((s,t)=>s+Number(t.amount||0),0);
    const expense = txns.filter(t=>t.type==="Expense").reduce((s,t)=>s+Number(t.amount||0),0);
    const balance = income - expense;

    return `
      <div class="grid grid-4" style="margin-bottom:8px;">
        <div class="card stat-card"><div class="stat-icon">👥</div><div><div class="stat-num">${memberCount}</div><div class="stat-label">Total Members</div></div></div>
        <div class="card stat-card"><div class="stat-icon">🧾</div><div><div class="stat-num">GHS ${totalDues.toFixed(2)}</div><div class="stat-label">Dues Collected</div></div></div>
        <div class="card stat-card"><div class="stat-icon" style="background:var(--md-tertiary-container); color:var(--md-on-tertiary-container);">📉</div><div><div class="stat-num">GHS ${expense.toFixed(2)}</div><div class="stat-label">Total Expenses</div></div></div>
        <div class="card stat-card"><div class="stat-icon" style="background:var(--md-secondary-container); color:var(--md-on-secondary-container);">💼</div><div><div class="stat-num">GHS ${balance.toFixed(2)}</div><div class="stat-label">Net Balance</div></div></div>
      </div>
      <p class="body">Use the tabs above to manage dues receipts, transactions, and view members grouped by rank.</p>
    `;
  } catch (e) {
    return `<div class="note-box" style="background:var(--md-error-container); color:var(--md-error);">⚠️ Failed to load overview: ${escapeHtml(e.message||String(e))}</div>`;
  }
}

/* ---------- Admin: Dues Receipts ---------- */
async function adminDuesView(){
  try {
    const { data, error } = await sb.from("dues_receipts").select("*").order("receipt_date", { ascending: false });
    if (error) throw error;
    const dues = data || [];
    window.__duesCache = dues;

    const state = getDateFilterState("dues");
    const filtered = applyDateFilter(dues, "receipt_date", state);
    const totalAmount = filtered.reduce((s,d)=>s+Number(d.amount||0),0);

    const rows = filtered.map(d => `
      <tr>
        <td>${escapeHtml(d.receipt_no)}</td>
        <td>${escapeHtml(d.member_name)}<br><span style="color:var(--md-on-surface-variant); font-size:11.5px;">${escapeHtml(d.membership_no||'-')}</span></td>
        <td>${escapeHtml(d.purpose)}</td>
        <td>${d.receipt_date}</td>
        <td class="amount-pos">GHS ${Number(d.amount).toFixed(2)}</td>
        <td class="row-actions">
          <button class="btn btn-text btn-sm" data-edit-due="${d.id}">✏️ Edit</button>
          <button class="btn btn-text btn-sm" style="color:var(--md-error);" data-del-due="${d.id}">🗑️</button>
        </td>
      </tr>
    `).join("");

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:10px;">
        <h2 class="headline" style="margin:0;">Dues Receipts</h2>
        <button class="btn btn-filled" id="addDueBtn">➕ Add Receipt</button>
      </div>
      ${dateFilterBarHtml("dues", state)}
      <p class="body" style="margin:-8px 0 16px;">Showing <strong>${filtered.length}</strong> receipt${filtered.length===1?'':'s'} ${dateFilterRangeLabel(state)} — total collected: <strong class="amount-pos">GHS ${totalAmount.toFixed(2)}</strong></p>
      <div class="table-wrap">
        ${filtered.length ? `<table><thead><tr><th>Receipt No.</th><th>Member</th><th>Purpose</th><th>Date</th><th>Amount</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<div class="empty-state"><div class="icon">🧾</div>No dues receipts found ${dateFilterRangeLabel(state)}.</div>`}
      </div>
    `;
  } catch (e) {
    return `<div class="note-box" style="background:var(--md-error-container); color:var(--md-error);">⚠️ Failed to load dues receipts: ${escapeHtml(e.message||String(e))}</div>`;
  }
}

function wireDuesEvents(){
  $("#addDueBtn")?.addEventListener("click", ()=> dueFormDialog(null));
  $$("[data-edit-due]").forEach(b=>{
    b.addEventListener("click", ()=>{
      const rec = (window.__duesCache||[]).find(d => d.id === b.dataset.editDue);
      dueFormDialog(rec);
    });
  });
  $$("[data-del-due]").forEach(b=>{
    b.addEventListener("click", async ()=>{
      if(!confirm("Delete this receipt?")) return;
      await withLoading("Deleting receipt…", async ()=>{
        const { error } = await sb.from("dues_receipts").delete().eq("id", b.dataset.delDue);
        if (error) { snack("❌ " + error.message, "error"); return; }
        snack("🗑️ Receipt deleted.", "success");
      });
      await reloadAdminTab("dues");
    });
  });
  wireDateFilterBar("dues", async () => { await reloadAdminTab("dues"); });
}

function dueFormDialog(existing){
  const isEdit = !!existing;
  const d = existing || { receipt_no:"", member_name:"", membership_no:"", purpose:"", receipt_date:"", amount:"" };
  openDialog(`
    <h2>${isEdit ? "✏️ Edit Receipt" : "➕ Add Dues Receipt"}</h2>
    <form id="dueForm">
      <div class="field"><input type="text" id="d_receiptNo" value="${escapeAttr(d.receipt_no)}" placeholder=" " required><label>Receipt No. *</label></div>
      <div class="field-row">
        <div class="field"><input type="text" id="d_memberName" value="${escapeAttr(d.member_name)}" placeholder=" " required><label>Member Name *</label></div>
        <div class="field"><input type="text" id="d_membershipNo" value="${escapeAttr(d.membership_no||'')}" placeholder=" "><label>Membership No.</label></div>
      </div>
      <div class="field"><input type="text" id="d_purpose" value="${escapeAttr(d.purpose)}" placeholder=" " required><label>Purpose *</label></div>
      <div class="field-row">
        <div class="field"><input type="date" id="d_date" value="${d.receipt_date}" placeholder=" " required><label>Date *</label></div>
        <div class="field"><input type="number" step="0.01" id="d_amount" value="${d.amount}" placeholder=" " required><label>Amount (GHS) *</label></div>
      </div>
      <div class="dialog-actions">
        <button type="button" class="btn btn-text" id="cancelDialogBtn">Cancel</button>
        <button type="submit" class="btn btn-filled" id="dueSaveBtn">${isEdit ? "Save Changes" : "Add Receipt"}</button>
      </div>
    </form>
  `);
  $("#cancelDialogBtn").addEventListener("click", closeDialog);
  $("#dueForm").addEventListener("submit", async (e)=>{
    e.preventDefault();
    const rec = {
      receipt_no: $("#d_receiptNo").value.trim(),
      member_name: $("#d_memberName").value.trim(),
      membership_no: $("#d_membershipNo").value.trim() || null,
      purpose: $("#d_purpose").value.trim(),
      receipt_date: $("#d_date").value,
      amount: parseFloat($("#d_amount").value || 0),
    };
    if(!rec.receipt_no || !rec.member_name || !rec.purpose || !rec.receipt_date || isNaN(rec.amount)){
      snack("⚠️ Please complete all required fields.", "error"); return;
    }
    const btn = $("#dueSaveBtn");
    setBtnBusy(btn, true, "Saving…");
    try {
      let error;
      if (isEdit) {
        ({ error } = await sb.from("dues_receipts").update(rec).eq("id", existing.id));
      } else {
        ({ error } = await sb.from("dues_receipts").insert(rec));
      }
      if (error) { snack("❌ " + error.message, "error"); return; }
      closeDialog();
      snack(isEdit ? "✅ Receipt updated." : "✅ Receipt added.", "success");
      await reloadAdminTab("dues");
    } finally {
      setBtnBusy(btn, false);
    }
  });
}

/* ---------- Admin: Transactions ---------- */
async function adminTransactionsView(){
  try {
    const { data, error } = await sb.from("transactions").select("*").order("txn_date", { ascending: false });
    if (error) throw error;
    const txns = data || [];
    window.__txnsCache = txns;

    const state = getDateFilterState("txns");
    const filtered = applyDateFilter(txns, "txn_date", state);
    const income = filtered.filter(t=>t.type==="Income").reduce((s,t)=>s+Number(t.amount||0),0);
    const expense = filtered.filter(t=>t.type==="Expense").reduce((s,t)=>s+Number(t.amount||0),0);
    const net = income - expense;

    const rows = filtered.map(t => `
      <tr>
        <td>${t.txn_date}</td>
        <td><span class="rank-chip" style="background:${t.type==='Income'?'#d5f3df':'#ffdad6'}; color:${t.type==='Income'?'#0d5c2b':'#8e1b1b'};">${t.type}</span></td>
        <td>${escapeHtml(t.description)}</td>
        <td class="${t.type==='Income'?'amount-pos':'amount-neg'}">${t.type==='Income'?'+':'-'} GHS ${Number(t.amount).toFixed(2)}</td>
        <td class="row-actions">
          <button class="btn btn-text btn-sm" data-edit-txn="${t.id}">✏️ Edit</button>
          <button class="btn btn-text btn-sm" style="color:var(--md-error);" data-del-txn="${t.id}">🗑️</button>
        </td>
      </tr>
    `).join("");

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:10px;">
        <h2 class="headline" style="margin:0;">Transactions</h2>
        <button class="btn btn-filled" id="addTxnBtn">➕ Add Transaction</button>
      </div>
      ${dateFilterBarHtml("txns", state)}
      <div class="grid grid-3" style="margin-bottom:18px;">
        <div class="card stat-card"><div class="stat-icon" style="background:#d5f3df; color:#0d5c2b;">📈</div><div><div class="stat-num" style="color:#0d7d3a;">GHS ${income.toFixed(2)}</div><div class="stat-label">Income ${dateFilterRangeLabel(state)}</div></div></div>
        <div class="card stat-card"><div class="stat-icon" style="background:#ffdad6; color:#8e1b1b;">📉</div><div><div class="stat-num" style="color:var(--md-error);">GHS ${expense.toFixed(2)}</div><div class="stat-label">Expenses ${dateFilterRangeLabel(state)}</div></div></div>
        <div class="card stat-card"><div class="stat-icon">💼</div><div><div class="stat-num">GHS ${net.toFixed(2)}</div><div class="stat-label">Net Balance ${dateFilterRangeLabel(state)}</div></div></div>
      </div>
      <div class="table-wrap">
        ${filtered.length ? `<table><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<div class="empty-state"><div class="icon">💰</div>No transactions found ${dateFilterRangeLabel(state)}.</div>`}
      </div>
    `;
  } catch (e) {
    return `<div class="note-box" style="background:var(--md-error-container); color:var(--md-error);">⚠️ Failed to load transactions: ${escapeHtml(e.message||String(e))}</div>`;
  }
}

function wireTransactionsEvents(){
  $("#addTxnBtn")?.addEventListener("click", ()=> txnFormDialog(null));
  $$("[data-edit-txn]").forEach(b=>{
    b.addEventListener("click", ()=>{
      const rec = (window.__txnsCache||[]).find(t => t.id === b.dataset.editTxn);
      txnFormDialog(rec);
    });
  });
  $$("[data-del-txn]").forEach(b=>{
    b.addEventListener("click", async ()=>{
      if(!confirm("Delete this transaction?")) return;
      await withLoading("Deleting transaction…", async ()=>{
        const { error } = await sb.from("transactions").delete().eq("id", b.dataset.delTxn);
        if (error) { snack("❌ " + error.message, "error"); return; }
        snack("🗑️ Transaction deleted.", "success");
      });
      await reloadAdminTab("transactions");
    });
  });
  wireDateFilterBar("txns", async () => { await reloadAdminTab("transactions"); });
}

function txnFormDialog(existing){
  const isEdit = !!existing;
  const t = existing || { txn_date:"", type:"Income", description:"", amount:"" };
  openDialog(`
    <h2>${isEdit ? "✏️ Edit Transaction" : "➕ Add Transaction"}</h2>
    <form id="txnForm">
      <div class="field-row">
        <div class="field"><input type="date" id="t_date" value="${t.txn_date}" placeholder=" " required><label>Date *</label></div>
        <div class="field">
          <select id="t_type" class="filled" required>
            <option value="Income" ${t.type==='Income'?'selected':''}>Income</option>
            <option value="Expense" ${t.type==='Expense'?'selected':''}>Expense</option>
          </select>
          <label>Type *</label>
        </div>
      </div>
      <div class="field"><input type="text" id="t_description" value="${escapeAttr(t.description)}" placeholder=" " required><label>Description *</label></div>
      <div class="field"><input type="number" step="0.01" id="t_amount" value="${t.amount}" placeholder=" " required><label>Amount (GHS) *</label></div>
      <div class="dialog-actions">
        <button type="button" class="btn btn-text" id="cancelDialogBtn">Cancel</button>
        <button type="submit" class="btn btn-filled" id="txnSaveBtn">${isEdit ? "Save Changes" : "Add Transaction"}</button>
      </div>
    </form>
  `);
  $("#cancelDialogBtn").addEventListener("click", closeDialog);
  $("#txnForm").addEventListener("submit", async (e)=>{
    e.preventDefault();
    const rec = {
      txn_date: $("#t_date").value,
      type: $("#t_type").value,
      description: $("#t_description").value.trim(),
      amount: parseFloat($("#t_amount").value || 0),
    };
    if(!rec.txn_date || !rec.description || isNaN(rec.amount)){
      snack("⚠️ Please complete all required fields.", "error"); return;
    }
    const btn = $("#txnSaveBtn");
    setBtnBusy(btn, true, "Saving…");
    try {
      let error;
      if (isEdit) {
        ({ error } = await sb.from("transactions").update(rec).eq("id", existing.id));
      } else {
        ({ error } = await sb.from("transactions").insert(rec));
      }
      if (error) { snack("❌ " + error.message, "error"); return; }
      closeDialog();
      snack(isEdit ? "✅ Transaction updated." : "✅ Transaction added.", "success");
      await reloadAdminTab("transactions");
    } finally {
      setBtnBusy(btn, false);
    }
  });
}

/* ---------- Admin: Members by Rank ---------- */
async function adminMembersView(){
  try {
    const { data, error } = await sb.from("members").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    const members = data || [];
    window.__membersCache = members;

    const activeFilter = window.__memberRankFilter || "All";
    const rankFiltered = activeFilter === "All" ? members : members.filter(m => m.rank === activeFilter);

    const state = getDateFilterState("members");
    const filtered = applyDateFilter(rankFiltered, "date_of_initiation", state);

    const chips = ["All", ...RANKS].map(r => `<button class="filter-chip ${activeFilter===r?'active':''}" data-rank-filter="${r}">${r==='All'?'👥':RANK_ICON[r]} ${r} ${r!=='All' ? `<span class="pill-total" style="margin-left:6px;">${members.filter(m=>m.rank===r).length}</span>`:''}</button>`).join("");

    const rows = filtered.map(m => `
      <tr>
        <td>${escapeHtml(m.membership_no)}</td>
        <td>${escapeHtml(m.first_name)} ${escapeHtml(m.last_name)} ${m.other_name ? '"'+escapeHtml(m.other_name)+'"' : ''}</td>
        <td>${m.date_of_initiation || '-'}</td>
        <td>${m.date_of_first_uniform || '-'}</td>
        <td><span class="rank-chip rank-${m.rank.toLowerCase()}"><span class="dot" style="background:currentColor;"></span>${m.rank}</span></td>
        <td class="row-actions">
          <button class="btn btn-text btn-sm" style="color:var(--md-error);" data-del-member="${m.id}">🗑️</button>
        </td>
      </tr>
    `).join("");

    return `
      <h2 class="headline">Members by Rank</h2>
      <div class="chip-row">${chips}</div>
      ${dateFilterBarHtml("members", state)}
      <p class="body" style="margin:-8px 0 16px;">Showing <strong>${filtered.length}</strong> member${filtered.length===1?'':'s'} initiated ${dateFilterRangeLabel(state)}${activeFilter!=='All' ? ` (rank: ${activeFilter})` : ''}.</p>
      <div class="table-wrap">
        ${filtered.length ? `<table><thead><tr><th>Membership No.</th><th>Name</th><th>Date of Initiation</th><th>1st Uniform Purchase</th><th>Rank</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<div class="empty-state"><div class="icon">👥</div>No members found for this filter.</div>`}
      </div>
    `;
  } catch (e) {
    return `<div class="note-box" style="background:var(--md-error-container); color:var(--md-error);">⚠️ Failed to load members: ${escapeHtml(e.message||String(e))}</div>`;
  }
}

function wireMembersEvents(){
  $$("[data-rank-filter]").forEach(b=>{
    b.addEventListener("click", async ()=>{
      window.__memberRankFilter = b.dataset.rankFilter;
      await reloadAdminTab("members");
    });
  });
  $$("[data-del-member]").forEach(b=>{
    b.addEventListener("click", async ()=>{
      if(!confirm("Remove this member?")) return;
      await withLoading("Removing member…", async ()=>{
        const { error } = await sb.from("members").delete().eq("id", b.dataset.delMember);
        if (error) { snack("❌ " + error.message, "error"); return; }
        snack("🗑️ Member removed.", "success");
      });
      await reloadAdminTab("members");
    });
  });
  wireDateFilterBar("members", async () => { await reloadAdminTab("members"); });
}

/* ---------- Admin: My Account (change password) ---------- */
function adminAccountView(){
  return `
    <h2 class="headline">My Account</h2>
    <div class="two-col">
      <div class="card-outlined" style="max-width:460px;">
        <h3 class="title" style="margin-bottom:4px;">🔑 Change Password</h3>
        <p class="body" style="margin-bottom:18px;">Update the password used to sign in to this admin panel.</p>
        <form id="changePasswordForm">
          ${passwordFieldHtml("newPass1", "New Password", { autocomplete: "new-password", minlength: 6 })}
          ${passwordFieldHtml("newPass2", "Confirm New Password", { autocomplete: "new-password", minlength: 6 })}
          <button type="submit" class="btn btn-filled" id="changePassBtn">💾 Save New Password</button>
        </form>
      </div>
      <div class="card-outlined">
        <h3 class="title" style="margin-bottom:10px;">👤 Signed In As</h3>
        <p class="body">${escapeHtml(currentSession?.user?.email || "")}</p>
      </div>
    </div>
  `;
}

function wireAccountEvents(){
  wirePasswordToggles();
  $("#changePasswordForm").addEventListener("submit", async (e)=>{
    e.preventDefault();
    const p1 = $("#newPass1").value;
    const p2 = $("#newPass2").value;
    if (p1.length < 6){
      snack("⚠️ Password must be at least 6 characters.", "error");
      return;
    }
    if (p1 !== p2){
      snack("⚠️ Passwords do not match.", "error");
      return;
    }
    const btn = $("#changePassBtn");
    setBtnBusy(btn, true, "Saving…");
    showLoading("Updating your password…");
    try {
      const { error } = await sb.auth.updateUser({ password: p1 });
      if (error) { snack("❌ " + error.message, "error"); return; }
      snack("✅ Password updated successfully.", "success");
      $("#changePasswordForm").reset();
    } catch (err) {
      snack("❌ Network error — please try again.", "error");
    } finally {
      setBtnBusy(btn, false);
      hideLoading();
    }
  });
}

/* ---------- Helper: reload just the active admin tab body ---------- */
async function reloadAdminTab(sub){
  const body = $("#adminBody");
  if (!body) return;
  body.innerHTML = `<div class="skeleton skeleton-card" style="height:180px;"></div>`;
  if (sub === "dues") { body.innerHTML = await adminDuesView(); wireDuesEvents(); }
  else if (sub === "transactions") { body.innerHTML = await adminTransactionsView(); wireTransactionsEvents(); }
  else if (sub === "members") { body.innerHTML = await adminMembersView(); wireMembersEvents(); }
  else if (sub === "account") { body.innerHTML = adminAccountView(); wireAccountEvents(); }
  else { body.innerHTML = await adminOverviewView(); }
}

/* ---------------- AUTH STATE LISTENER ---------------- */
sb.auth.onAuthStateChange((event, session) => {
  currentSession = session;
});

/* ---------------- INIT ---------------- */
initTheme();
render();
