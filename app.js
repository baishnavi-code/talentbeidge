/* TalentBridge app — talks to the local API in backend/ (see server.mjs). */
(function () {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let token = localStorage.getItem("tb_token") || "";
  let currentUser = null;
  let directory = [];
  let selectedJobId = null;

  const msgBox = $("#app-msg");
  function showMsg(text, isError) {
    msgBox.textContent = text;
    msgBox.hidden = !text;
    msgBox.classList.toggle("is-error", Boolean(isError));
  }

  async function api(method, path, body) {
    const res = await fetch(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.ok === false) throw new Error(json.error || `Request failed (${res.status})`);
    return json.data;
  }

  function skillsToText(skills) {
    return (skills || []).map((s) => `${s.name}: ${s.years || 0}`).join("\n");
  }
  function textToSkills(text) {
    return String(text || "").split(/[\n,]/).map((l) => l.trim()).filter(Boolean)
      .map((line) => {
        const m = line.match(/^(.*?)(?:\s*:\s*|\s+)(\d+(?:\.\d+)?)\s*(?:yrs?|years?)?$/i);
        return m ? { name: m[1].trim(), years: Number(m[2]) } : { name: line, years: 0 };
      });
  }
  function formObject(form) {
    const data = {};
    new FormData(form).forEach((value, key) => { data[key] = value; });
    return data;
  }

  /* ---------- Views ---------- */
  function showAuth() {
    $("#auth-view").hidden = false;
    $("#app-view").hidden = true;
    $("#user-chip").hidden = true;
  }
  function showApp() {
    $("#auth-view").hidden = true;
    $("#app-view").hidden = false;
    $("#user-chip").hidden = false;
    $("#user-chip-name").textContent = `${currentUser.name} · ${currentUser.role}`;
    $("#candidate-dash").hidden = currentUser.role !== "candidate";
    $("#company-dash").hidden = currentUser.role !== "company";
    $("#dash-kicker").textContent = currentUser.role === "candidate" ? "Candidate dashboard" : "Company dashboard";
    $("#dash-title").textContent = `Welcome, ${currentUser.name.split(" ")[0]}`;
  }

  async function enterApp(data) {
    token = data.token;
    currentUser = data.user;
    localStorage.setItem("tb_token", token);
    showMsg("");
    showApp();
    await loadDashboard();
  }

  /* ---------- Auth wiring ---------- */
  $("#tab-login").addEventListener("click", () => setTab("login"));
  $("#tab-register").addEventListener("click", () => setTab("register"));
  function setTab(which) {
    const login = which === "login";
    $("#login-form").hidden = !login;
    $("#register-form").hidden = login;
    $("#tab-login").classList.toggle("is-active", login);
    $("#tab-register").classList.toggle("is-active", !login);
    $("#tab-login").setAttribute("aria-selected", String(login));
    $("#tab-register").setAttribute("aria-selected", String(!login));
  }

  $("#register-role").addEventListener("change", (e) => {
    $("#company-name-field").hidden = e.target.value !== "company";
  });

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await enterApp(await api("POST", "/api/auth/login", formObject(e.target))); }
    catch (err) { showMsg(err.message, true); }
  });

  $("#register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await enterApp(await api("POST", "/api/auth/register", formObject(e.target))); }
    catch (err) { showMsg(err.message, true); }
  });

  async function demoLogin(email) {
    try { await enterApp(await api("POST", "/api/auth/login", { email, password: "demo1234" })); }
    catch (err) { showMsg(err.message, true); }
  }
  $("#demo-candidate-btn").addEventListener("click", () => demoLogin("aarav@demo.talentbridge.local"));
  $("#demo-company-btn").addEventListener("click", () => demoLogin("hiring@demo.talentbridge.local"));

  $("#logout-btn").addEventListener("click", async () => {
    try { await api("POST", "/api/auth/logout", {}); } catch (e) { /* token cleared either way */ }
    token = ""; currentUser = null;
    localStorage.removeItem("tb_token");
    showAuth();
  });

  /* ---------- Dashboard loading ---------- */
  async function loadDashboard() {
    const [stats, dir] = await Promise.all([api("GET", "/api/stats"), api("GET", "/api/directory")]);
    directory = dir;
    $("#dash-stats").textContent =
      `${stats.candidates} candidates · ${stats.companies} companies · ${stats.openJobs} open jobs · ${stats.applications} applications`;
    fillRecipientSelect(currentUser.role === "candidate" ? "company" : "candidate");

    if (currentUser.role === "candidate") await loadCandidate();
    else await loadCompany();
    await loadMessages();
  }

  function fillRecipientSelect(preferredRole) {
    const select = $("#msg-recipient");
    const others = directory.filter((u) => u.id !== currentUser.id)
      .sort((a, b) => (a.role === preferredRole ? -1 : 0) - (b.role === preferredRole ? -1 : 0));
    select.innerHTML = others.map((u) => `<option value="${esc(u.id)}">${esc(u.name)} (${esc(u.role)})</option>`).join("");
  }

  /* ---------- Candidate ---------- */
  async function loadCandidate() {
    const [profile, matches, apps] = await Promise.all([
      api("GET", "/api/candidates/me"),
      api("GET", "/api/matches/jobs"),
      api("GET", "/api/applications"),
    ]);
    const form = $("#profile-form");
    form.name.value = profile.name || "";
    form.headline.value = profile.headline || "";
    form.yearsExp.value = profile.yearsExp || 0;
    form.location.value = profile.location || "";
    form.remote.checked = Boolean(profile.remote);
    form.bio.value = profile.bio || "";
    form.skills.value = skillsToText(profile.skills);

    const appliedByJob = new Map(apps.map((a) => [a.jobId, a]));
    $("#job-matches").innerHTML = matches.length ? matches.map((m) => `
      <article class="match-card">
        <div class="match-card-top">
          <h3>${esc(m.job.title)}</h3>
          <span class="score-pill">${m.score}% match</span>
        </div>
        <p class="match-meta">${esc(m.company ? m.company.name : "")} · ${esc(m.job.location || "")}${m.job.remote ? " · Remote" : ""} · ${esc(m.job.currency || "")}${m.job.salaryMin || ""}${m.job.salaryMax ? `–${m.job.salaryMax}` : ""}</p>
        <div class="score-track" aria-hidden="true"><span class="score-fill" style="--score:${m.score}%"></span></div>
        ${m.evidence.length ? `<ul class="evidence-list">${m.evidence.map((e) => `<li>✓ ${esc(e)}</li>`).join("")}</ul>` : ""}
        ${m.gaps.length ? `<p class="gap-line">Gaps: ${m.gaps.map((g) => `${esc(g.skill)} (have ${g.have} yrs, need ${g.need}+)`).join(" · ")}</p>` : ""}
        <div class="card-actions">
          ${appliedByJob.has(m.job.id)
            ? `<span class="status-text">Applied · ${esc(appliedByJob.get(m.job.id).status)} · ${appliedByJob.get(m.job.id).matchScore}%</span>`
            : `<button class="btn btn-primary btn-sm" data-apply="${esc(m.job.id)}" type="button">Apply</button>`}
        </div>
      </article>`).join("")
      : `<p class="muted">No open jobs yet.</p>`;

    $$("[data-apply]").forEach((btn) => btn.addEventListener("click", async () => {
      try {
        const app = await api("POST", "/api/applications", { jobId: btn.dataset.apply });
        showMsg(`Application sent — match score ${app.matchScore}%.`);
        await loadCandidate();
      } catch (err) { showMsg(err.message, true); }
    }));

    renderApplications(apps);
  }

  function renderApplications(apps) {
    const el = $("#my-apps");
    if (!apps.length) { el.innerHTML = `<p class="muted">No applications yet.</p>`; return; }
    el.innerHTML = `<div class="panel-card">` + apps.map((a) => `
      <div class="list-row">
        <div class="list-row-main">
          <strong>${esc(a.job ? a.job.title : "Job")}</strong>
          <span>${esc(a.job && a.job.companyId ? "" : "")}Match ${a.matchScore}% · ${esc(a.status)} · ${esc(String(a.createdAt).slice(0, 10))}</span>
        </div>
        ${a.status !== "withdrawn" ? `<button class="btn btn-outline btn-sm" data-withdraw="${esc(a.id)}" type="button">Withdraw</button>` : ""}
      </div>`).join("") + `</div>`;
    $$("[data-withdraw]").forEach((btn) => btn.addEventListener("click", async () => {
      try {
        await api("PATCH", `/api/applications/${btn.dataset.withdraw}`, { status: "withdrawn" });
        showMsg("Application withdrawn.");
        await loadCandidate();
      } catch (err) { showMsg(err.message, true); }
    }));
  }

  $("#profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = formObject(e.target);
    try {
      await api("PUT", "/api/candidates/me", {
        name: f.name, headline: f.headline, yearsExp: Number(f.yearsExp) || 0,
        location: f.location, remote: Boolean(e.target.remote.checked),
        bio: f.bio, skills: textToSkills(f.skills),
      });
      showMsg("Profile saved — matches refreshed.");
      await loadCandidate();
    } catch (err) { showMsg(err.message, true); }
  });

  /* ---------- Company ---------- */
  async function loadCompany() {
    const [company, jobs, apps] = await Promise.all([
      api("GET", "/api/company/me"),
      api("GET", "/api/jobs?mine=1"),
      api("GET", "/api/applications"),
    ]);
    const form = $("#company-form");
    form.name.value = company.name || "";
    form.industry.value = company.industry || "";
    form.size.value = company.size || "";
    form.location.value = company.location || "";
    form.website.value = company.website || "";

    const el = $("#my-jobs");
    if (!jobs.length) { el.innerHTML = `<p class="muted">No jobs yet — post your first one above.</p>`; }
    else {
      el.innerHTML = `<div class="panel-card">` + jobs.map((j) => `
        <div class="list-row">
          <div class="list-row-main">
            <strong>${esc(j.title)}</strong>
            <span>${esc(j.status)} · ${esc(j.location || "")}${j.remote ? " · Remote" : ""} · ${j.skills.map((s) => esc(s.name)).join(", ")}</span>
          </div>
          <button class="btn btn-outline btn-sm" data-ranked="${esc(j.id)}" type="button">Ranked candidates</button>
          ${j.status === "open" ? `<button class="btn btn-ghost btn-sm" data-close-job="${esc(j.id)}" type="button">Close job</button>` : ""}
        </div>`).join("") + `</div>`;
    }
    $$("[data-ranked]").forEach((btn) => btn.addEventListener("click", () => showRanked(btn.dataset.ranked)));
    $$("[data-close-job]").forEach((btn) => btn.addEventListener("click", async () => {
      try {
        await api("POST", `/api/jobs/${btn.dataset.closeJob}/close`, {});
        showMsg("Job closed.");
        await loadCompany();
      } catch (err) { showMsg(err.message, true); }
    }));

    renderCompanyApplications(apps);
    if (selectedJobId) await showRanked(selectedJobId);
  }

  async function showRanked(jobId) {
    selectedJobId = jobId;
    const { job, ranked } = await api("GET", `/api/matches/candidates?jobId=${encodeURIComponent(jobId)}`);
    $("#ranked-section").hidden = false;
    $("#ranked-title").textContent = `Ranked candidates — ${job.title}`;
    $("#ranked-candidates").innerHTML = `<div class="panel-card">` + ranked.map((r) => `
      <div class="list-row">
        <span class="avatar" aria-hidden="true">${esc(initials(r.candidate.name))}</span>
        <div class="list-row-main">
          <strong>${esc(r.candidate.name)} <span class="score-pill">${r.score}%</span></strong>
          <span>${esc(r.candidate.headline || "")} · ${r.candidate.yearsExp || 0} yrs · ${esc(r.candidate.location || "")}</span>
          <span style="display:block">${esc((r.candidate.skills || []).map((s) => `${s.name} (${s.years}y)`).join(" · "))}</span>
          ${r.evidence.length ? `<span style="display:block">✓ ${esc(r.evidence.join(" · "))}</span>` : ""}
          ${r.gaps.length ? `<span style="display:block;color:var(--orange)">Gaps: ${esc(r.gaps.map((g) => g.skill).join(", "))}</span>` : ""}
        </div>
        ${r.candidate.userId ? `<button class="btn btn-primary btn-sm" data-message-user="${esc(r.candidate.userId)}" type="button">Message</button>` : `<span class="status-text">No account yet</span>`}
      </div>`).join("") + `</div>`;
    $$("[data-message-user]").forEach((btn) => btn.addEventListener("click", () => {
      $("#msg-recipient").value = btn.dataset.messageUser;
      $("#messages-section").scrollIntoView({ behavior: "smooth" });
      showMsg("Message composer pointed at this candidate.");
    }));
    $("#ranked-section").scrollIntoView({ behavior: "smooth" });
  }

  function initials(name) {
    return String(name || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  }

  function renderCompanyApplications(apps) {
    const el = $("#company-apps");
    const statuses = ["applied", "shortlisted", "rejected", "hired"];
    if (!apps.length) { el.innerHTML = `<p class="muted">No applications yet.</p>`; return; }
    el.innerHTML = `<div class="panel-card">` + apps.map((a) => `
      <div class="list-row">
        <div class="list-row-main">
          <strong>${esc(a.candidate ? a.candidate.name : "Candidate")} — ${esc(a.job ? a.job.title : "")}</strong>
          <span>Match ${a.matchScore}% · applied ${esc(String(a.createdAt).slice(0, 10))}</span>
        </div>
        <select data-app-status="${esc(a.id)}" aria-label="Application status for ${esc(a.candidate ? a.candidate.name : "candidate")}">
          ${statuses.map((s) => `<option value="${s}"${a.status === s ? " selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>`).join("") + `</div>`;
    $$("[data-app-status]").forEach((sel) => sel.addEventListener("change", async () => {
      try {
        await api("PATCH", `/api/applications/${sel.dataset.appStatus}`, { status: sel.value });
        showMsg("Application status updated.");
      } catch (err) { showMsg(err.message, true); }
    }));
  }

  $("#company-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("PUT", "/api/company/me", formObject(e.target));
      showMsg("Company profile saved.");
      await loadCompany();
    } catch (err) { showMsg(err.message, true); }
  });

  $("#job-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = formObject(e.target);
    try {
      await api("POST", "/api/jobs", {
        title: f.title, location: f.location, remote: Boolean(e.target.remote.checked),
        minYears: Number(f.minYears) || 0,
        salaryMin: Number(f.salaryMin) || 0, salaryMax: Number(f.salaryMax) || 0,
        description: f.description, skills: textToSkills(f.skills),
      });
      e.target.reset();
      showMsg("Job published — candidates can now match against it.");
      await loadCompany();
    } catch (err) { showMsg(err.message, true); }
  });

  /* ---------- Messages ---------- */
  async function loadMessages() {
    const messages = await api("GET", "/api/messages");
    const el = $("#message-list");
    if (!messages.length) { el.innerHTML = `<p class="muted">No messages yet.</p>`; return; }
    el.innerHTML = messages.slice().reverse().map((m) => `
      <div class="message-item">
        <p class="message-meta">${esc(m.senderName)} → ${esc(m.recipientName)}${m.jobTitle ? ` · ${esc(m.jobTitle)}` : ""} · ${esc(String(m.createdAt).slice(0, 16).replace("T", " "))}</p>
        <p>${esc(m.body)}</p>
      </div>`).join("");
  }

  $("#message-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = formObject(e.target);
    try {
      await api("POST", "/api/messages", { recipientUserId: f.recipientUserId, body: f.body });
      e.target.body.value = "";
      showMsg("Message sent.");
      await loadMessages();
    } catch (err) { showMsg(err.message, true); }
  });

  /* ---------- Boot ---------- */
  $("#year").textContent = new Date().getFullYear();
  (async function boot() {
    if (!token) return showAuth();
    try {
      currentUser = (await api("GET", "/api/auth/me")).user;
      showApp();
      await loadDashboard();
    } catch (e) {
      token = ""; localStorage.removeItem("tb_token");
      showAuth();
      showMsg("Your session expired — please sign in again.", true);
    }
  })();
})();
