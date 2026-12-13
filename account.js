import { auth, db, $, esc, say, isAdminUser, onAuthStateChanged, signOut, sendEmailVerification, doc, updateDoc, getProfile, ROLE_LABEL } from "./auth.js";

const root = $("#account-root");
$("#logout-btn").addEventListener("click", async () => { await signOut(auth); location.replace("login.html"); });

const STATUS_NOTE = {
  Pending: ["pending", "Approval pending", "Kavish team aapki details verify kar rahi hai aur aapko call / WhatsApp karegi. Approve hone ke baad hi load post ya tanker offer kar paoge."],
  Approved: ["approved", "Approved", "Aapka account active hai."],
  Rejected: ["rejected", "Not approved", "Aapka registration approve nahi ho paya. Details ke liye Kavish Enterprises se sampark karo."],
  Suspended: ["rejected", "Suspended", "Aapka account abhi band hai. Kavish Enterprises se sampark karo."]
};

function actionCards(p) {
  const has = r => (p.roles || []).includes(r);
  const out = [];
  if (has("poster")) out.push(`<article class="card"><h3>Post a Load</h3><p>Apna load post karo, Kavish team verify karke tanker arrange karegi.</p><a class="btn small blue" href="load-available.html">Post a Load</a> <a class="btn small outline" href="my-loads.html">My Loads</a> <a class="btn small outline" href="quote.html?type=tanker">Request a Tanker</a></article>`);
  if (has("provider")) out.push(`<article class="card"><h3>Find a Load</h3><p>Live loads dekho aur apna tanker offer karo.</p><a class="btn small blue" href="loads.html">View Live Loads</a></article>`,`<article class="card"><h3>My Tankers &amp; Drivers</h3><p>Apne tanker, driver aur documents ki validity ek baar save karo, offer bhejte waqt bas select karo.</p><a class="btn small blue" href="my-tankers.html">Manage Tankers &amp; Drivers</a></article>`);
  return out.join("");
}

function render(user, p) {
  const [cls, label, note] = STATUS_NOTE[p.status] || STATUS_NOTE.Pending;
  const roles = (p.roles || []).map(r => `<span class="pill">${esc(ROLE_LABEL[r] || r)}</span>`).join("");
  const missing = ["poster", "provider"].filter(r => !(p.roles || []).includes(r));
  const req = p.requestedRoles || [];
  const verifyBanner = user.emailVerified ? "" : `<div class="notice" id="verify-banner">Aapka email verify nahi hua hai. Verification link aapke email par bheja gaya tha (Spam folder bhi dekho). <button class="link-btn" type="button" id="resend-verify">Link dobara bhejo</button></div>`;
  const roleReq = (p.status === "Approved" && missing.length)
    ? (req.length ? `<p class="hint">${esc(req.map(r => ROLE_LABEL[r]).join(", "))} role ke liye request bhej di gayi hai. Kavish team approve karegi.</p>`
      : missing.map(r => `<button class="btn small outline" type="button" data-req-role="${r}">${esc(ROLE_LABEL[r])} role bhi chahiye</button>`).join(" "))
    : "";
  root.innerHTML = `
  <div class="account-head"><div><span class="kicker">Welcome</span><h1 style="color:var(--navy);margin:6px 0 4px">${esc(p.name)}</h1><div style="color:var(--muted)">${esc(p.company)} · ${esc(p.city)}, ${esc(p.state)}</div></div><span class="state-chip ${cls}">${esc(label)}</span></div>
  ${verifyBanner}
  <div class="notice ${cls === "approved" ? "ok" : ""}">${esc(note)}</div>
  <div class="role-line">${roles}</div>
  ${p.status === "Approved" ? `<div class="grid two" style="margin:22px 0">${actionCards(p)}</div>` : ""}
  ${roleReq ? `<div style="margin-bottom:22px">${roleReq}</div>` : ""}
  <form class="form-card" id="profile-form" style="max-width:none;margin-top:22px"><h2 style="margin-top:0;color:var(--navy)">Business details</h2>
   <div class="fields">
    <div class="field"><label>Contact Person</label><input name="name" value="${esc(p.name)}" required></div>
    <div class="field"><label>Company / Firm</label><input name="company" value="${esc(p.company)}" required></div>
    <div class="field"><label>Mobile</label><input name="mobile" value="${esc(p.mobile)}" inputmode="numeric" maxlength="10" required></div>
    <div class="field"><label>Email (login)</label><input value="${esc(p.email)}" readonly></div>
    <div class="field"><label>City</label><input name="city" value="${esc(p.city)}" required></div>
    <div class="field"><label>State</label><input name="state" value="${esc(p.state)}" required></div>
    <div class="field"><label>GST Number</label><input name="gst" value="${esc(p.gst || "")}" maxlength="15" style="text-transform:uppercase"></div>
    <div class="field"><label>PAN Number</label><input name="pan" value="${esc(p.pan || "")}" maxlength="10" style="text-transform:uppercase"></div>
    <div class="field full"><label>Office Address</label><textarea name="address" rows="2">${esc(p.address || "")}</textarea></div>
   </div>
   <div class="form-actions"><button class="btn blue" type="submit">Save changes</button></div><div id="profile-status" class="status" role="status"></div></form>`;

  $("#resend-verify")?.addEventListener("click", async e => {
    e.target.disabled = true;
    try { await sendEmailVerification(user); e.target.textContent = "Bhej diya. Email check karo."; } catch (ex) { e.target.textContent = "Abhi nahi bhej paye, thodi der baad try karo."; }
  });
  root.querySelectorAll("[data-req-role]").forEach(b => b.addEventListener("click", async () => {
    b.disabled = true;
    try { await updateDoc(doc(db, "users", user.uid), { requestedRoles: [b.dataset.reqRole] }); p.requestedRoles = [b.dataset.reqRole]; render(user, p); }
    catch (ex) { b.disabled = false; alert("Request nahi bhej paye. Dobara try karo."); }
  }));
  $("#profile-form").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, st = $("#profile-status"), v = n => f.elements[n].value.trim().replace(/\s+/g, " ");
    const d = { name: v("name"), company: v("company"), mobile: v("mobile").replace(/\D/g, ""), city: v("city"), state: v("state"), gst: v("gst").toUpperCase(), pan: v("pan").toUpperCase(), address: v("address") };
    if (!/^[6-9][0-9]{9}$/.test(d.mobile)) { say(st, "10 digit ka sahi mobile number daalo.", "error"); return; }
    if (d.gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(d.gst)) { say(st, "GST number sahi format mein daalo ya khaali chhod do.", "error"); return; }
    if (d.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(d.pan)) { say(st, "PAN sahi format mein daalo ya khaali chhod do.", "error"); return; }
    try { await updateDoc(doc(db, "users", user.uid), d); Object.assign(p, d); say(st, "Details save ho gayi.", "success"); }
    catch (ex) { say(st, "Save nahi ho paya. Dobara try karo.", "error"); }
  });
}

onAuthStateChanged(auth, async user => {
  if (!user) { location.replace("login.html?next=account.html"); return; }
  if (isAdminUser(user)) { root.innerHTML = `<div class="form-card" style="max-width:560px"><h2>Admin account</h2><p>Ye admin login hai. Website admin panel yahan hai.</p><a class="btn blue" href="admin.html">Open Admin Panel</a></div>`; return; }
  try {
    const p = await getProfile(user.uid);
    if (!p) { location.replace("register.html"); return; }
    render(user, p);
  } catch (ex) { root.innerHTML = `<p class="status error">Account load nahi ho paya. Page refresh karo.</p>`; }
});
