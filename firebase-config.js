// Kavish Enterprises - Firebase project connection
// This file initializes Firebase only. Existing website forms and design are unchanged.

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyD3qH_zMAOjkhYNp_f8E0NU9lv9d52yAEs",
  authDomain: "kavish-enterprises-website.firebaseapp.com",
  projectId: "kavish-enterprises-website",
  storageBucket: "kavish-enterprises-website.firebasestorage.app",
  messagingSenderId: "64109834267",
  appId: "1:64109834267:web:1f88ec4df97036eb0ec8be"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
