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
6. The Firebase web configuration is already filled in `firebase-config.js`; do not replace it.
7. In Firestore > Rules, publish the contents of `firestore.rules`.
8. Deploy the folder to the existing Vercel project (or upload the updated files to the connected GitHub repository).

## Important configuration
- Do not add a service-account key or private key to this website.
- Do not reuse the Tanker Manager Firebase project.
- Firebase web config is public by design; security comes from Auth and the published rules.
- Admin access is restricted in the UI and rules to `kavishenterprises812@gmail.com`. Create that exact Firebase Auth user.
- This starter uses unauthenticated public form submissions and unauthenticated applicant file uploads, with admin-only reads. Public endpoints can attract spam. Before public launch, add App Check and/or CAPTCHA, rate limiting or a server-side submission function.
- **Important Storage limitation:** Driver document uploads require Firebase Cloud Storage. The current Firebase Spark (free) plan does not provide Storage for this project, so driver applications with mandatory document uploads will not work until Storage is enabled on an eligible billing plan. Do not publish the driver upload form as operational until this is resolved.
- Uploaded Aadhaar/DL/PAN images are sensitive personal data. Collect only with clear consent, keep admin access tightly controlled, set a retention/deletion policy, and consider using masked Aadhaar instead of full Aadhaar wherever possible. Storage rules restrict downloads to the admin, but anyone who obtains a document URL after admin downloads it can access that downloaded copy.
- Driver upload limit: 8 MB per file; JPG, PNG and PDF only.
- Public load and tanker postings are submitted for review; this build does not publish unverified public listings.
- No customer tracking, online payment, automated quote pricing or customer login is included in this phase.

## Local preview
Because ES modules and Firebase CDN imports are used, run through a local web server (not `file://`). Example:
`python -m http.server 8000`
Then open `http://localhost:8000`.

## Domain / deployment
Keep the existing Vercel project and replace its website files with these files. Make sure `hero-bg.jpg` and `hero-bg-mobile.jpg` stay in the same root folder (the old 2.8 MB `website BG.png` is no longer needed and was removed).


## Public Load Board workflow
- Public submissions are saved privately in `availableLoads` and are not visible on the website until an administrator approves them.
- In Admin → Load Available → View Details, use **Post Live on Website**. This creates a separate sanitized `publicLoads` record containing only material, loading/unloading locations, quantity/unit, loading date and vehicle requirement. Party identity, mobile, submitted freight and private notes are never copied to the public collection.
- Visitors see published loads on `loads.html`. Enquiries are saved in the private `loadEnquiries` collection and visible in the Admin tab.
- When a tanker is arranged/deal is done, use **Close Load & Remove from Website**. The public listing is deleted, while the original `availableLoads` record and its source details/rate history remain in the admin database.
- The original party name/contact and submitted freight remain in the private `availableLoads` record. In the publish panel, admin enters the source rate and Kavish cut; the market rate is calculated and saved together with the publish action. There is no separate **Save Private Commercial Details** button. The source rate and cut remain private; only the market rate is copied to `publicLoads`.
- Publish and close actions require the Firestore rules in the included `firestore.rules`. Copy those rules into Firebase Console → Firestore Database → Rules and Publish. Public users can read only the sanitized `publicLoads` collection; `availableLoads` remains admin-only.


## v2 changes
- Admin tabs: Request a Tanker, Get a Quote, Load Available, Load Enquiries only. Driver, Tanker Owner and Legacy Tanker features and pages were removed.
- Load Available has **+ Add Own Load** (own loads, then Post Live) and quick commission buttons (₹100/200/300/500 or custom).
- Deleting a load also removes it from the public site.
- **Re-publish firestore.rules in Firebase Console** (admin can now create loads; removed collections are locked).
- Tanker Offers: **Confirm Tanker & Send on WhatsApp** builds a loading-confirmation message (tanker no., driver, load details, instructions), saves it on the offer and opens WhatsApp (wa.me) to the tanker owner; optionally closes the load on the website. Party name/rate are never included.
- Load numbers: each load gets `KE/<Month>/<Year>/<NN>` (monthly serial) when it is posted live; shown on the website, in admin, enquiries and the WhatsApp message. Counter is kept in the admin-only `counters` collection (publish firestore.rules again).
- Request a Tanker records can also be posted live with a commission cut (Reject / Post Live on Website / Close), same as Load Available. Get a Quote keeps the normal status dropdown.
- **+ Add Own Load** posts directly live on the website (no commission, rate entered is the rate shown) and gets a load number immediately.


## v3 – Load workflow (Request a Tanker / Load Available / Own Load)
**Party load:** Party form submit (Request a Tanker now has a mandatory *Freight Rate* + unit; Load Available has an optional rate) → saved privately as `New` → Admin opens it → **Verify Load** (optional note) → *Step 2*: party rate is pre-filled, enter/tap Kavish commission cut (₹100/200/300/500 or custom) → market rate = party rate − cut → **Post Live on Website** (load number `KE/<Month>/<Year>/<NN>` is generated) → when the deal is done **Close Load & Remove from Website**.
Statuses: `New → Verified → Published → Closed` (or `Rejected`, which can be re-verified).
**Own load:** *+ Add Own Load* (Loads tab) skips verification and commission – it goes live immediately and the entered rate is the rate shown.
Private fields (party name/mobile, party rate, commission) are never copied to `publicLoads`. Commission and expected commission (cut × quantity) are stored in `marketPricing` on the private record.
**Security:** `firestore.rules` now lets the public create only plain `New` records (no pre-set status/Published/commission/load number). **Re-publish firestore.rules in Firebase Console.**


## v4 – Member registration & login (Load Poster / Tanker Provider)
- New pages: `register.html`, `login.html` (with **Forgot password** email reset), `account.html` (member dashboard). Shared code: `auth.js`, `register.js`, `login.js`, `account.js`.
- Login is **email + password** (no OTP/SMS, so no extra cost). A verification email is sent at sign-up; password reset uses Firebase's free reset email.
- Registration creates `users/{uid}` with `status: Pending`. Nobody can post or offer until the admin approves them in **Admin → Registrations** (Approve / Reject / Suspend, edit roles, WhatsApp button, extra-role requests).
- A member can be a **Load Poster**, a **Tanker Provider**, or both (roles are set by the member at sign-up and changed only by the admin).
- Gated now: `load-available.html` (approved Load Poster), the *Enquire / tanker offer* form on `loads.html` (approved Tanker Provider), and the *Request a Tanker* option on `quote.html` (approved Load Poster). *Get Freight Quotation* and the public Live Loads list stay open. Name/company/mobile are filled from the member's profile.
- **Firebase Console steps:** (1) Authentication → Sign-in method → Email/Password already on; (2) Authentication → Settings → Authorized domains: make sure your Vercel domain is listed; (3) **re-publish `firestore.rules`** (new `users` collection + gated creates).
- Not in this phase: "My Loads" / "My Offers" lists, tanker/document vault, auto-matching. Owners cannot read `availableLoads` yet because those records also hold the private commission fields.


## v5 – My Tankers & Drivers
- New page `my-tankers.html` (+ `fleet.js`, `validity.js`) for approved Tanker Providers: save every tanker (vehicle no., capacity, SS/MS, permit type, suitable materials, assigned driver, Insurance / Fitness / Permit / PUC / PESO validity) and every driver (name, mobile, DL number, DL validity, Transport licence/badge validity, Hazardous Goods (HGC) validity, experience, city).
- Offer form on `loads.html` now asks for a saved **tanker** and **driver** (driver auto-fills from the tanker). Expired documents block the offer; documents expiring within 30 days show a warning.
- Admin → Tanker Offers shows the tanker/driver document validity (expired / expiring highlighted) and pre-fills tanker no., driver name and driver mobile in the WhatsApp confirmation box.
- **Re-publish `firestore.rules`** (new `tankers` and `drivers` collections; owner + admin only).
- Photos / PDFs of documents are not stored (Cloud Storage is not enabled on the free plan). Only numbers and validity dates are saved.

## v6 – Load Poster dashboard (My Loads)
- New page `my-loads.html` (+ `myloads.js`). A Load Poster sees each posted load with a status stepper: Under Review → Verified → Live → Tanker Assigned → Completed (or Rejected with the admin's reason / Closed).
- Poster only sees a safe copy in the new `myLoads` collection: route, material, quantity, loading date and the rate the poster entered. Commission and market rate never go there.
- The admin panel keeps it in sync automatically: Verify, Reject (asks for a reason), Post Live, WhatsApp tanker confirmation (→ Tanker Assigned), Close, Delete. New button **Mark Completed** on Live/Closed loads.
- **Re-publish `firestore.rules`** (new `myLoads` block). Loads posted before this version have no copy, so they do not show on the dashboard.


## v7 – Tanker busy / free
- When the admin sends the WhatsApp loading confirmation, the offered tanker is marked **On Load** (`busy`, `busyLoadNo`, `busyOfferId`, `busySince` on `tankers/{id}`). Only the admin can change these fields (rules).
- A tanker that is On Load cannot be offered again: it is disabled in the offer dropdown, blocked in the offer form, and refused by the rules.
- Admin → **Tankers On Load** tab lists busy tankers with load number, driver and owner, a WhatsApp button to ask the owner for the receiving, and **Receiving mil gayi, Tanker free karo**. The same button appears inside the offer that holds the tanker. Freeing a tanker does **not** complete the load; use **Mark Completed** separately.
- The admin cannot confirm a second offer on a tanker that is still On Load.
- Providers see Available / On Load on My Tankers & Drivers (read-only) and cannot delete a busy tanker.
- **Re-publish `firestore.rules`.**

## v8 – Tanker picker
- Offer form: tankers show as selectable tiles. **Available** tankers are normal and clickable; tankers that are **On Load** are greyed out, show the load number and cannot be selected.
- My Tankers & Drivers: On Load tankers appear greyed out.
- No new rules needed (front-end change only).

## v9 – One pending offer per tanker + Withdraw
- When a provider sends an offer, the tanker is locked (`appliedOfferId`, `appliedLoadId`, `appliedLoadNo`, `appliedAt` on `tankers/{id}`). It shows greyed out ("Applied · load no. · admin ke decision ka wait") in the offer form and on My Tankers & Drivers, and cannot be offered to another load.
- The lock is released when the admin **Rejects** the offer, **Selects** it (the tanker then becomes On Load), or **closes / completes / deletes the load** (its still-pending offers are set to *Closed*).
- The provider can **Withdraw offer** at any time while the offer is still pending (New / Under Review / Contacted). Once the admin has selected or rejected it, withdrawal is refused. A withdrawn offer shows as *Withdrawn* in the admin panel and cannot be confirmed.
- The rules enforce the lock: an offer can only be created together with a lock on a tanker that is free, and the lock can only be cleared together with withdrawing that offer.
- **Re-publish `firestore.rules`.**
