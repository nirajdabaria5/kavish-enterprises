// Document-validity helpers shared by the fleet page, the offer form and the admin panel (no Firebase here).
export const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
// -> "ok" | "soon" (expires within 30 days) | "expired" | "missing"
export function vState(d) {
  if (!d) return "missing";
  const t = todayIST();
  if (d < t) return "expired";
  return (Date.parse(d) - Date.parse(t)) / 86400000 <= 30 ? "soon" : "ok";
}
export const fmtDate = d => (d ? String(d).split("-").reverse().join("-") : "—");
// [field, label, required, warnIfMissing]
export const TANKER_DOCS = [
  ["insurance_validity", "Insurance", true, false],
  ["fitness_validity", "Fitness Certificate", true, false],
  ["permit_validity", "Permit", true, false],
  ["puc_validity", "PUC", false, false],
  ["peso_validity", "PESO / Explosive Licence", false, true]
];
export const DRIVER_DOCS = [
  ["dl_validity", "Driving Licence", true, false],
  ["transport_validity", "Transport Licence / Badge", true, false],
  ["hazardous_validity", "Hazardous Goods (HGC) Certificate", false, true]
];
// get(field) returns the date string for that field.
export function problemsOf(defs, get) {
  const out = { expired: [], soon: [], missing: [] };
  for (const [key, label, required, warn] of defs) {
    const s = vState(get(key));
    if (s === "expired") out.expired.push(label);
    else if (s === "soon") out.soon.push(label);
    else if (s === "missing" && (required || warn)) out.missing.push(label);
  }
  return out;
}
