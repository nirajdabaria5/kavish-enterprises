# Kavish Enterprises Website – Upgrade Package

This is a static HTML/CSS/JavaScript website using Firebase Authentication, Cloud Firestore and Cloud Storage. It is intentionally separate from Kavish Tanker Manager.

## Included
- Responsive homepage and service/industry sections
- Combined Request a Tanker / Get Freight Quote form
- Separate Tanker Required form
- Load Available submission form
- Tanker owner network registration
- Driver application with mandatory Aadhaar front/back, DL front/back and HGC validity; optional PAN and additional document
- Private email/password admin dashboard for enquiry/application review and status updates
- Admin-only document viewing (storage paths are stored in Firestore; download URLs are generated only after admin authentication)

## Before deployment – Firebase setup
1. Create a **new Firebase project** only for the website.
2. Add a Web App in Project settings.
3. Enable **Authentication > Sign-in method > Email/Password**.
4. Create one admin user with email `kavishenterprises812@gmail.com` and a strong password.
5. Create **Cloud Firestore** database.
6. Paste the website Web App config into `firebase-config.js` (already filled for project `kavish-enterprises-website`).
7. In Firestore > Rules, publish the contents of `firestore.rules`.
8. Cloud Storage document uploads for driver applications require enabling Firebase Storage. The current Spark plan does not provide Storage; upgrading to Blaze may be required. Do not promise driver document uploads until Storage is enabled and tested.
9. If Storage is enabled, publish `storage.rules`.
10. Deploy the folder to the existing Vercel project (or upload the updated files to the connected GitHub repository).

## Important configuration
- `firebase-config.js` is pre-filled with the separate website Firebase project config. Confirm that the matching Web App exists in Firebase Project Settings.
- Do not add a service-account key or private key to this website.
- Do not reuse the Tanker Manager Firebase project.
- Firebase web config is public by design; security comes from Auth and the published rules.
- Admin access is restricted in the UI and rules to `kavishenterprises812@gmail.com`. Create that exact Firebase Auth user.
- This starter uses unauthenticated public form submissions and unauthenticated applicant file uploads, with admin-only reads. Public endpoints can attract spam. Before public launch, add App Check and/or CAPTCHA, rate limiting or a server-side submission function.
- Uploaded Aadhaar/DL/PAN images are sensitive personal data. Collect only with clear consent, keep admin access tightly controlled, set a retention/deletion policy, and consider using masked Aadhaar instead of full Aadhaar wherever possible. Storage rules restrict downloads to the admin, but anyone who obtains a document URL after admin downloads it can access that downloaded copy.
- Driver upload limit: 8 MB per file; JPG, PNG and PDF only.
- Public load and tanker postings are submitted for review; this build does not publish unverified public listings.
- No customer tracking, online payment, automated quote pricing or customer login is included in this phase.

## Local preview
Because ES modules and Firebase CDN imports are used, run through a local web server (not `file://`). Example:
`python -m http.server 8000`
Then open `http://localhost:8000`.

## Domain / deployment
Keep the existing Vercel project and replace its website files with these files. Make sure `website BG.png` stays in the same root folder.
