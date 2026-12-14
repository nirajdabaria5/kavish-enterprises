
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, collection, where, setDoc, addDoc, getDocs, getDoc, updateDoc, deleteDoc, deleteField, doc, serverTimestamp, query, orderBy, writeBatch, runTransaction } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js";
import { firebaseConfig, ADMIN_EMAIL } from "./firebase-config.js";
import { vState, fmtDate, TANKER_DOCS, DRIVER_DOCS, problemsOf } from "./validity.js";

const configured = firebaseConfig.apiKey !== "PASTE_API_KEY" && firebaseConfig.projectId !== "PASTE_PROJECT_ID";
let app, auth, db, storage;
if(configured){app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);storage=getStorage(app);}
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const status=(el,msg,type="")=>{if(el){el.textContent=msg;el.className="status "+type;}};
const clean=(s)=>String(s||"").trim();
function nav(){const t=$(".menu-toggle"),l=$(".navlinks");t?.addEventListener("click",()=>l.classList.toggle("open"));}
nav();
// Strict front-end validation: word fields accept letters/spaces; quantities and rates are numeric controls.
document.addEventListener("input",e=>{const el=e.target;if(el.matches("[data-word-only]")){el.value=el.value.replace(/[^A-Za-z ]/g,"").replace(/\s{2,}/g," ");}});
document.addEventListener("submit",e=>{const form=e.target;if(!(form instanceof HTMLFormElement))return;for(const el of form.querySelectorAll("[data-word-only]")){el.value=el.value.trim();if(el.value&&!/^[A-Za-z ]+$/.test(el.value)){e.preventDefault();el.setCustomValidity("Use letters and spaces only.");el.reportValidity();el.focus();return;}el.setCustomValidity("");}for(const el of form.querySelectorAll('input[type="number"]')){if(el.value!==""&&(!Number.isFinite(Number(el.value))||Number(el.value)<Number(el.min||0))){e.preventDefault();el.reportValidity();el.focus();return;}}},true);
function configWarning(){return !configured ? "Firebase setup pending. Add your separate Firebase web-app config in firebase-config.js before accepting live submissions." : ""}
// ---- Member session (registered Load Posters / Tanker Providers) ----
let sessionUser=null,sessionProfile=null,sessionReady=false;const sessionListeners=[];
const isAdminEmail=u=>!!u&&(u.email||"").toLowerCase()===ADMIN_EMAIL.toLowerCase();
const hasRole=(p,r)=>!!p&&p.status==="Approved"&&Array.isArray(p.roles)&&p.roles.includes(r);
function syncNavAccount(){const a=document.getElementById("nav-account");if(!a)return;if(sessionUser){a.textContent=isAdminEmail(sessionUser)?"Admin Panel":"My Account";a.href=isAdminEmail(sessionUser)?"admin.html":"account.html";}}
function onSession(fn){sessionListeners.push(fn);if(sessionReady)fn(sessionUser,sessionProfile);}
if(configured){onAuthStateChanged(auth,async u=>{sessionUser=u;sessionProfile=null;if(u&&!isAdminEmail(u)){try{const s=await getDoc(doc(db,"users",u.uid));sessionProfile=s.exists()?s.data():null;}catch(e){sessionProfile=null;}}sessionReady=true;syncNavAccount();sessionListeners.forEach(fn=>fn(sessionUser,sessionProfile));});}
const nextParam=()=>encodeURIComponent((location.pathname.split("/").pop()||"index.html"));
function gateHtml(role,user,profile){
 const label=role==="poster"?"Load Poster":"Tanker Provider";const act=role==="poster"?"load post karne":"tanker offer karne";
 const btns=(a,b)=>`<a class="btn blue small" href="${a[0]}">${a[1]}</a>${b?`<a class="btn outline small" href="${b[0]}">${b[1]}</a>`:""}`;
 if(!user)return `<h3>Pehle login karo</h3><p>${act[0].toUpperCase()+act.slice(1)} ke liye registered ${label} account chahiye. Naya ho to 2 minute mein register karo, Kavish team verify karke approve karegi.</p>${btns(["login.html?next="+nextParam(),"Login"],["register.html?role="+role,"Register"])}`;
 if(isAdminEmail(user))return `<h3>Admin account</h3><p>Admin login se load admin panel se hi post hote hain (+ Add Own Load).</p>${btns(["admin.html","Open Admin Panel"])}`;
 if(!profile)return `<h3>Registration adhoori hai</h3><p>Aapka login ban gaya hai, lekin business details abhi save nahi hui.</p>${btns(["register.html","Complete Registration"])}`;
 if(profile.status==="Pending")return `<h3>Approval pending</h3><p>Aapka account Kavish team ke review mein hai. Approve hote hi aap ${act} ke liye ready ho jaoge. Jaldi chahiye to 7718828871 par call karo.</p>${btns(["account.html","My Account"])}`;
 if(profile.status!=="Approved")return `<h3>Account active nahi hai</h3><p>Is account se abhi ${act} ki permission nahi hai. Kavish Enterprises se sampark karo.</p>${btns(["account.html","My Account"])}`;
 return `<h3>${label} role chahiye</h3><p>Aapka account approved hai, lekin usme ${label} role nahi hai. My Account se role request bhej do.</p>${btns(["account.html","My Account"])}`;
}
// Hide a form behind login + admin approval; once allowed, fill the member's own details (read-only).
function gateForm(form,role,fieldMap){
 if(!form)return;const holder=document.createElement("div");holder.id="gate-holder";form.before(holder);form.hidden=true;
 if(!configured){holder.innerHTML=`<div class="gate-card"><h3>Setup pending</h3><p>${configWarning()}</p></div>`;return;}
 onSession((user,profile)=>{
  if(hasRole(profile,role)){holder.innerHTML="";form.hidden=false;
   Object.entries(fieldMap).forEach(([name,key])=>{const el=form.elements[name];if(!el)return;el.value=profile[key]||"";el.readOnly=true;el.removeAttribute("pattern");el.removeAttribute("data-word-only");el.title="Ye detail aapke account se aayi hai. Badalne ke liye My Account kholo.";});
  }else{form.hidden=true;holder.innerHTML=`<div class="gate-card">${gateHtml(role,user,profile)}</div>`;}
 });
}
// ---- Tanker offer: pick a saved tanker + driver (My Tankers & Drivers) ----
let offerFleet=null;
function offerProblems(t,d){const a=problemsOf(TANKER_DOCS,k=>t[k]),b=problemsOf(DRIVER_DOCS,k=>d[k]);return{expired:[...a.expired.map(x=>"Tanker: "+x),...b.expired.map(x=>"Driver: "+x)],soon:[...a.soon.map(x=>"Tanker: "+x),...b.soon.map(x=>"Driver: "+x)],missing:[...a.missing.map(x=>"Tanker: "+x),...b.missing.map(x=>"Driver: "+x)]};}
async function setupOfferFleet(user){
 const f=$("#load-enquiry-form");if(!f||!f.elements.tanker_id)return;if(offerFleet&&offerFleet.uid===user.uid)return;
 const check=$("#offer-check"),tSel=f.elements.tanker_id,dSel=f.elements.driver_id,btn=$("button[type=submit]",f);
 const show=(cls,html)=>{check.className="offer-check "+cls;check.innerHTML=html;};
 try{
  const [t,d]=await Promise.all([getDocs(query(collection(db,"tankers"),where("ownerUid","==",user.uid))),getDocs(query(collection(db,"drivers"),where("ownerUid","==",user.uid)))]);
  const tankers=t.docs.map(x=>({id:x.id,...x.data()})),drivers=d.docs.map(x=>({id:x.id,...x.data()}));
  offerFleet={uid:user.uid,tankers,drivers};
  const E=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  tSel.innerHTML='<option value="">Select tanker</option>'+tankers.map(x=>`<option value="${E(x.id)}" ${x.busy?"disabled":""}>${E(x.vehicle_number)} · ${E(x.capacity)} ${E(x.capacity_unit)} ${E(x.tanker_type)}${x.busy?" — On Load, available nahi":""}</option>`).join("");
  dSel.innerHTML='<option value="">Select driver</option>'+drivers.map(x=>`<option value="${E(x.id)}">${E(x.name)} · ${E(x.mobile)}</option>`).join("");
  if(tankers.length&&!$("#tanker-pick")){
   const wrap=document.createElement("div");wrap.className="field full";wrap.id="tanker-pick-wrap";
   const taken=x=>x.busy||x.appliedOfferId;const ordered=[...tankers].sort((a,b)=>(taken(a)?1:0)-(taken(b)?1:0));
   wrap.innerHTML=`<label>Select Tanker *</label><div class="tanker-pick" id="tanker-pick">${ordered.map(x=>{const info=`<b>${E(x.vehicle_number)}</b><span>${E(x.capacity)} ${E(x.capacity_unit)} · ${E(x.tanker_type)}</span>`;if(!x.busy&&x.appliedOfferId)return `<div class="tp-card busy applied" aria-disabled="true">${info}<em>Applied${x.appliedLoadNo?" · "+E(x.appliedLoadNo):""} · admin ke decision ka wait</em><button type="button" class="tp-withdraw" data-withdraw="${E(x.id)}">Withdraw offer</button></div>`;return x.busy?`<div class="tp-card busy" aria-disabled="true">${info}<em>On Load${x.busyLoadNo?" · "+E(x.busyLoadNo):""} · available nahi</em></div>`:`<button type="button" class="tp-card" data-tid="${E(x.id)}">${info}<em>Available</em></button>`;}).join("")}</div>`;
   const old=tSel.closest(".field");old.before(wrap);old.style.display="none";tSel.required=false;
   wrap.addEventListener("click",async e=>{const w=e.target.closest("[data-withdraw]");if(w){const tk=tankers.find(x=>x.id===w.dataset.withdraw);if(!tk||!confirm("Is tanker ka offer withdraw karna hai? Tanker free ho jayega aur aap dusre load par apply kar paoge."))return;w.disabled=true;try{await withdrawOffer(tk);rebuildOfferFleet();}catch(err){w.disabled=false;alert(err.code==="permission-denied"?"Ye offer ab withdraw nahi ho sakta, Kavish team ne is par action le liya hai. Page refresh karo.":"Withdraw nahi ho paya. Dobara try karo.");}return;}const b=e.target.closest("[data-tid]");if(!b)return;tSel.value=b.dataset.tid;wrap.querySelectorAll(".tp-card").forEach(c=>c.classList.toggle("sel",c===b));tSel.dispatchEvent(new Event("change"));});
  }
  if(!tankers.length||!drivers.length){show("warn",`Offer bhejne se pehle apne ${!tankers.length?"tanker":"driver"} ki details save karo. <a href="my-tankers.html" style="text-decoration:underline;font-weight:800">My Tankers &amp; Drivers kholo</a>`);btn.disabled=true;return;}
  if(tankers.every(x=>x.busy||x.appliedOfferId)){show("warn","Aapke saare tanker abhi On Load ya kisi offer par applied hain. Free tanker hone par hi naya offer bhej paoge (applied offer withdraw bhi kar sakte ho).");btn.disabled=true;return;}
  btn.disabled=false;show("","Tanker select karo. Driver us tanker ka assigned driver apne aap aa jayega (badal bhi sakte ho).");
  const refresh=()=>{const tk=tankers.find(x=>x.id===tSel.value&&!x.busy&&!x.appliedOfferId),dr=drivers.find(x=>x.id===dSel.value);if(!tk||!dr){show("","Tanker aur driver dono select karo.");return;}const p=offerProblems(tk,dr);
   if(p.expired.length){show("bad",`<b>Offer nahi ja sakta.</b> Ye documents expire ho chuke hain, pehle <a href="my-tankers.html" style="text-decoration:underline;font-weight:800">update karo</a>:<ul>${p.expired.map(x=>`<li>${E(x)}</li>`).join("")}</ul>`);return;}
   if(p.soon.length||p.missing.length){show("warn",`${p.soon.length?`<b>Jaldi expire hone wale (30 din ke andar):</b><ul>${p.soon.map(x=>`<li>${E(x)}</li>`).join("")}</ul>`:""}${p.missing.length?`<b>Details add nahi hui:</b><ul>${p.missing.map(x=>`<li>${E(x)}</li>`).join("")}</ul>`:""}Offer bhej sakte ho, lekin hazardous load ke liye ye valid hona zaroori ho sakta hai.`);return;}
   show("good","Tanker aur driver ke saare documents valid hain.");};
  tSel.addEventListener("change",()=>{const tk=tankers.find(x=>x.id===tSel.value);if(tk&&tk.driver_id&&drivers.some(x=>x.id===tk.driver_id))dSel.value=tk.driver_id;refresh();});
  dSel.addEventListener("change",refresh);
 }catch(e){show("bad","Aapke tanker/driver load nahi ho paye. Page refresh karo.");btn.disabled=true;}
}
function rebuildOfferFleet(){offerFleet=null;$("#tanker-pick-wrap")?.remove();const f=$("#load-enquiry-form");const fld=f?.elements.tanker_id?.closest(".field");if(fld)fld.style.display="";if(sessionUser&&hasRole(sessionProfile,"provider"))setupOfferFleet(sessionUser);}
function offerExtra(){
 const f=$("#load-enquiry-form");if(!offerFleet)return{error:"Tanker list load ho rahi hai, thodi der baad try karo."};
 const t=offerFleet.tankers.find(x=>x.id===f.elements.tanker_id.value),d=offerFleet.drivers.find(x=>x.id===f.elements.driver_id.value);
 if(!t)return{error:"Tanker select karo."};if(t.busy)return{error:"Ye tanker abhi On Load hai. Receiving milne ke baad Kavish free karega."};if(t.appliedOfferId)return{error:"Is tanker ka offer pehle se kisi load par pending hai. Pehle use withdraw karo."};if(!d)return{error:"Driver select karo."};
 const p=offerProblems(t,d);if(p.expired.length)return{error:"Expired documents: "+p.expired.join(", ")+". Pehle My Tankers & Drivers mein update karo."};
 const data={tanker_id:t.id,tanker_number:t.vehicle_number,tanker_capacity:[t.capacity,t.capacity_unit,t.tanker_type].filter(Boolean).join(" "),tanker_permit_type:t.permit_type||"",driver_id:d.id,driver_name:d.name,driver_mobile:d.mobile,driver_dl_number:d.dl_number};
 TANKER_DOCS.forEach(([k])=>{data["tanker_"+k]=t[k]||"";});DRIVER_DOCS.forEach(([k])=>{data["driver_"+k]=d[k]||"";});
 return{data,tanker:t};
}
// Admin: validity summary of an offer (from the snapshot stored with the offer)
function offerCompliance(x){
 const row=(defs,pre,who)=>defs.map(([k,l])=>{const v=x[pre+k],st=vState(v);return `<span class="v-chip ${st}">${who} ${l.replace(" Certificate","")}: ${st==="missing"?"—":fmtDate(v)}${st==="expired"?" (EXPIRED)":st==="soon"?" (expiring)":""}</span>`;}).join("");
 if(!x.tanker_number)return "";
 return `<section class="internal-commercial"><h3>Tanker &amp; driver documents</h3><p><b>${(x.tanker_number||"")}</b> · ${(x.tanker_capacity||"")} · Driver ${(x.driver_name||"—")} (${(x.driver_mobile||"—")}) · DL ${(x.driver_dl_number||"—")}</p><div class="v-row">${row(TANKER_DOCS,"tanker_","Tanker")}</div><div class="v-row">${row(DRIVER_DOCS,"driver_","Driver")}</div><p class="hint">Ye dates offer bhejte waqt ki hain. Confirm karne se pehle driver ke asli documents check kar lena.</p></section>`;
}
// ---- myLoads: poster-safe mirror of a load (no commission / market rate). Admin keeps it in sync. ----
function myLoadPayload(x){
 const o={ownerUid:x.ownerUid,material:x.material,loading_location:x.loading_location,unloading_location:x.unloading_location,quantity:x.quantity,quantity_unit:x.quantity_unit,loading_date:x.loading_date,vehicle_requirement:x.vehicle_requirement||[x.capacity,x.tanker_type].filter(Boolean).join(" "),partyRate:x.freight,partyRateUnit:x.freight_unit,load_no:x.load_no,createdAt:x.createdAt};
 Object.keys(o).forEach(k=>{if(o[k]===undefined||o[k]===null||o[k]==="")delete o[k];});return o;
}
// Admin side: update the poster's copy AFTER the main write. A failure here never blocks the admin action.
const APPLIED_CLEAR={appliedOfferId:deleteField(),appliedLoadId:deleteField(),appliedLoadNo:deleteField(),appliedAt:deleteField()};
const PENDING_OFFER=["New","Under Review","Contacted"];
// Admin: release the tanker lock held by this offer (after reject / select / close / delete).
async function releaseTankerFor(offerId,offer){if(!offer||!offer.tanker_id)return;try{const t=await getDoc(doc(db,"tankers",offer.tanker_id));if(t.exists()&&t.data().appliedOfferId===offerId)await updateDoc(doc(db,"tankers",offer.tanker_id),APPLIED_CLEAR);}catch(e){console.warn("tanker release failed",e);}}
// Admin: when a load is closed / completed / deleted, its still-pending offers are closed and their tankers freed.
async function releasePendingOffers(loadId){if(!loadId)return;try{const snap=await getDocs(query(collection(db,"loadEnquiries"),where("load_id","==",loadId)));for(const d of snap.docs){const o=d.data();if(PENDING_OFFER.includes(o.status||"New")){await updateDoc(d.ref,{status:"Closed",closedAt:serverTimestamp()});await releaseTankerFor(d.id,o);}}}catch(e){console.warn("release pending offers failed",e);}}
const SYNC_WARN=" (Poster ke dashboard mein status update nahi hua. firestore.rules publish hue ya nahi check karo.)";
async function syncMyLoad(id,x,patch){if(!x||!x.ownerUid)return true;try{await setDoc(doc(db,"myLoads",id),{...myLoadPayload(x),...patch,statusChangedAt:serverTimestamp()},{merge:true});return true;}catch(e){console.warn("myLoads sync failed",e);return false;}}
// A tanker offer is saved together with a "pending" lock on the tanker (one pending offer per tanker).
async function submitOffer(form,extra,tk){
 if(!configured)throw new Error(configWarning());
 const data=Object.fromEntries(new FormData(form).entries());Object.keys(data).forEach(k=>data[k]=clean(data[k]));
 const ref=doc(collection(db,"loadEnquiries")),bt=writeBatch(db);
 bt.set(ref,{...data,...extra,source:"Party",status:"New",createdAt:serverTimestamp()});
 bt.update(doc(db,"tankers",tk.id),{appliedOfferId:ref.id,appliedLoadId:data.load_id||"",appliedLoadNo:data.load_no||"",appliedAt:serverTimestamp()});
 await bt.commit();return ref;
}
async function withdrawOffer(tk){
 const bt=writeBatch(db);
 bt.update(doc(db,"loadEnquiries",tk.appliedOfferId),{status:"Withdrawn",withdrawnAt:serverTimestamp()});
 bt.update(doc(db,"tankers",tk.id),{appliedOfferId:deleteField(),appliedLoadId:deleteField(),appliedLoadNo:deleteField(),appliedAt:deleteField()});
 await bt.commit();
}
async function saveForm(form,collectionName,extra={}){if(!configured)throw new Error(configWarning());const data=Object.fromEntries(new FormData(form).entries());Object.keys(data).forEach(k=>data[k]=clean(data[k]));if(!data.freight){delete data.freight;delete data.freight_unit;}return await addDoc(collection(db,collectionName),{...data,...extra,source:"Party",status:"New",createdAt:serverTimestamp()});}
const customerForm=$("#customer-form");
if(customerForm){const typeEl=customerForm.elements.enquiry_type,rateBox=$("#rate-field",customerForm),fr=customerForm.elements.freight,fu=customerForm.elements.freight_unit,qu=customerForm.elements.quantity_unit;const syncRate=()=>{const need=typeEl.value==="Request a Tanker";rateBox.hidden=!need;$("#poster-notice")?.classList.toggle("hidden",!need);fr.required=need;fu.required=need;if(!need){fr.value="";fu.value="";}};typeEl.addEventListener("change",syncRate);qu.addEventListener("change",()=>{if(!fu.value&&qu.value)fu.value="per "+qu.value;});syncRate();}
customerForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");const btn=$('button[type="submit"]',customerForm);const needsLogin=customerForm.elements.enquiry_type.value==="Request a Tanker";if(needsLogin&&!hasRole(sessionProfile,"poster")){s.className="status error";s.innerHTML='Request a Tanker ke liye approved Load Poster account chahiye. <a href="login.html?next=quote.html" style="text-decoration:underline;font-weight:800">Login</a> ya <a href="register.html?role=poster" style="text-decoration:underline;font-weight:800">Register</a> karo.';return;}btn.disabled=true;status(s,"Submitting…");try{await saveForm(customerForm,"customerEnquiries",needsLogin?{ownerUid:sessionUser.uid,ownerCompany:sessionProfile.company||""}:{});customerForm.reset();$("#rate-field",customerForm).hidden=true;status(s,"Thank you. Your enquiry has been submitted successfully.","success");}catch(err){status(s,err.message,"error");}finally{btn.disabled=false;}});
const loadForm=$("#load-form");
gateForm(loadForm,"poster",{company_name:"company",contact_person:"name",mobile:"mobile"});
loadForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");try{if(!hasRole(sessionProfile,"poster"))throw new Error("Load post karne ke liye approved Load Poster account chahiye.");const ref=await saveForm(loadForm,"availableLoads",{ownerUid:sessionUser.uid});try{const f=Object.fromEntries([...new FormData(loadForm).entries()].map(([k,v])=>[k,clean(v)]));await setDoc(doc(db,"myLoads",ref.id),{...myLoadPayload({...f,ownerUid:sessionUser.uid,freight:f.freight||undefined,freight_unit:f.freight?f.freight_unit:undefined}),status:"Under Review",createdAt:serverTimestamp(),statusChangedAt:serverTimestamp()});}catch(e){console.warn("myLoads mirror not created",e);}loadForm.reset();loadForm.elements.company_name.value=sessionProfile.company||"";loadForm.elements.contact_person.value=sessionProfile.name||"";loadForm.elements.mobile.value=sessionProfile.mobile||"";status(s,"Load posted for admin review.","success");}catch(err){status(s,err.message,"error");}});
const publicLoadBoard=$("#public-load-board");
if(publicLoadBoard){(async()=>{try{if(!configured)throw new Error(configWarning());const snap=await getDocs(query(collection(db,"publicLoads"),orderBy("publishedAt","desc")));if(!snap.size){publicLoadBoard.innerHTML='<div class="admin-empty">No live loads at the moment. Please check again later.</div>';return;}publicLoadBoard.innerHTML=snap.docs.map(d=>{const x=d.data();const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const qty=[x.quantity,x.quantity_unit].filter(Boolean).join(" ");const marketRate=x.market_rate!==undefined&&x.market_rate!==""?`₹${safe(x.market_rate)} ${safe(x.market_rate_unit||"")}`:"Rate on enquiry";return `<article class="public-load-card"><span class="kicker">Live Load Requirement</span>${x.load_no?`<div class="load-no">Load No: ${safe(x.load_no)}</div>`:""}<h3>${safe(x.material||"Material details on enquiry")}</h3><div class="public-load-grid"><div><small>Loading</small><b>${safe(x.loading_location||"To be confirmed")}</b></div><div><small>Unloading</small><b>${safe(x.unloading_location||"To be confirmed")}</b></div><div><small>Quantity</small><b>${safe(qty||"On enquiry")}</b></div><div><small>Market Freight</small><b>${marketRate}</b></div><div><small>Loading Date</small><b>${safe(x.loading_date||"To be confirmed")}</b></div><div><small>Vehicle</small><b>${safe(x.vehicle_requirement||"As per requirement")}</b></div></div><button class="btn blue small" type="button" data-enquire-load="${safe(d.id)}" data-load-no="${safe(x.load_no||"")}" data-material="${safe(x.material||"")}" data-route="${safe((x.loading_location||"")+" to "+(x.unloading_location||""))}">Enquire to Kavish Enterprises</button></article>`;}).join("");$$('[data-enquire-load]',publicLoadBoard).forEach(b=>b.addEventListener('click',()=>{const form=$("#load-enquiry-form");if(!form)return;form.elements.load_id.value=b.dataset.enquireLoad;form.elements.load_no.value=b.dataset.loadNo||"";form.elements.load_summary.value=((b.dataset.loadNo?b.dataset.loadNo+" | ":"")+b.dataset.material+" | "+b.dataset.route).trim();(form.hidden?$("#gate-holder")||form:form).scrollIntoView({behavior:"smooth",block:"center"});}));}catch(e){publicLoadBoard.innerHTML=`<p class="status error">${String(e.message).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</p>`;}})();}
const loadEnquiryForm=$("#load-enquiry-form");
gateForm(loadEnquiryForm,"provider",{name:"name",mobile:"mobile"});
onSession((u,p)=>{if(u&&hasRole(p,"provider"))setupOfferFleet(u);});
loadEnquiryForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#enquiry-status");const b=$("button[type=submit]",loadEnquiryForm);if(!hasRole(sessionProfile,"provider")){status(s,"Tanker offer karne ke liye approved Tanker Provider account chahiye.","error");return;}const fx=offerExtra();if(fx.error){status(s,fx.error,"error");return;}b.disabled=true;status(s,"Sending enquiry…");try{await submitOffer(loadEnquiryForm,{...fx.data,ownerUid:sessionUser.uid,ownerCompany:sessionProfile.company||""},fx.tanker);loadEnquiryForm.reset();document.querySelectorAll("#tanker-pick .sel").forEach(c=>c.classList.remove("sel"));loadEnquiryForm.elements.name.value=sessionProfile.name||"";loadEnquiryForm.elements.mobile.value=sessionProfile.mobile||"";$("#offer-check").className="offer-check";$("#offer-check").textContent="Tanker select karo. Driver us tanker ka assigned driver apne aap aa jayega.";rebuildOfferFleet();status(s,"Thank you. Aapka tanker offer Kavish Enterprises ko bhej diya gaya hai. Ye tanker ab tak grey rahega jab tak Kavish decision nahi leti (aap chaho to withdraw kar sakte ho).","success");}catch(err){status(s,err.message,"error");}finally{b.disabled=false;}});
const adminLogin=$("#admin-login");
if(adminLogin){if(!configured)status($("#login-status"),configWarning(),"error");adminLogin.addEventListener("submit",async e=>{e.preventDefault();try{if(!configured)throw new Error(configWarning());await signInWithEmailAndPassword(auth,clean($("#email").value),$("#password").value);}catch(err){status($("#login-status"),err.message,"error");}});
 const passwordInput=$("#password"), eye=$("#toggle-password");
 eye?.addEventListener("click",()=>{const show=passwordInput.type==="password";passwordInput.type=show?"text":"password";eye.textContent=show?"◎":"◉";eye.setAttribute("aria-label",show?"Hide password":"Show password");eye.setAttribute("aria-pressed",String(show));eye.title=show?"Hide password":"Show password";});
 const account=$("#admin-account"), accountTrigger=$("#admin-account-trigger"), accountMenu=$("#admin-account-menu");
 const closeAccount=()=>{account?.classList.remove("open");accountTrigger?.setAttribute("aria-expanded","false");};
 accountTrigger?.addEventListener("click",()=>{const open=!account.classList.contains("open");account.classList.toggle("open",open);accountTrigger.setAttribute("aria-expanded",String(open));});
 document.addEventListener("click",e=>{if(account&&!account.contains(e.target))closeAccount();});
 $("#logout")?.addEventListener("click",async()=>{const b=$("#logout");b.disabled=true;b.textContent="Signing out…";b.classList.add("is-signing-out");try{await signOut(auth);closeAccount();}catch(err){status($("#login-status"),"Sign out failed: "+err.message,"error");b.disabled=false;b.textContent="↪ Sign out";b.classList.remove("is-signing-out");}});
 onAuthStateChanged(auth,user=>{if(user&&user.email?.toLowerCase()===ADMIN_EMAIL.toLowerCase()){
 $("#login-panel").classList.add("hidden");$("#dashboard").classList.remove("hidden");
 const email=user.email||ADMIN_EMAIL;$("#admin-email").textContent=email;$("#admin-menu-email").textContent=email;loadAdmin();
 }else{
 $("#dashboard").classList.add("hidden");$("#login-panel").classList.remove("hidden");closeAccount();
 if(user){signOut(auth).catch(err=>status($("#login-status"),err.message,"error"));status($("#login-status"),"This account is not authorised as the website administrator.","error");}
 }});
}
async function loadAdmin(){
 if(window.__adminRender){window.__adminRender();return;}
 let flashMsg='';
 const isLoadTab=()=>current==='availableLoads'||current==='requestTanker';
 const isLoadRec=()=>!!activeRecord&&(activeRecord.collection==='availableLoads'||(activeRecord.collection==='customerEnquiries'&&current==='requestTanker'));
 const MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
 async function nextLoadNo(){const n=new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Kolkata"}));const y=n.getFullYear(),m=n.getMonth();const key=y+"-"+String(m+1).padStart(2,"0");const seq=await runTransaction(db,async tx=>{const r=doc(db,"counters",key);const s=await tx.get(r);const v=(s.exists()?Number(s.data().n)||0:0)+1;tx.set(r,{n:v});return v;});return `KE/${MONTHS[m]}/${y}/${String(seq).padStart(2,"0")}`;}
 const tabs=["requestTanker","quoteRequests","availableLoads","loadEnquiries","busyTankers","users"];
 const labels={requestTanker:"Request a Tanker",quoteRequests:"Get a Quote",availableLoads:"Loads (Post on Website)",loadEnquiries:"Tanker Offers (on Live Loads)",busyTankers:"Tankers On Load (receiving baaki)",users:"Registrations (Approvals)"};
 const collectionForTab=tab=>(tab==="requestTanker"||tab==="quoteRequests")?"customerEnquiries":tab;
 const statusOptions=["New","Under Review","Contacted","Selected","Rejected"];
 let current=tabs[0], activeRecord=null;
 const panel=$("#admin-data"), modal=$("#record-modal"), modalContent=$("#modal-content"), modalStatus=$("#modal-status"), modalMessage=$("#modal-message");
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const nice=k=>k.replace(/_/g," ").replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase());
 const display=v=>{if(v==null||v==="")return "—";if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v))return v.split("-").reverse().join("-");if(typeof v==="object"){if(v.toDate)return v.toDate().toLocaleString("en-IN");return JSON.stringify(v);}return String(v);};
 async function freeTanker(tid,offerId){
  const note=prompt('Receiving mil gayi? Ye tanker Available ho jayega.\nNote (optional, jaise "receiving WhatsApp par mili"):','');
  if(note===null)return false;
  await updateDoc(doc(db,'tankers',tid),{busy:false,busyLoadId:deleteField(),busyLoadNo:deleteField(),busyOfferId:deleteField(),busySince:deleteField(),freedAt:serverTimestamp()});
  if(offerId){try{await updateDoc(doc(db,'loadEnquiries',offerId),{receivedAt:serverTimestamp(),receivingNote:note.trim()});}catch(e){console.warn('offer note not saved',e);}}
  return true;
 }
 async function renderBusyTankers(){
  panel.innerHTML='<p class="admin-empty">Loading…</p>';
  try{
   const snap=await getDocs(query(collection(db,'tankers'),where('busy','==',true)));
   const rows=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.busySince?.seconds||0)-(b.busySince?.seconds||0));
   if(!rows.length){panel.innerHTML='<div class="admin-empty">Abhi koi tanker load par nahi hai. Saare tanker Available hain.</div>';return;}
   const cards=await Promise.all(rows.map(async t=>{
    let offer={},owner={};
    try{if(t.busyOfferId){const o=await getDoc(doc(db,'loadEnquiries',t.busyOfferId));if(o.exists())offer=o.data();}}catch(e){}
    try{const u=await getDoc(doc(db,'users',t.ownerUid));if(u.exists())owner=u.data();}catch(e){}
    const since=t.busySince?.toDate?.().toLocaleDateString('en-IN')||'';
    const om=String(owner.mobile||offer.mobile||'').replace(/\D/g,'').slice(-10);
    const ask=encodeURIComponent('Namaste, Kavish Enterprises se. Tanker '+(t.vehicle_number||'')+(t.busyLoadNo?' (Load '+t.busyLoadNo+')':'')+' ki receiving / delivery proof bhej dijiye. Dhanyavaad.');
    return `<article class="admin-record-card user-card"><div class="user-top"><div><h3 style="margin:0">${esc(t.vehicle_number)}</h3><div style="color:var(--muted);font-size:14px">${esc(t.capacity)} ${esc(t.capacity_unit)} ${esc(t.tanker_type)} · ${esc(owner.company||'—')}</div></div><span class="record-status">On Load</span></div><div class="admin-record-meta"><span>Load: <b>${esc(t.busyLoadNo||'—')}</b></span><span>Driver: ${esc(offer.driver_name||'—')}${offer.driver_mobile?' · '+esc(offer.driver_mobile):''}</span><span>Owner: ${esc(owner.name||offer.name||'—')}${om?' · '+esc(om):''}</span>${since?`<span><small>On load since ${esc(since)}</small></span>`:''}</div><div class="user-actions"><button class="btn small blue" type="button" data-free-tanker="${esc(t.id)}" data-free-offer="${esc(t.busyOfferId||'')}">Receiving mil gayi, Tanker free karo</button>${om?`<a class="btn small outline" href="https://wa.me/91${esc(om)}?text=${ask}" target="_blank" rel="noopener">Receiving maango (WhatsApp)</a>`:''}</div><p class="status" data-free-msg="${esc(t.id)}"></p></article>`;
   }));
   panel.innerHTML=`<p class="hint" style="font-size:13px;margin:0 0 12px">Ye tanker abhi load par hain aur naye load ke liye offer nahi ho sakte. Owner se receiving milne ke baad free karo.</p><div class="admin-record-list">${cards.join('')}</div>`;
   $$('[data-free-tanker]',panel).forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{const done=await freeTanker(b.dataset.freeTanker,b.dataset.freeOffer);if(done){await renderBusyTankers();return;}b.disabled=false;}catch(e){b.disabled=false;const m=panel.querySelector(`[data-free-msg="${b.dataset.freeTanker}"]`);if(m){m.textContent=(e.code?e.code+' — ':'')+e.message;m.className='status error';}}}));
  }catch(e){panel.innerHTML=`<p class="status error">${esc((e.code?e.code+' — ':'')+e.message)}</p>`;}
 }
 const ROLE_NAMES={poster:"Load Poster",provider:"Tanker Provider"};
 async function renderUsers(){
  panel.innerHTML='<p class="admin-empty">Loading registrations…</p>';
  try{
   const snap=await getDocs(collection(db,"users"));
   const rank={Pending:0,Approved:1,Rejected:2,Suspended:3};
   const rows=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>((rank[a.status]??9)-(rank[b.status]??9))||((b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)));
   if(!rows.length){panel.innerHTML='<div class="admin-empty">Abhi koi registration nahi aayi.</div>';return;}
   const pending=rows.filter(r=>r.status==="Pending").length;
   const cards=rows.map(u=>{
    const roles=Array.isArray(u.roles)?u.roles:[];const req=Array.isArray(u.requestedRoles)?u.requestedRoles.filter(r=>!roles.includes(r)):[];
    const date=u.createdAt?.toDate?.().toLocaleDateString("en-IN")||"";const wa=String(u.mobile||"").replace(/\D/g,"").slice(-10);
    const acts=[];
    if(u.status!=="Approved")acts.push(`<button class="btn small blue" type="button" data-user-act="Approved" data-uid="${esc(u.id)}">Approve</button>`);
    if(u.status==="Pending")acts.push(`<button class="btn small danger" type="button" data-user-act="Rejected" data-uid="${esc(u.id)}">Reject</button>`);
    if(u.status==="Approved")acts.push(`<button class="btn small outline" type="button" data-user-act="Suspended" data-uid="${esc(u.id)}">Suspend</button>`);
    if(u.status==="Rejected"||u.status==="Suspended")acts.push(`<button class="btn small outline" type="button" data-user-del="${esc(u.id)}">Delete</button>`);
    return `<article class="admin-record-card user-card" data-card="${esc(u.id)}"><div class="user-top"><div><h3 style="margin:0">${esc(u.name||"—")}</h3><div style="color:var(--muted);font-size:14px">${esc(u.company||"")}</div></div><span class="record-status">${esc(u.status||"Pending")}</span></div><div class="admin-record-meta"><span>📞 ${esc(u.mobile||"—")} ${wa?`· <a href="https://wa.me/91${esc(wa)}" target="_blank" rel="noopener" style="color:var(--navy);font-weight:800">WhatsApp</a>`:""}</span><span>✉ ${esc(u.email||"—")}</span><span>${esc([u.city,u.state].filter(Boolean).join(", "))}</span>${u.gst?`<span>GST: ${esc(u.gst)}</span>`:""}${u.pan?`<span>PAN: ${esc(u.pan)}</span>`:""}${u.address?`<span>${esc(u.address)}</span>`:""}<span><small>Registered ${esc(date)}</small></span></div>${req.length?`<span class="req-flag">Extra role request: ${esc(req.map(r=>ROLE_NAMES[r]||r).join(", "))}</span>`:""}<div class="role-edit"><b>Roles:</b>${["poster","provider"].map(r=>`<label><input type="checkbox" data-role-box="${r}" ${roles.includes(r)?"checked":""}> ${ROLE_NAMES[r]}</label>`).join("")}<button class="btn small outline" type="button" data-user-roles="${esc(u.id)}">Save roles</button></div><div class="user-actions">${acts.join("")}</div><p class="status" data-user-msg="${esc(u.id)}"></p></article>`;
   }).join("");
   panel.innerHTML=`<p class="hint" style="font-size:13px;margin:0 0 12px">${pending?`<b>${pending}</b> registration approval ke liye pending hai. `:""}Party ko call / WhatsApp karke verify karo, phir Approve dabao.</p><div class="admin-record-list">${cards}</div>`;
   const msg=(id,t,type)=>{const el=panel.querySelector(`[data-user-msg="${id}"]`);if(el){el.textContent=t;el.className="status "+type;}};
   $$("[data-user-act]",panel).forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.uid,st=b.dataset.userAct;if(st==="Rejected"&&!confirm("Is registration ko reject karna hai?"))return;if(st==="Suspended"&&!confirm("Is account ko suspend karna hai? Wo load post / offer nahi kar payega."))return;b.disabled=true;try{await updateDoc(doc(db,"users",id),{status:st,statusChangedAt:serverTimestamp()});await renderUsers();}catch(e){b.disabled=false;msg(id,(e.code?e.code+" — ":"")+e.message,"error");}}));
   $$("[data-user-roles]",panel).forEach(b=>b.addEventListener("click",async()=>{const id=b.dataset.userRoles,card=panel.querySelector(`[data-card="${id}"]`);const roles=$$("[data-role-box]",card).filter(x=>x.checked).map(x=>x.dataset.roleBox);if(!roles.length){msg(id,"Kam se kam ek role rakhna zaroori hai.","error");return;}b.disabled=true;try{await updateDoc(doc(db,"users",id),{roles,requestedRoles:deleteField()});await renderUsers();}catch(e){b.disabled=false;msg(id,(e.code?e.code+" — ":"")+e.message,"error");}}));
   $$("[data-user-del]",panel).forEach(b=>b.addEventListener("click",async()=>{if(!confirm("Ye registration record delete karna hai? (Login account Firebase Console se alag hata sakte ho.)"))return;b.disabled=true;try{await deleteDoc(doc(db,"users",b.dataset.userDel));await renderUsers();}catch(e){b.disabled=false;alert(e.message);}}));
  }catch(e){panel.innerHTML=`<p class="status error">${esc(e.message)}</p>`;}
 }
 async function render(){if(current==="users"){await renderUsers();return;}if(current==="busyTankers"){await renderBusyTankers();return;}panel.innerHTML='<p class="admin-empty">Loading submissions…</p>';try{
  const sourceCollection=collectionForTab(current);
  const bar=current==='availableLoads'?`<div class="own-load-bar"><button class="btn blue small" type="button" data-add-own>+ Add Own Load</button>${flashMsg?`<p class="status success">${esc(flashMsg)}</p>`:''}</div><form id="own-load-form" class="own-load-form hidden"><h3>Add Own Load — seedha website pe live hoga</h3><p class="hint">Save karte hi load Live Loads page pe chala jayega. Commission nahi katega: jo rate daaloge wahi website pe dikhega.</p><div class="fields"><div class="field"><label>Material *</label><input name="material" required></div><div class="field"><label>Loading Location *</label><input name="loading_location" required></div><div class="field"><label>Unloading Location *</label><input name="unloading_location" required></div><div class="field"><label>Quantity *</label><div class="unit-input"><input name="quantity" type="number" min="0.01" step="0.01" required><select name="quantity_unit" required><option value="">Unit</option><option value="MT">MT</option><option value="KL">KL</option></select></div></div><div class="field"><label>Rate to show on website *</label><div class="unit-input"><input name="freight" type="number" min="0" step="0.01" required><select name="freight_unit" required><option value="">Per unit</option><option value="per MT">Per MT</option><option value="per KL">Per KL</option></select></div></div><div class="field"><label>Loading Date</label><input name="loading_date" type="date"></div><div class="field full"><label>Vehicle Requirement</label><input name="vehicle_requirement" placeholder="e.g. 35 KL / 40 KL / SS / MS"></div></div><div class="form-actions"><button class="btn blue" type="submit">Post Live on Website</button></div><p id="own-load-status" class="status"></p></form>`:'';
  const bindBar=()=>{const add=$('[data-add-own]',panel),f=$('#own-load-form',panel);if(!add||!f)return;add.addEventListener('click',()=>f.classList.toggle('hidden'));f.addEventListener('submit',async e=>{e.preventDefault();const s=$('#own-load-status',panel);try{const d=Object.fromEntries(new FormData(f).entries());Object.keys(d).forEach(k=>d[k]=clean(d[k]));const lref=doc(collection(db,'availableLoads'));const loadNo=await nextLoadNo();const rate=Number(d.freight);const mp={sourceRate:String(rate),sourceRateUnit:d.freight_unit,commissionCut:'0',expectedCommission:'0',marketRate:String(rate),marketRateUnit:d.freight_unit};const bt=writeBatch(db);bt.set(lref,{...d,company_name:'Kavish Enterprises (Own Load)',source:'Own Load',load_no:loadNo,marketPricing:mp,publicStatus:'Published',publishedAt:serverTimestamp(),verifiedAt:serverTimestamp(),status:'Published',createdAt:serverTimestamp()});bt.set(doc(db,'publicLoads',lref.id),{load_no:loadNo,material:d.material||'',loading_location:d.loading_location||'',unloading_location:d.unloading_location||'',quantity:d.quantity||'',quantity_unit:d.quantity_unit||'',loading_date:d.loading_date||'',vehicle_requirement:d.vehicle_requirement||'',market_rate:String(rate),market_rate_unit:d.freight_unit,publicStatus:'Published',publishedAt:serverTimestamp()});await bt.commit();flashMsg='Load '+loadNo+' website pe LIVE ho gaya.';await render();flashMsg='';}catch(err){status(s,(err.code?err.code+' — ':'')+err.message,'error');}});};
  const snap=await getDocs(query(collection(db,sourceCollection),orderBy("createdAt","desc")));
  const visibleDocs=snap.docs.filter(d=>{if(current==="requestTanker")return d.data().enquiry_type==="Request a Tanker";if(current==="quoteRequests")return d.data().enquiry_type==="Get Freight Quotation";return true;});
  if(!visibleDocs.length){panel.innerHTML=bar+'<div class="admin-empty">No submissions in this section yet.</div>';bindBar();return;}
  let html=bar+'<div class="admin-record-list">';
  visibleDocs.forEach(d=>{const x=d.data();const name=x.name||x.full_name||x.company_name||x.contact_person||x.email||"New submission";const phone=x.phone||x.mobile||x.contact_number||"Mobile not provided";const date=x.createdAt?.toDate?.().toLocaleDateString("en-IN")||"Date unavailable";html+=`<article class="admin-record-card"><div class="admin-record-top"><span class="record-status">${esc(x.publicStatus||x.status||"New")}</span><small>${esc(date)}</small></div><h3>${esc(name)}</h3><div class="admin-record-meta"><span>${esc(phone)}</span><span>${esc(x.email||x.from_location||x.loading_location||x.load_summary||"")}</span>${x.tanker_capacity?`<span>Tanker: ${esc(x.tanker_capacity)}</span>`:""}${x.load_no?`<span><b>${esc(x.load_no)}</b></span>`:""}${(x.freight&&x.source!=='Own Load')?`<span>Party rate: ₹${esc(x.freight)} ${esc(x.freight_unit||"")}</span>`:""}</div><button class="btn small blue" type="button" data-open-record="${esc(d.id)}">View Details</button></article>`;});
  html+='</div>';panel.innerHTML=html;bindBar();
  $$('[data-open-record]',panel).forEach(b=>b.addEventListener('click',()=>openRecord(b.dataset.openRecord)));
 }catch(e){panel.innerHTML=`<p class="status error">${esc(e.message)}</p>`;}}
 async function openRecord(id){try{const sourceCollection=collectionForTab(current);const snap=await getDocs(query(collection(db,sourceCollection)));const found=snap.docs.find(d=>d.id===id);if(!found)return;activeRecord={id,data:found.data(),collection:sourceCollection};const x=activeRecord.data;$("#modal-title").textContent=labels[current]+" Details";
  const entries=Object.entries(x).filter(([k,v])=>!['createdAt','status','consent','confirmation','load_id','tanker_id','driver_id','ownerUid'].includes(k)&&v!==undefined);
  modalContent.innerHTML='<div class="record-detail-grid">'+entries.map(([k,v])=>{if(k==='documents'&&v&&typeof v==='object')return `<div class="record-detail"><b>Documents</b><span>${Object.entries(v).map(([dk,path])=>`<button class="btn small outline" type="button" data-modal-doc="${esc(path)}">${esc(nice(dk))}</button>`).join(' ')}</span></div>`;return `<div class="record-detail"><b>${esc(nice(k))}</b><span>${esc(display(v))}</span></div>`;}).join('')+'</div>';
  modalStatus.onchange=null;modalStatus.innerHTML=(statusOptions.includes(x.status)||!x.status?statusOptions:[...statusOptions,x.status]).map(v=>`<option value="${esc(v)}" ${x.status===v?'selected':''}>${esc(v)}</option>`).join('');status(modalMessage,"");
  const isLoad=isLoadTab();
  $('#generic-status-wrap').hidden=isLoad;$('#modal-save').hidden=isLoad;
  const curSt=x.publicStatus||x.status||'New',isVerified=curSt==='Verified',isLive=curSt==='Published';
  $('#verify-load').hidden=!isLoad||isVerified||isLive;
  $('#reject-load').hidden=!isLoad||isLive||curSt==='Rejected';
  $('#publish-load').hidden=!isLoad||!isVerified;
  $('#close-load').hidden=!isLoad||!isLive;
  $('#complete-load').hidden=!isLoad||!(curSt==='Published'||curSt==='Closed');
  if(isLoad&&!isVerified&&!isLive){modalContent.insertAdjacentHTML('beforeend',`<section class="internal-commercial"><h3>Step 1 — Verify load</h3><p>Party se baat karke material, route, quantity aur rate confirm karo. Verify karne ke baad commission cut karke website pe Post Live kar sakoge.</p><div class="field full"><label>Verification note (optional)</label><input name="verify_note" placeholder="e.g. party se call pe rate confirm hua"></div></section>`);}
  if(isLoad&&(isVerified||isLive)){
   const pricing=x.marketPricing||{};
   const sourceRate=pricing.sourceRate??x.freight??'';
   const sourceUnit=pricing.sourceRateUnit??x.freight_unit??(x.quantity_unit==='KL'?'per KL':'per MT');
   const cut=pricing.commissionCut??'0';
   const marketRate=pricing.marketRate??(sourceRate!==''?Math.max(0,Number(sourceRate)-Number(cut||0)):'');
   modalContent.insertAdjacentHTML('beforeend',`<section class="internal-commercial"><h3>Step 2 — Commission &amp; Market Posting Rate</h3><p>Enter the rate received from the party and Kavish cut. Market rate is calculated automatically. Only the market rate and basic load details will be published.</p><div class="fields"><div class="field"><label>Rate received from party (₹)</label><input name="source_rate" type="number" min="0" step="0.01" value="${esc(sourceRate)}"></div><div class="field"><label>Source rate unit</label><select name="source_rate_unit"><option value="per MT" ${sourceUnit==='per MT'?'selected':''}>Per MT</option><option value="per KL" ${sourceUnit==='per KL'?'selected':''}>Per KL</option></select></div><div class="field"><label>Kavish commission cut per MT / KL (₹)</label><input name="market_cut_per_unit" type="number" min="0" step="0.01" value="${esc(cut)}"></div><div class="field"><label>Rate to post in market (₹)</label><input name="market_rate" type="number" min="0" step="0.01" value="${esc(marketRate)}"></div><div class="field"><label>Market rate unit</label><select name="market_rate_unit"><option value="per MT" ${((pricing.marketRateUnit||sourceUnit)==='per MT')?'selected':''}>Per MT</option><option value="per KL" ${((pricing.marketRateUnit||sourceUnit)==='per KL')?'selected':''}>Per KL</option></select></div></div><div class="chip-row"><span>Quick commission:</span><button type="button" class="btn small outline" data-cut="100">₹100</button><button type="button" class="btn small outline" data-cut="200">₹200</button><button type="button" class="btn small outline" data-cut="300">₹300</button><button type="button" class="btn small outline" data-cut="500">₹500</button></div><p id="market-rate-calculation" class="status"></p><div class="commission-summary"><b>Commission summary</b><span id="commission-summary-value">—</span></div></section>`);
   const sourceRateEl=$('[name="source_rate"]',modalContent),cutEl=$('[name="market_cut_per_unit"]',modalContent),marketRateEl=$('[name="market_rate"]',modalContent),unitEl=$('[name="source_rate_unit"]',modalContent),marketUnitEl=$('[name="market_rate_unit"]',modalContent),qty=Number(x.quantity||0),calc=$('#market-rate-calculation',modalContent),commissionSummary=$('#commission-summary-value',modalContent);
   const updateMarketRate=()=>{const source=Number(sourceRateEl.value||0),commission=Number(cutEl.value||0);if(sourceRateEl.value!==''){marketRateEl.value=Math.max(0,source-commission).toFixed(2).replace(/\.00$/,'');marketUnitEl.value=unitEl.value;}const unit=marketUnitEl.value||unitEl.value;const total=(commission*qty);calc.textContent=`Market rate: ₹${marketRateEl.value||'—'} ${unit} | Commission: ₹${commission} per ${unit.replace('per ','')} × ${qty||'—'} ${x.quantity_unit||''}`;commissionSummary.textContent=`₹${commission} per ${unit.replace('per ','')} × ${qty||0} ${x.quantity_unit||''} = ₹${total.toLocaleString('en-IN',{maximumFractionDigits:2})} expected commission`;};
   sourceRateEl.addEventListener('input',updateMarketRate);cutEl.addEventListener('input',updateMarketRate);unitEl.addEventListener('change',updateMarketRate);marketRateEl.addEventListener('input',()=>{const unit=marketUnitEl.value||unitEl.value;calc.textContent=`Market rate: ₹${marketRateEl.value||'—'} ${unit}`;});$$('[data-cut]',modalContent).forEach(c=>c.addEventListener('click',()=>{cutEl.value=c.dataset.cut;updateMarketRate();}));updateMarketRate();
  }
  if(current==='loadEnquiries'){
   const loadId=x.load_id||'';let ld=null,ldCol='availableLoads';
   if(loadId){try{for(const cn of ['availableLoads','customerEnquiries']){const ls=await getDocs(query(collection(db,cn)));const f=ls.docs.find(d=>d.id===loadId);if(f){ld=f.data();ldCol=cn;break;}}}catch(e){}}
   let tk=null;if(x.tanker_id){try{const ts=await getDoc(doc(db,'tankers',x.tanker_id));if(ts.exists())tk=ts.data();}catch(e){}}
   const busyElsewhere=!!(tk&&tk.busy&&tk.busyOfferId!==activeRecord.id);const busyHere=!!(tk&&tk.busy&&tk.busyOfferId===activeRecord.id);
   const pc=x.confirmation||{};if(!x.load_no&&ld&&ld.load_no)modalContent.insertAdjacentHTML('afterbegin',`<p class="load-no">Load No: ${esc(ld.load_no)}</p>`);
   const prev=pc.tankerNumber?`<p class="status success">Pehle confirmation bheja gaya: ${esc(pc.tankerNumber)}${pc.confirmedAt?.toDate?' — '+esc(pc.confirmedAt.toDate().toLocaleString('en-IN')):''}</p>`:'';
   modalContent.insertAdjacentHTML('beforeend',`<section class="internal-commercial confirm-box"><h3>Confirm Tanker &amp; Send on WhatsApp</h3><p>Deal final hone par tanker aur driver ki details bharo. Message neeche ban jayega (edit kar sakte ho). Send dabane par WhatsApp khulega, wahan Send dabao.</p><div class="fields"><div class="field"><label>Tanker Number *</label><input name="tanker_number" placeholder="MH43 BX 1234" value="${esc(pc.tankerNumber||x.tanker_number||'')}"></div><div class="field"><label>Driver Name</label><input name="driver_name" value="${esc(pc.driverName||x.driver_name||'')}"></div><div class="field"><label>Driver Mobile *</label><input name="driver_mobile" type="tel" inputmode="numeric" maxlength="10" value="${esc(pc.driverMobile||x.driver_mobile||'')}"></div><div class="field"><label>Report by (date &amp; time)</label><input name="report_by" type="datetime-local" value="${esc(pc.reportBy||'')}"></div><div class="field full"><label>Extra instruction (exact address / gate / contact person)</label><input name="extra" value="${esc(pc.extra||'')}"></div><div class="field full"><label>Ye message tanker wale ko jayega (yahin edit kar sakte ho)</label><textarea name="wa_message" rows="18"></textarea><button type="button" class="btn small outline" id="reset-wa" style="margin-top:8px">↺ Message dobara banao (edit hata do)</button><div class="hint">Jo yahan likha hai wahi WhatsApp mein jayega. Upar ke boxes badalne par ye apne aap update hota hai, jab tak aap ise khud edit nahi karte.</div></div></div>${(loadId&&ld)?'<label class="check"><input type="checkbox" name="close_after" checked> Send ke baad is load ko website se hata do (Close)</label>':''}<div class="form-actions"><button type="button" class="btn blue" id="send-wa">Send Confirmation on WhatsApp</button></div><p id="wa-status" class="status"></p>${prev}</section>`);
   modalContent.insertAdjacentHTML('afterbegin',offerCompliance(x));
   if(x.status==='Withdrawn')modalContent.insertAdjacentHTML('afterbegin','<div class="notice bad"><b>Provider ne ye offer withdraw kar liya hai.</b> Is par confirm nahi ho sakta.</div>');
   if(busyElsewhere)modalContent.insertAdjacentHTML('afterbegin',`<div class="notice bad"><b>Ye tanker abhi busy hai</b>${tk.busyLoadNo?' (Load '+esc(tk.busyLoadNo)+')':''}. Owner se receiving milne ke baad Tankers On Load tab se free karo, tabhi is offer par confirm kar paoge.</div>`);
   if(busyHere)modalContent.insertAdjacentHTML('afterbegin','<div class="confirm-hint">Is load par tanker abhi On Load hai. <button type="button" class="btn small blue" id="free-this-tanker">Receiving mil gayi, Tanker free karo</button><span class="status" id="free-this-msg"></span></div>');
   modalContent.insertAdjacentHTML('afterbegin','<div class="confirm-hint">Deal final ho gayi? <button type="button" class="btn small blue" id="goto-confirm">WhatsApp Confirmation bhejo ↓</button></div>');
   $('#free-this-tanker',modalContent)?.addEventListener('click',async e=>{const b=e.target;b.disabled=true;try{const done=await freeTanker(x.tanker_id,activeRecord.id);if(done){await render();await openRecord(activeRecord.id);return;}b.disabled=false;}catch(err){b.disabled=false;status($('#free-this-msg',modalContent),(err.code?err.code+' — ':'')+err.message,'error');}});
   const confirmBox=$('.confirm-box',modalContent);
   const goConfirm=()=>confirmBox.scrollIntoView({behavior:'smooth',block:'start'});
   $('#goto-confirm',modalContent).addEventListener('click',goConfirm);
   modalStatus.onchange=()=>{if(modalStatus.value==='Selected'){status(modalMessage,'Selected: ab neeche tanker/driver details bharke WhatsApp confirmation bhejo.','success');goConfirm();}};
   const val=n=>($('[name="'+n+'"]',modalContent)?.value||'').trim();
   const dmy=v=>String(v||'').split('-').reverse().join('-');
   const fmtDT=v=>{if(!v)return '';const d=new Date(v);return isNaN(d)?'':d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});};
   const build=()=>{const mp=(ld&&ld.marketPricing)||{};const L=[];
    L.push(`Namaste ${x.name||''},`,'','Kavish Enterprises ki taraf se *LOADING CONFIRMATION*:','',`Aapka tanker *${val('tanker_number').toUpperCase()||'____'}* (driver: ${val('driver_name')||'____'}, mobile: ${val('driver_mobile')||'____'}) is load ke liye *SELECT* ho gaya hai.`,'','*Load Details*');
    if(ld){if(ld.load_no)L.push(`Load No: ${ld.load_no}`);if(ld.material)L.push(`Material: ${ld.material}`);L.push(`Loading: ${ld.loading_location||'-'}`,`Unloading: ${ld.unloading_location||'-'}`);if(ld.quantity)L.push(`Quantity: ${ld.quantity} ${ld.quantity_unit||''}`);if(ld.loading_date)L.push(`Loading Date: ${dmy(ld.loading_date)}`);if(mp.marketRate)L.push(`Freight: ₹${mp.marketRate} ${mp.marketRateUnit||''}`);}
    else if(x.load_summary)L.push(`Load: ${x.load_summary}`);
    L.push('','*Zaroori Instructions*',`1. Driver ko ${fmtDT(val('report_by'))?fmtDT(val('report_by'))+' tak':'time par'} loading location par report karna hai.`,'2. Tanker saaf aur is material ke liye suitable hona chahiye.','3. Driver ke paas valid DL (hazardous load ke liye HGC), tanker ke RC, fitness, permit, insurance aur PUC saath mein hon.','4. Loading/unloading ke time safety rules follow karein aur driver tanker ke paas rahe.','5. Koi bhi dikkat ya delay ho to turant call ya WhatsApp karein.');
    if(val('extra'))L.push('',`*Note:* ${val('extra')}`);
    L.push('','Contact: Kavish Enterprises — 7718828871 / 9869175163','Dhanyavaad.');return L.join('\n');};
   const msgEl=$('[name="wa_message"]',modalContent);let edited=false;msgEl.addEventListener('input',()=>{edited=true;});
   ['tanker_number','driver_name','driver_mobile','report_by','extra'].forEach(n=>$('[name="'+n+'"]',modalContent).addEventListener('input',()=>{if(!edited)msgEl.value=build();}));
   msgEl.value=build();
   $('#reset-wa',modalContent).addEventListener('click',()=>{edited=false;msgEl.value=build();});
   $('#send-wa',modalContent).addEventListener('click',async()=>{
    const st=$('#wa-status',modalContent),b=$('#send-wa',modalContent);
    const tn=val('tanker_number').toUpperCase().replace(/\s+/g,' '),dm=val('driver_mobile').replace(/\D/g,''),to=String(x.mobile||'').replace(/\D/g,'').slice(-10),msg=msgEl.value.trim();
    if(!tn){status(st,'Tanker number daalo.','error');return;}
    if(busyElsewhere&&tn.replace(/[^A-Z0-9]/g,'')===String(x.tanker_number||'').toUpperCase().replace(/[^A-Z0-9]/g,'')){status(st,'Ye tanker abhi'+(tk.busyLoadNo?' Load '+tk.busyLoadNo+' par':' dusre load par')+' hai. Pehle receiving lekar use free karo.','error');return;}
    if(!/^[6-9][0-9]{9}$/.test(dm)){status(st,'Driver ka 10 digit mobile number sahi daalo.','error');return;}
    if(!/^[6-9][0-9]{9}$/.test(to)){status(st,'Tanker wale ka mobile number sahi nahi hai.','error');return;}
    const fresh=await getDoc(doc(db,'loadEnquiries',activeRecord.id));if(fresh.exists()&&fresh.data().status==='Withdrawn'){status(st,'Provider ne ye offer withdraw kar liya hai. Is par confirm nahi ho sakta.','error');return;}
    const w=window.open('about:blank','_blank');b.disabled=true;
    try{
     let busyNote='';const conf={tankerNumber:tn,driverName:val('driver_name'),driverMobile:dm,reportBy:val('report_by'),extra:val('extra'),message:msg,confirmedAt:serverTimestamp()};
     const closeIt=$('[name="close_after"]',modalContent)?.checked;
     {const bt=writeBatch(db);bt.update(doc(db,'loadEnquiries',activeRecord.id),{status:'Selected',confirmation:conf});
      if(closeIt){bt.delete(doc(db,'publicLoads',loadId));bt.update(doc(db,ldCol,loadId),{publicStatus:'Closed',closedAt:serverTimestamp(),status:'Closed'});}
      await bt.commit();if(ldCol==='availableLoads'&&loadId)await syncMyLoad(loadId,ld,{status:'Tanker Assigned'});
      const sameTanker=x.tanker_id&&String(x.tanker_number||'').toUpperCase().replace(/[^A-Z0-9]/g,'')===tn.replace(/[^A-Z0-9]/g,'');
      if(sameTanker){try{await updateDoc(doc(db,'tankers',x.tanker_id),{busy:true,busyLoadId:loadId||'',busyLoadNo:(ld&&ld.load_no)||x.load_no||'',busyOfferId:activeRecord.id,busySince:serverTimestamp(),...APPLIED_CLEAR});}catch(e){console.warn('tanker busy mark failed',e);busyNote=' (Tanker ko On Load mark nahi kar paye. Rules publish hue ya nahi check karo.)';}}else{busyNote=' (Offer wale tanker se alag number likha hai, isliye tanker On Load mark nahi hua.)';}}
     activeRecord.data.status='Selected';modalStatus.value='Selected';
     const url='https://wa.me/91'+to+'?text='+encodeURIComponent(msg);
     if(w){w.location.href=url;status(st,'Saved. WhatsApp khul gaya, wahan Send dabao.'+busyNote,busyNote?'error':'success');}else{st.className='status '+(busyNote?'error':'success');st.innerHTML=`Saved. <a href="${esc(url)}" target="_blank" rel="noopener">Yahan dabake WhatsApp kholo</a>${esc(busyNote)}`;}
     await render();
    }catch(err){if(w)w.close();status(st,'Could not save: '+(err.code?err.code+' — ':'')+err.message,'error');}finally{b.disabled=false;}
   });
  }
  modal.classList.remove('hidden');
  $$('[data-modal-doc]',modalContent).forEach(b=>b.addEventListener('click',async()=>{try{const url=await getDownloadURL(ref(storage,b.dataset.modalDoc));window.open(url,'_blank','noopener');}catch(e){status(modalMessage,'Unable to open document: '+e.message,'error');}}));
 }catch(e){alert('Unable to open submission: '+e.message);}}
 function closeModal(){modal.classList.add('hidden');activeRecord=null;}
 $$('[data-close-modal]',modal).forEach(b=>b.addEventListener('click',closeModal));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.classList.contains('hidden'))closeModal();});
 $('#modal-save').addEventListener('click',async()=>{if(!activeRecord||isLoadRec())return;const b=$('#modal-save');b.disabled=true;try{const newSt=modalStatus.value,wasSt=activeRecord.data.status||'New';await updateDoc(doc(db,activeRecord.collection,activeRecord.id),{status:newSt});if(activeRecord.collection==='loadEnquiries'&&newSt!==wasSt){const o=activeRecord.data;if(newSt==='Rejected')await releaseTankerFor(activeRecord.id,o);if(newSt==='Selected'&&o.tanker_id){try{await updateDoc(doc(db,'tankers',o.tanker_id),{busy:true,busyLoadId:o.load_id||'',busyLoadNo:o.load_no||'',busyOfferId:activeRecord.id,busySince:serverTimestamp(),...APPLIED_CLEAR});const ls=await getDoc(doc(db,'availableLoads',o.load_id||'x'));if(ls.exists())await syncMyLoad(o.load_id,ls.data(),{status:'Tanker Assigned'});}catch(e){console.warn('select via status failed',e);}}}status(modalMessage,'Status updated successfully.','success');await render();activeRecord.data.status=modalStatus.value;}catch(e){status(modalMessage,e.message,'error');}finally{b.disabled=false;}});
 async function setLoadDecision(nextStatus){if(!isLoadRec())return;const button=$('#reject-load');let reason='';if(nextStatus==='Rejected'){const note=($('[name="verify_note"]',modalContent)?.value||'').trim();const r=prompt('Reject karne ka reason likho (Load Poster ko dikhega):',note);if(r===null)return;reason=r.trim();}button.disabled=true;try{await updateDoc(doc(db,activeRecord.collection,activeRecord.id),{status:nextStatus,publicStatus:nextStatus,rejectReason:reason});const okSync=await syncMyLoad(activeRecord.id,activeRecord.data,{status:nextStatus,rejectReason:reason});if(!okSync)alert('Load reject ho gaya, lekin poster ke dashboard mein status update nahi hua.'+SYNC_WARN);activeRecord.data.status=nextStatus;activeRecord.data.publicStatus=nextStatus;status(modalMessage,`Load marked ${nextStatus}. It is not public yet.`, 'success');$('#reject-load').hidden=true;await render();}catch(e){status(modalMessage,'Could not update load: '+(e.code?e.code+' — ':'')+e.message,'error');}finally{button.disabled=false;}}
 $('#reject-load').addEventListener('click',()=>setLoadDecision('Rejected'));
 $('#verify-load').addEventListener('click',async()=>{
  if(!isLoadRec())return;const b=$('#verify-load');b.disabled=true;const id=activeRecord.id;
  try{const note=($('[name="verify_note"]',modalContent)?.value||'').trim();
   await updateDoc(doc(db,activeRecord.collection,id),{status:'Verified',publicStatus:'Verified',verifiedAt:serverTimestamp(),verifyNote:note});const okSync=await syncMyLoad(id,activeRecord.data,{status:'Verified'});
   await render();await openRecord(id);status(modalMessage,'Load verified. Ab commission cut daalo aur Post Live karo.'+(okSync?'':SYNC_WARN),okSync?'success':'error');}
  catch(e){status(modalMessage,'Could not verify: '+(e.code?e.code+' — ':'')+e.message,'error');}finally{b.disabled=false;}
 });
 $('#publish-load').addEventListener('click',async()=>{
  if(!isLoadRec())return;
  const b=$('#publish-load');b.disabled=true;const oldLabel=b.textContent;b.textContent='Publishing…';
  try{
   const x=activeRecord.data;
   if((x.publicStatus||x.status)!=='Verified')throw new Error('Pehle load ko Verify karo.');
   const loadNo=x.load_no||await nextLoadNo();
   const sourceRateRaw=$('[name="source_rate"]',modalContent)?.value??'';
   const cutRaw=$('[name="market_cut_per_unit"]',modalContent)?.value??'';
   const sourceRate=sourceRateRaw===''?null:Number(sourceRateRaw);
   const cut=cutRaw===''?0:Number(cutRaw);
   const marketRateRaw=$('[name="market_rate"]',modalContent)?.value??'';
   const marketRate=marketRateRaw===''?null:Number(marketRateRaw);
   const sourceUnit=$('[name="source_rate_unit"]',modalContent)?.value||x.freight_unit||'';
   const marketUnit=$('[name="market_rate_unit"]',modalContent)?.value||sourceUnit;
   if(sourceRate===null||!Number.isFinite(sourceRate)||sourceRate<0)throw new Error('Enter the freight rate received from the party.');
   if(!Number.isFinite(cut)||cut<0)throw new Error('Enter a valid Kavish commission cut.');
   if(sourceRate!==null&&cut>sourceRate)throw new Error('Commission cut cannot be higher than the party rate.');
   if(marketRate!==null&&(!Number.isFinite(marketRate)||marketRate<0))throw new Error('Enter a valid market posting rate.');
   const calculatedRate=sourceRate===null?marketRate:Math.max(0,sourceRate-cut);
   const finalMarketRate=marketRate===null?calculatedRate:marketRate;
   if(finalMarketRate===null||!Number.isFinite(finalMarketRate))throw new Error('Market posting rate could not be calculated. Check party rate and commission cut.');
   if(sourceUnit!==marketUnit)throw new Error('Party rate unit and market rate unit must match.');
   if(cut===0&&x.source!=='Own Load'&&!confirm('Commission ₹0 hai. Party load ko bina commission ke live karna hai?')){b.disabled=false;b.textContent=oldLabel;return;}
   const publicData={load_no:loadNo,material:x.material||'',loading_location:x.loading_location||'',unloading_location:x.unloading_location||'',quantity:x.quantity||'',quantity_unit:x.quantity_unit||'',loading_date:x.loading_date||'',vehicle_requirement:x.vehicle_requirement||[x.capacity,x.tanker_type].filter(Boolean).join(' '),market_rate:finalMarketRate===null?'':String(finalMarketRate),market_rate_unit:marketUnit,publicStatus:'Published',publishedAt:serverTimestamp()};
   const marketPricing={sourceRate:sourceRate===null?'':String(sourceRate),sourceRateUnit:sourceUnit,commissionCut:String(cut),expectedCommission:String(Math.round(cut*Number(x.quantity||0)*100)/100),marketRate:finalMarketRate===null?'':String(finalMarketRate),marketRateUnit:marketUnit};
   const batch=writeBatch(db);
   batch.update(doc(db,activeRecord.collection,activeRecord.id),{load_no:loadNo,marketPricing,publicStatus:'Published',publishedAt:serverTimestamp(),status:'Published'});
   batch.set(doc(db,'publicLoads',activeRecord.id),publicData);
   await batch.commit();
   const okSync=await syncMyLoad(activeRecord.id,{...x,load_no:loadNo},{status:'Live'});
   activeRecord.data.marketPricing=marketPricing;activeRecord.data.load_no=loadNo;activeRecord.data.publicStatus='Published';activeRecord.data.status='Published';modalStatus.value='Published';
   status(modalMessage,'Load '+loadNo+' is now LIVE on the website. Only basic details and market rate are public.'+(okSync?'':SYNC_WARN),okSync?'success':'error');
   $('#close-load').hidden=false;$('#reject-load').hidden=true;b.hidden=true;b.textContent=oldLabel;await render();
  }catch(e){const hint=e.code==='permission-denied'?' Publish permission denied: open Firebase Console → Firestore Database → Rules and publish the included firestore.rules file.':'';status(modalMessage,'Could not publish load: '+(e.code?e.code+' — ':'')+e.message+hint,'error');}
  finally{b.disabled=false;if(b.textContent==='Publishing…')b.textContent=oldLabel;}
 });
 $('#close-load').addEventListener('click',async()=>{
  if(!isLoadRec())return;
  if(!confirm('Close this load and remove it from the public website? The original admin record and rates will remain saved.'))return;
  const b=$('#close-load');b.disabled=true;
  try{const batch=writeBatch(db);batch.delete(doc(db,'publicLoads',activeRecord.id));batch.update(doc(db,activeRecord.collection,activeRecord.id),{publicStatus:'Closed',closedAt:serverTimestamp(),status:'Closed'});await batch.commit();if(activeRecord.data.ownerUid){let cs='';try{const cur=await getDoc(doc(db,'myLoads',activeRecord.id));cs=cur.exists()?cur.data().status:'';}catch(e){}if(cs!=='Tanker Assigned'&&cs!=='Completed')await syncMyLoad(activeRecord.id,activeRecord.data,{status:'Closed'});}await releasePendingOffers(activeRecord.id);activeRecord.data.publicStatus='Closed';activeRecord.data.status='Closed';modalStatus.value='Closed';status(modalMessage,'Load closed and removed from the public website. Original admin record retained.','success');b.hidden=true;await render();}
  catch(e){status(modalMessage,'Could not close load: '+(e.code?e.code+' — ':'')+e.message,'error');}finally{b.disabled=false;}
 });
 $('#complete-load').addEventListener('click',async()=>{
  if(!isLoadRec())return;if(!confirm('Is load ki trip complete ho gayi? Load website se hat jayega aur poster ko "Completed" dikhega.'))return;
  const b=$('#complete-load');b.disabled=true;
  try{const batch=writeBatch(db);batch.delete(doc(db,'publicLoads',activeRecord.id));batch.update(doc(db,activeRecord.collection,activeRecord.id),{publicStatus:'Completed',status:'Completed',completedAt:serverTimestamp()});await batch.commit();const okSync=await syncMyLoad(activeRecord.id,activeRecord.data,{status:'Completed'});await releasePendingOffers(activeRecord.id);activeRecord.data.status='Completed';activeRecord.data.publicStatus='Completed';status(modalMessage,'Load marked Completed.'+(okSync?'':SYNC_WARN),okSync?'success':'error');b.hidden=true;$('#close-load').hidden=true;await render();}
  catch(e){status(modalMessage,'Could not mark completed: '+(e.code?e.code+' — ':'')+e.message,'error');}finally{b.disabled=false;}
 });
 $('#modal-delete').addEventListener('click',async()=>{if(!activeRecord)return;if(!confirm('Permanently delete this submission? This cannot be undone.'))return;const b=$('#modal-delete');b.disabled=true;try{if(isLoadRec()){const bt=writeBatch(db);bt.delete(doc(db,'publicLoads',activeRecord.id));bt.delete(doc(db,activeRecord.collection,activeRecord.id));await bt.commit();try{await deleteDoc(doc(db,'myLoads',activeRecord.id));}catch(e){console.warn('myLoads delete failed',e);}await releasePendingOffers(activeRecord.id);}else{const wasOffer=activeRecord.collection==='loadEnquiries';await deleteDoc(doc(db,activeRecord.collection,activeRecord.id));if(wasOffer&&PENDING_OFFER.includes(activeRecord.data.status||'New'))await releaseTankerFor(activeRecord.id,activeRecord.data);}await render();closeModal();}catch(e){status(modalMessage,e.message,'error');}finally{b.disabled=false;}});
 $$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{$$('[data-tab]').forEach(x=>x.classList.remove('active'));b.classList.add('active');current=b.dataset.tab;$('#current-title').textContent=labels[current];render();}));
$('#current-title').textContent=labels[current];render();window.__adminRender=render;
}
