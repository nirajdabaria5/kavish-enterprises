import { auth, db, $, esc, isAdminUser, onAuthStateChanged, signOut, getProfile, collection, getDocs, query, where } from "./auth.js";

const root = $("#loads-root");
$("#logout-btn").addEventListener("click", async () => { await signOut(auth); location.replace("login.html"); });

const STEPS = ["Under Review", "Verified", "Live", "Tanker Assigned", "Completed"];
const NOTE = {
  "Under Review": "Kavish team aapka load check kar rahi hai. Zarurat padne par aapko call karegi.",
  "Verified": "Load verify ho gaya hai. Jaldi hi website par Live hoga.",
  "Live": "Aapka load Live hai. Tanker providers se offer aa rahe hain.",
  "Tanker Assigned": "Aapke load ke liye tanker assign ho gaya hai. Tanker aur driver ki details Kavish team aapse share karegi.",
  "Completed": "Ye load complete ho chuka hai.",
  "Rejected": "Ye load approve nahi ho paya.",
  "Closed": "Ye load Kavish team ne band kar diya hai."
};
const dmy = d => (d ? String(d).split("-").reverse().join("-") : "—");
const when = t => t?.toDate ? t.toDate().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

function card(l) {
  const st = l.status || "Under Review";
  const idx = STEPS.indexOf(st);
  const tone = st === "Rejected" ? "rejected" : st === "Closed" ? "" : st === "Completed" || st === "Tanker Assigned" ? "approved" : "pending";
  const stepper = idx >= 0 ? `<ol class="lp-steps">${STEPS.map((s, i) => `<li class="${i < idx ? "done" : i === idx ? "current" : ""}"><span></span>${esc(s)}</li>`).join("")}</ol>` : "";
  const rate = l.partyRate ? `<span>Aapka rate: <b>₹${esc(l.partyRate)} ${esc(l.partyRateUnit || "")}</b></span>` : "";
  return `<article class="admin-record-card lp-card">
   <div class="user-top"><div><h3 style="margin:0">${esc(l.material || "Load")}${l.load_no ? ` <small style="color:var(--muted);font-weight:700">· ${esc(l.load_no)}</small>` : ""}</h3><div style="color:var(--muted);font-size:14px">${esc(l.loading_location || "—")} → ${esc(l.unloading_location || "—")}</div></div><span class="state-chip ${tone}">${esc(st)}</span></div>
   <div class="admin-record-meta"><span>Quantity: <b>${esc(l.quantity || "—")} ${esc(l.quantity_unit || "")}</b></span><span>Loading date: <b>${esc(dmy(l.loading_date))}</b></span>${l.vehicle_requirement ? `<span>Tanker: ${esc(l.vehicle_requirement)}</span>` : ""}${rate}${l.createdAt ? `<span><small>Posted ${esc(when(l.createdAt))}</small></span>` : ""}</div>
   ${stepper}
   <div class="notice ${st === "Rejected" ? "bad" : st === "Tanker Assigned" || st === "Completed" ? "ok" : ""}" style="margin-top:12px">${esc(NOTE[st] || "")}${st === "Rejected" && l.rejectReason ? `<br><b>Reason:</b> ${esc(l.rejectReason)}` : ""}</div>
  </article>`;
}

onAuthStateChanged(auth, async u => {
  if (!u) { location.replace("login.html?next=my-loads.html"); return; }
  if (isAdminUser(u)) { root.innerHTML = '<div class="gate-card"><h3>Admin account</h3><p>Ye page Load Posters ke liye hai. Loads admin panel mein dikhte hain.</p><a class="btn blue small" href="admin.html">Open Admin Panel</a></div>'; return; }
  try {
    const p = await getProfile(u.uid);
    if (!p) { location.replace("register.html"); return; }
    if (p.status !== "Approved" || !(p.roles || []).includes("poster")) {
      root.innerHTML = `<div class="gate-card"><h3>${p.status !== "Approved" ? "Approval pending" : "Load Poster role chahiye"}</h3><p>${p.status !== "Approved" ? "Account approve hone ke baad aap apne loads yahan dekh paoge." : "My Account se Load Poster role request bhejo."}</p><a class="btn blue small" href="account.html">My Account</a></div>`; return;
    }
    const snap = await getDocs(query(collection(db, "myLoads"), where("ownerUid", "==", u.uid)));
    const loads = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    const head = `<div class="account-head"><div><span class="kicker">Load Poster</span><h1 style="color:var(--navy);margin:6px 0 4px">My Loads</h1><div style="color:var(--muted)">Aapke post kiye loads ka status yahan dikhta hai.</div></div><a class="btn blue small" href="load-available.html">+ Post a Load</a></div>`;
    root.innerHTML = head + (loads.length ? `<div class="admin-record-list">${loads.map(card).join("")}</div>` : '<div class="admin-empty">Abhi koi load post nahi kiya. "+ Post a Load" dabao.</div>');
  } catch (ex) {
    console.error("My Loads failed:", ex);
    const hint = ex?.code === "permission-denied" ? "Firestore rules mein myLoads ka section publish nahi hua (firestore.rules dobara publish karo)." : "Refresh karke dobara try karo.";
    root.innerHTML = `<p class="status error">Page load nahi ho paya. ${hint}<br><small>Error: ${esc(ex?.code || ex?.message || "unknown")}</small></p>`;
  }
});
