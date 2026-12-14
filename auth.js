// Shared helpers for register / login / account pages (email + password, Firebase Auth).
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, sendEmailVerification } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp, collection, addDoc, getDocs, deleteDoc, query, where, writeBatch, deleteField } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { firebaseConfig, ADMIN_EMAIL } from "./firebase-config.js";

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export { collection, addDoc, getDocs, deleteDoc, query, where, writeBatch, deleteField, onAuthStateChanged, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, doc, getDoc, setDoc, updateDoc, serverTimestamp, ADMIN_EMAIL };

export const $ = (s, r = document) => r.querySelector(s);
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const isAdminUser = u => !!u && (u.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase();
export function say(el, msg, type = "") { if (el) { el.textContent = msg; el.className = "status " + type; } }

export function authError(err) {
  const map = {
    "auth/invalid-credential": "Email ya password galat hai.",
    "auth/wrong-password": "Email ya password galat hai.",
    "auth/user-not-found": "Email ya password galat hai.",
    "auth/invalid-email": "Email sahi format mein daalo.",
    "auth/email-already-in-use": "Is email se account pehle se bana hua hai. Login karo ya Forgot Password use karo.",
    "auth/weak-password": "Password kam se kam 8 characters ka rakho.",
    "auth/too-many-requests": "Bahut zyada koshish ho gayi. Thodi der baad dobara try karo.",
    "auth/network-request-failed": "Internet connection check karo aur dobara try karo.",
    "permission-denied": "Permission nahi mili. Kavish team se sampark karo."
  };
  return map[err?.code] || (err?.message || "Kuch galat ho gaya. Dobara try karo.");
}

export async function getProfile(uid) {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? s.data() : null;
}

// Only plain page names are allowed as ?next= targets (no external redirects).
export function safeNext(fallback = "account.html") {
  const n = new URLSearchParams(location.search).get("next") || "";
  return /^[a-z0-9\-]+\.html$/i.test(n) ? n : fallback;
}

export function wirePasswordToggle(inputSel, btnSel) {
  const input = $(inputSel), eye = $(btnSel);
  eye?.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    eye.textContent = show ? "◎" : "◉";
    eye.setAttribute("aria-pressed", String(show));
    eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
}

export const ROLE_LABEL = { poster: "Load Poster", provider: "Tanker Provider" };
