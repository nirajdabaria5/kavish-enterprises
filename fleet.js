import { auth, db, $, esc, say, isAdminUser, onAuthStateChanged, signOut, getProfile, collection, addDoc, getDocs, updateDoc, deleteDoc, doc, query, where, serverTimestamp, writeBatch, deleteField } from "./auth.js";
import { vState, fmtDate, TANKER_DOCS, DRIVER_DOCS } from "./validity.js";

const root = $("#fleet-root");
$("#logout-btn").addEventListener("click", async () => { await signOut(auth); location.replace("login.html"); });

let user = null, tankers = [], drivers = [], tab = "tankers", editing = null; // editing = {kind:"tanker"|"driver", id|null}
const MATERIALS = ["Fuel / Petroleum", "Edible Oil", "Industrial Oil", "Chemical", "Petrochemical"];
const byNew = (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
const clean = s => String(s || "").trim().replace(/\s+/g, " ");

async function loadAll() {
  const [t, d] = await Promise.all([
    getDocs(query(collection(db, "tankers"), where("ownerUid", "==", user.uid))),
    getDocs(query(collection(db, "drivers"), where("ownerUid", "==", user.uid)))
  ]);
  tankers = t.docs.map(x => ({ id: x.id, ...x.data() })).sort(byNew);
  drivers = d.docs.map(x => ({ id: x.id, ...x.data() })).sort(byNew);
}

const chip = (label, date) => { const s = vState(date); const txt = s === "missing" ? "not added" : fmtDate(date); return `<span class="v-chip ${s}" title="${esc(label)}">${esc(label)}: ${esc(txt)}${s === "expired" ? " (expired)" : s === "soon" ? " (expiring)" : ""}</span>`; };
const driverOf = t => drivers.find(d => d.id === t.driver_id);
const dateField = (name, label, val, req) => `<div class="field"><label>${esc(label)}${req ? " *" : ""}</label><input type="date" name="${name}" value="${esc(val || "")}" ${req ? "required" : ""}></div>`;

function tankerForm(t = {}) {
  const mats = t.materials || [];
  return `<form class="form-card fleet-form" id="fleet-form" data-kind="tanker" novalidate style="max-width:none;margin-bottom:22px"><h2 style="margin-top:0;color:var(--navy)">${t.id ? "Edit tanker" : "Add tanker"}</h2>
  <div class="fields">
   <div class="field"><label>Vehicle Number *</label><input name="vehicle_number" value="${esc(t.vehicle_number || "")}" placeholder="MH43BX1234" style="text-transform:uppercase" required></div>
   <div class="field"><label>Capacity *</label><div class="unit-input"><input name="capacity" type="number" min="0.01" step="0.01" value="${esc(t.capacity || "")}" required><select name="capacity_unit" required><option value="">Unit</option>${["MT", "KL"].map(u => `<option ${t.capacity_unit === u ? "selected" : ""}>${u}</option>`).join("")}</select></div></div>
   <div class="field"><label>Tanker Type *</label><select name="tanker_type" required><option value="">Select</option>${["SS", "MS", "Other"].map(u => `<option ${t.tanker_type === u ? "selected" : ""}>${u}</option>`).join("")}</select></div>
   <div class="field"><label>Permit Type *</label><select name="permit_type" required><option value="">Select</option>${["National", "State"].map(u => `<option ${t.permit_type === u ? "selected" : ""}>${u}</option>`).join("")}</select></div>
   <div class="field full"><label>Suitable for (jo material le jata hai)</label><div class="chip-row" style="margin-top:4px">${MATERIALS.map(m => `<label class="check" style="margin:0 12px 0 0"><input type="checkbox" name="materials" value="${esc(m)}" ${mats.includes(m) ? "checked" : ""}> ${esc(m)}</label>`).join("")}</div></div>
   <div class="field full"><label>Assigned Driver</label><select name="driver_id"><option value="">— Driver baad mein select karunga —</option>${drivers.map(d => `<option value="${esc(d.id)}" ${t.driver_id === d.id ? "selected" : ""}>${esc(d.name)} · ${esc(d.mobile)}</option>`).join("")}</select>${drivers.length ? "" : '<div class="hint">Pehle Drivers tab mein driver add karo, phir yahan select kar sakoge.</div>'}</div>
  </div>
  <h3 style="color:var(--navy);margin:22px 0 10px">Document validity</h3>
  <div class="fields">${TANKER_DOCS.map(([k, l, r]) => dateField(k, l + " Validity", t[k], r)).join("")}</div>
  <div class="form-actions"><button class="btn blue" type="submit">${t.id ? "Save changes" : "Save tanker"}</button><button class="btn outline" type="button" data-cancel>Cancel</button></div><div class="status" id="fleet-status" role="status"></div></form>`;
}

function driverForm(d = {}) {
  return `<form class="form-card fleet-form" id="fleet-form" data-kind="driver" novalidate style="max-width:none;margin-bottom:22px"><h2 style="margin-top:0;color:var(--navy)">${d.id ? "Edit driver" : "Add driver"}</h2>
  <div class="fields">
   <div class="field"><label>Driver Name *</label><input name="name" value="${esc(d.name || "")}" required></div>
   <div class="field"><label>Driver Mobile *</label><input name="mobile" type="tel" inputmode="numeric" maxlength="10" value="${esc(d.mobile || "")}" required></div>
   <div class="field"><label>Driving Licence Number *</label><input name="dl_number" value="${esc(d.dl_number || "")}" style="text-transform:uppercase" required></div>
   <div class="field"><label>Experience (years)</label><input name="experience_years" type="number" min="0" max="60" value="${esc(d.experience_years ?? "")}"></div>
   <div class="field"><label>City / Home Town</label><input name="city" value="${esc(d.city || "")}"></div>
  </div>
  <h3 style="color:var(--navy);margin:22px 0 10px">Licence validity</h3>
  <div class="fields">${DRIVER_DOCS.map(([k, l, r]) => dateField(k, l + " Validity", d[k], r)).join("")}</div>
  <div class="form-actions"><button class="btn blue" type="submit">${d.id ? "Save changes" : "Save driver"}</button><button class="btn outline" type="button" data-cancel>Cancel</button></div><div class="status" id="fleet-status" role="status"></div></form>`;
}

function tankerCard(t) {
  const d = driverOf(t);
  return `<article class="admin-record-card fleet-card${t.busy || t.appliedOfferId ? " is-busy" : ""}"><div class="user-top"><div><h3 style="margin:0">${esc(t.vehicle_number)}</h3><div style="color:var(--muted);font-size:14px">${esc(t.capacity)} ${esc(t.capacity_unit)} · ${esc(t.tanker_type)} · ${esc(t.permit_type || "")} permit</div></div>${t.busy ? `<span class="state-chip pending">On Load${t.busyLoadNo ? " · " + esc(t.busyLoadNo) : ""}</span>` : '<span class="state-chip approved">Available</span>'}</div>${t.busy ? '<div class="hint" style="font-size:12.5px;margin-top:6px">Ye tanker load par hai. Receiving milne ke baad Kavish ise free karega, tab naye load par offer bhej paoge.</div>' : ""}
  ${(t.materials || []).length ? `<div class="hint" style="font-size:12.5px;margin-top:6px">Suitable for: ${esc(t.materials.join(", "))}</div>` : ""}
  <div class="admin-record-meta"><span>🧑‍✈️ ${d ? `${esc(d.name)} · <b>${esc(d.mobile)}</b>` : '<b style="color:#9b1c1c">Driver assigned nahi hai</b>'}</span></div>
  <div class="v-row">${TANKER_DOCS.map(([k, l]) => chip(l.split(" /")[0].replace(" Certificate", ""), t[k])).join("")}</div>
  ${!t.busy && t.appliedOfferId ? `<div class="notice" style="margin-top:10px">Applied${t.appliedLoadNo ? " · " + esc(t.appliedLoadNo) : ""}: Kavish ke decision ka wait hai. Is dauran ye tanker dusre load par offer nahi ho sakta.<br><button class="btn small outline" type="button" data-withdraw="${esc(t.id)}" style="margin-top:8px">Withdraw offer</button></div>` : ""}<div class="user-actions"><button class="btn small blue" type="button" data-edit="tanker" data-id="${esc(t.id)}">Edit</button><button class="btn small outline" type="button" data-del="tanker" data-id="${esc(t.id)}">Delete</button></div></article>`;
}
function driverCard(d) {
  const used = tankers.filter(t => t.driver_id === d.id).map(t => t.vehicle_number);
  return `<article class="admin-record-card fleet-card"><div class="user-top"><div><h3 style="margin:0">${esc(d.name)}</h3><div style="color:var(--muted);font-size:14px">📞 ${esc(d.mobile)} · DL ${esc(d.dl_number)}</div></div></div>
  <div class="admin-record-meta"><span>${used.length ? "Assigned to: " + esc(used.join(", ")) : "Kisi tanker se link nahi"}</span>${d.experience_years !== undefined && d.experience_years !== "" ? `<span>Experience: ${esc(d.experience_years)} yrs</span>` : ""}${d.city ? `<span>${esc(d.city)}</span>` : ""}</div>
  <div class="v-row">${DRIVER_DOCS.map(([k, l]) => chip(l.replace(" Certificate", "").replace("Hazardous Goods ", "Hazardous "), d[k])).join("")}</div>
  <div class="user-actions"><button class="btn small blue" type="button" data-edit="driver" data-id="${esc(d.id)}">Edit</button><button class="btn small outline" type="button" data-del="driver" data-id="${esc(d.id)}">Delete</button></div></article>`;
}

function render() {
  const f = editing;
  const form = f ? (f.kind === "tanker" ? tankerForm(f.rec || {}) : driverForm(f.rec || {})) : "";
  const list = tab === "tankers"
    ? (tankers.length ? tankers.map(tankerCard).join("") : '<div class="admin-empty">Abhi koi tanker add nahi hua. "+ Add Tanker" dabao.</div>')
    : (drivers.length ? drivers.map(driverCard).join("") : '<div class="admin-empty">Abhi koi driver add nahi hua. "+ Add Driver" dabao.</div>');
  root.innerHTML = `<div class="account-head"><div><span class="kicker">Tanker Provider</span><h1 style="color:var(--navy);margin:6px 0 4px">My Tankers &amp; Drivers</h1><div style="color:var(--muted)">Ek baar details save karo, phir har load par bas tanker select karke offer bhej do.</div></div></div>
  <div class="tabs"><button class="${tab === "tankers" ? "active" : ""}" data-tab="tankers">Tankers (${tankers.length})</button><button class="${tab === "drivers" ? "active" : ""}" data-tab="drivers">Drivers (${drivers.length})</button></div>
  <div style="margin-bottom:16px"><button class="btn blue small" type="button" data-add="${tab === "tankers" ? "tanker" : "driver"}">+ Add ${tab === "tankers" ? "Tanker" : "Driver"}</button></div>
  ${form}<div class="admin-record-list">${list}</div>`;
  if (f) $("#fleet-form").scrollIntoView({ block: "start", behavior: "smooth" });
}

root.addEventListener("click", async e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; editing = null; render(); return; }
  if (t.dataset.add) { editing = { kind: t.dataset.add, rec: null }; render(); return; }
  if (t.hasAttribute("data-cancel")) { editing = null; render(); return; }
  if (t.dataset.edit) { const arr = t.dataset.edit === "tanker" ? tankers : drivers; editing = { kind: t.dataset.edit, rec: arr.find(x => x.id === t.dataset.id) }; render(); return; }
  if (t.dataset.withdraw) {
    const tk = tankers.find(x => x.id === t.dataset.withdraw);
    if (!tk || !confirm("Is tanker ka offer withdraw karna hai? Tanker free ho jayega aur aap dusre load par apply kar paoge.")) return;
    t.disabled = true;
    try {
      const bt = writeBatch(db);
      bt.update(doc(db, "loadEnquiries", tk.appliedOfferId), { status: "Withdrawn", withdrawnAt: serverTimestamp() });
      bt.update(doc(db, "tankers", tk.id), { appliedOfferId: deleteField(), appliedLoadId: deleteField(), appliedLoadNo: deleteField(), appliedAt: deleteField() });
      await bt.commit(); await loadAll(); render();
    } catch (ex) { t.disabled = false; alert(ex?.code === "permission-denied" ? "Ye offer ab withdraw nahi ho sakta, Kavish team ne is par action le liya hai. Page refresh karo." : "Withdraw nahi ho paya. Dobara try karo."); }
    return;
  }
  if (t.dataset.del) {
    const kind = t.dataset.del, id = t.dataset.id;
    if (kind === "tanker" && tankers.find(x => x.id === id)?.busy) { alert("Ye tanker abhi load par hai, delete nahi ho sakta."); return; }
    if (kind === "tanker" && tankers.find(x => x.id === id)?.appliedOfferId) { alert("Is tanker ka offer pending hai. Pehle offer withdraw karo, phir delete karo."); return; }
    const linked = kind === "driver" ? tankers.filter(x => x.driver_id === id) : [];
    if (!confirm(kind === "tanker" ? "Is tanker ko delete karna hai?" : (linked.length ? `Ye driver ${linked.map(x => x.vehicle_number).join(", ")} se linked hai. Phir bhi delete karna hai?` : "Is driver ko delete karna hai?"))) return;
    t.disabled = true;
    try {
      await deleteDoc(doc(db, kind === "tanker" ? "tankers" : "drivers", id));
      for (const x of linked) await updateDoc(doc(db, "tankers", x.id), { driver_id: "", updatedAt: serverTimestamp() });
      await loadAll(); render();
    } catch (ex) { t.disabled = false; alert("Delete nahi ho paya. Dobara try karo."); }
  }
});

root.addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.target, kind = form.dataset.kind, st = $("#fleet-status"), v = n => clean(form.elements[n]?.value);
  const rec = editing?.rec || null;
  let data;
  if (kind === "tanker") {
    const vn = v("vehicle_number").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z0-9]{8,11}$/.test(vn)) return say(st, "Vehicle number sahi daalo (jaise MH43BX1234).", "error");
    if (tankers.some(x => x.vehicle_number === vn && x.id !== rec?.id)) return say(st, "Ye vehicle number pehle se list mein hai.", "error");
    if (!(Number(v("capacity")) > 0) || !v("capacity_unit") || !v("tanker_type") || !v("permit_type")) return say(st, "Capacity, unit, tanker type aur permit type daalo.", "error");
    for (const [k, l, r] of TANKER_DOCS) if (r && !v(k)) return say(st, `${l} validity daalo.`, "error");
    data = { vehicle_number: vn, capacity: v("capacity"), capacity_unit: v("capacity_unit"), tanker_type: v("tanker_type"), permit_type: v("permit_type"), materials: [...form.querySelectorAll('[name=materials]:checked')].map(x => x.value), driver_id: v("driver_id") };
    TANKER_DOCS.forEach(([k]) => { data[k] = v(k); });
  } else {
    const mob = v("mobile").replace(/\D/g, ""), dl = v("dl_number").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (v("name").length < 2) return say(st, "Driver ka naam daalo.", "error");
    if (!/^[6-9][0-9]{9}$/.test(mob)) return say(st, "Driver ka 10 digit mobile number daalo.", "error");
    if (dl.length < 10 || dl.length > 20) return say(st, "Driving licence number sahi daalo.", "error");
    for (const [k, l, r] of DRIVER_DOCS) if (r && !v(k)) return say(st, `${l} validity daalo.`, "error");
    data = { name: v("name"), mobile: mob, dl_number: dl, experience_years: v("experience_years"), city: v("city") };
    DRIVER_DOCS.forEach(([k]) => { data[k] = v(k); });
  }
  const btn = form.querySelector("[type=submit]"); btn.disabled = true; say(st, "Save ho raha hai…");
  try {
    const col = kind === "tanker" ? "tankers" : "drivers";
    if (rec) await updateDoc(doc(db, col, rec.id), { ...data, updatedAt: serverTimestamp() });
    else await addDoc(collection(db, col), { ...data, ownerUid: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    editing = null; await loadAll(); render();
  } catch (ex) { say(st, ex.code === "permission-denied" ? "Permission nahi mili. Account approved hona chahiye." : "Save nahi ho paya. Dobara try karo.", "error"); btn.disabled = false; }
});

onAuthStateChanged(auth, async u => {
  if (!u) { location.replace("login.html?next=my-tankers.html"); return; }
  if (isAdminUser(u)) { root.innerHTML = '<div class="gate-card"><h3>Admin account</h3><p>Ye page Tanker Providers ke liye hai.</p><a class="btn blue small" href="admin.html">Open Admin Panel</a></div>'; return; }
  try {
    const p = await getProfile(u.uid);
    if (!p) { location.replace("register.html"); return; }
    if (p.status !== "Approved" || !(p.roles || []).includes("provider")) {
      root.innerHTML = `<div class="gate-card"><h3>${p.status !== "Approved" ? "Approval pending" : "Tanker Provider role chahiye"}</h3><p>${p.status !== "Approved" ? "Account approve hone ke baad aap tanker aur driver add kar paoge." : "My Account se Tanker Provider role request bhejo."}</p><a class="btn blue small" href="account.html">My Account</a></div>`; return;
    }
    user = u; await loadAll(); render();
  } catch (ex) {
    console.error("My Tankers load failed:", ex);
    const hint = ex?.code === "permission-denied" ? "Firestore rules mein tankers / drivers ka section abhi publish nahi hua (firestore.rules dobara publish karo)." : "Refresh karke dobara try karo.";
    root.innerHTML = `<p class="status error">Page load nahi ho paya. ${hint}<br><small>Error: ${esc(ex?.code || ex?.message || "unknown")}</small></p>`;
  }
});
