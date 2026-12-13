import { auth, $, say, authError, isAdminUser, signInWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, wirePasswordToggle, safeNext } from "./auth.js";

wirePasswordToggle("#login-password", "#login-eye");
const loginForm = $("#login-form"), resetForm = $("#reset-form");
const go = user => location.replace(isAdminUser(user) ? "admin.html" : safeNext());

onAuthStateChanged(auth, user => { if (user) go(user); });

loginForm.addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("#login-btn"), st = $("#login-status");
  btn.disabled = true; say(st, "Login ho raha hai…");
  try {
    const cred = await signInWithEmailAndPassword(auth, $("#login-email").value.trim().toLowerCase(), $("#login-password").value);
    go(cred.user);
  } catch (ex) { say(st, authError(ex), "error"); btn.disabled = false; }
});

$("#show-reset").addEventListener("click", () => {
  loginForm.classList.add("hidden"); resetForm.classList.remove("hidden");
  $("#reset-email").value = $("#login-email").value;
  $("#reset-email").focus();
});
$("#back-login").addEventListener("click", () => { resetForm.classList.add("hidden"); loginForm.classList.remove("hidden"); });

resetForm.addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("#reset-btn"), st = $("#reset-status");
  btn.disabled = true; say(st, "Link bheja ja raha hai…");
  try {
    await sendPasswordResetEmail(auth, $("#reset-email").value.trim().toLowerCase());
    say(st, "Agar ye email registered hai, to password reset ka link bhej diya gaya hai. Inbox ya Spam folder check karo.", "success");
  } catch (ex) {
    // Don't reveal whether an email is registered.
    if (ex?.code === "auth/invalid-email" || ex?.code === "auth/too-many-requests" || ex?.code === "auth/network-request-failed") say(st, authError(ex), "error");
    else say(st, "Agar ye email registered hai, to password reset ka link bhej diya gaya hai. Inbox ya Spam folder check karo.", "success");
  } finally { btn.disabled = false; }
});

// Coming from "Request a Tanker" / "Post a Load": explain why login is needed and send new users to Load Poster registration.
if (safeNext("") === "load-available.html") {
  const c = $("#login-context");
  c.innerHTML = "Load post karne / tanker request karne ke liye pehle login karo. <b>Naya ho to Register karo</b>, Kavish team verify karke approve karegi.";
  c.classList.remove("hidden");
  $("#register-link").href = "register.html?role=poster";
}
