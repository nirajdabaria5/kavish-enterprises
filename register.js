import { auth, db, $, say, authError, isAdminUser, createUserWithEmailAndPassword, sendEmailVerification, onAuthStateChanged, doc, setDoc, serverTimestamp, getProfile, wirePasswordToggle, safeNext } from "./auth.js";

const form = $("#register-form"), statusEl = $("#reg-status"), btn = $("#reg-submit");
wirePasswordToggle("#reg-password", "#reg-eye");
const clean = s => String(s || "").trim().replace(/\s+/g, " ");
let completeMode = false;       // signed in already, but profile missing
let currentUser = null;

const preRole = new URLSearchParams(location.search).get("role");
if (preRole === "poster" || preRole === "provider") $(`input[name=role][value=${preRole}]`).checked = true;

onAuthStateChanged(auth, async user => {
  currentUser = user;
  if (!user || isAdminUser(user)) return;
  try {
    const p = await getProfile(user.uid);
    if (p) { location.replace("account.html"); return; }
    completeMode = true;
    $("#login-section").classList.add("hidden");
    $("#reg-title").textContent = "Complete your profile";
    $('input[name=email]').required = false;
    ["password", "password2"].forEach(n => { form.elements[n].required = false; });
    say(statusEl, "Aapka login ban chuka hai, bas business details bharni baaki hain.", "success");
  } catch (e) { /* stay on the form */ }
});

function validate(d, roles) {
  if (!roles.length) return "Kam se kam ek role select karo (Load Poster / Tanker Provider).";
  if (d.name.length < 2) return "Contact person ka naam daalo.";
  if (d.company.length < 2) return "Company / firm ka naam daalo.";
  if (!/^[6-9][0-9]{9}$/.test(d.mobile)) return "10 digit ka sahi mobile number daalo (6, 7, 8 ya 9 se shuru).";
  if (!d.city || !d.state) return "City aur state daalo.";
  if (d.gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(d.gst)) return "GST number sahi format mein daalo ya khaali chhod do.";
  if (d.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(d.pan)) return "PAN sahi format mein daalo ya khaali chhod do.";
  return "";
}

form.addEventListener("submit", async e => {
  e.preventDefault();
  const fd = new FormData(form);
  const roles = fd.getAll("role");
  const d = {
    name: clean(fd.get("name")), company: clean(fd.get("company")), mobile: clean(fd.get("mobile")).replace(/\D/g, ""),
    city: clean(fd.get("city")), state: clean(fd.get("state")), address: clean(fd.get("address")),
    gst: clean(fd.get("gst")).toUpperCase(), pan: clean(fd.get("pan")).toUpperCase()
  };
  const email = clean(fd.get("email")).toLowerCase();
  let err = validate(d, roles);
  if (!err && !completeMode) {
    if (!email) err = "Email daalo.";
    else if (String(fd.get("password")).length < 8) err = "Password kam se kam 8 characters ka rakho.";
    else if (fd.get("password") !== fd.get("password2")) err = "Dono passwords same hone chahiye.";
  }
  if (!err && !fd.get("consent")) err = "Neeche diye checkbox par tick karo.";
  if (err) { say(statusEl, err, "error"); return; }

  btn.disabled = true; say(statusEl, "Account ban raha hai…");
  try {
    let user = currentUser;
    if (!completeMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, String(fd.get("password")));
      user = cred.user;
      currentUser = user; completeMode = true;   // if the profile write fails, a retry only saves the profile
    }
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid, email: (user.email || email).toLowerCase(), ...d, roles, status: "Pending", createdAt: serverTimestamp()
    });
    sendEmailVerification(user).catch(() => {});
    location.replace("account.html");
  } catch (ex) {
    say(statusEl, authError(ex), "error");
    btn.disabled = false;
  }
});
