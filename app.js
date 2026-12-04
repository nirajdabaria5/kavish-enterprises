
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, updateDoc, deleteDoc, doc, serverTimestamp, query, orderBy, writeBatch, runTransaction } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-storage.js";
import { firebaseConfig, ADMIN_EMAIL } from "./firebase-config.js";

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
async function saveForm(form,collectionName,extra={}){if(!configured)throw new Error(configWarning());const data=Object.fromEntries(new FormData(form).entries());Object.keys(data).forEach(k=>data[k]=clean(data[k]));if(!data.freight){delete data.freight;delete data.freight_unit;}await addDoc(collection(db,collectionName),{...data,...extra,source:"Party",status:"New",createdAt:serverTimestamp()});}
const customerForm=$("#customer-form");
if(customerForm){const typeEl=customerForm.elements.enquiry_type,rateBox=$("#rate-field",customerForm),fr=customerForm.elements.freight,fu=customerForm.elements.freight_unit,qu=customerForm.elements.quantity_unit;const syncRate=()=>{const need=typeEl.value==="Request a Tanker";rateBox.hidden=!need;fr.required=need;fu.required=need;if(!need){fr.value="";fu.value="";}};typeEl.addEventListener("change",syncRate);qu.addEventListener("change",()=>{if(!fu.value&&qu.value)fu.value="per "+qu.value;});syncRate();}
customerForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");const btn=$('button[type="submit"]',customerForm);btn.disabled=true;status(s,"Submitting…");try{await saveForm(customerForm,"customerEnquiries");customerForm.reset();$("#rate-field",customerForm).hidden=true;status(s,"Thank you. Your enquiry has been submitted successfully.","success");}catch(err){status(s,err.message,"error");}finally{btn.disabled=false;}});
const loadForm=$("#load-form");
loadForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");try{await saveForm(loadForm,"availableLoads");loadForm.reset();status(s,"Load posted for admin review.","success");}catch(err){status(s,err.message,"error");}});
const publicLoadBoard=$("#public-load-board");
if(publicLoadBoard){(async()=>{try{if(!configured)throw new Error(configWarning());const snap=await getDocs(query(collection(db,"publicLoads"),orderBy("publishedAt","desc")));if(!snap.size){publicLoadBoard.innerHTML='<div class="admin-empty">No live loads at the moment. Please check again later.</div>';return;}publicLoadBoard.innerHTML=snap.docs.map(d=>{const x=d.data();const safe=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));const qty=[x.quantity,x.quantity_unit].filter(Boolean).join(" ");const marketRate=x.market_rate!==undefined&&x.market_rate!==""?`₹${safe(x.market_rate)} ${safe(x.market_rate_unit||"")}`:"Rate on enquiry";return `<article class="public-load-card"><span class="kicker">Live Load Requirement</span>${x.load_no?`<div class="load-no">Load No: ${safe(x.load_no)}</div>`:""}<h3>${safe(x.material||"Material details on enquiry")}</h3><div class="public-load-grid"><div><small>Loading</small><b>${safe(x.loading_location||"To be confirmed")}</b></div><div><small>Unloading</small><b>${safe(x.unloading_location||"To be confirmed")}</b></div><div><small>Quantity</small><b>${safe(qty||"On enquiry")}</b></div><div><small>Market Freight</small><b>${marketRate}</b></div><div><small>Loading Date</small><b>${safe(x.loading_date||"To be confirmed")}</b></div><div><small>Vehicle</small><b>${safe(x.vehicle_requirement||"As per requirement")}</b></div></div><button class="btn blue small" type="button" data-enquire-load="${safe(d.id)}" data-load-no="${safe(x.load_no||"")}" data-material="${safe(x.material||"")}" data-route="${safe((x.loading_location||"")+" to "+(x.unloading_location||""))}">Enquire to Kavish Enterprises</button></article>`;}).join("");$$('[data-enquire-load]',publicLoadBoard).forEach(b=>b.addEventListener('click',()=>{const form=$("#load-enquiry-form");if(!form)return;form.elements.load_id.value=b.dataset.enquireLoad;form.elements.load_no.value=b.dataset.loadNo||"";form.elements.load_summary.value=((b.dataset.loadNo?b.dataset.loadNo+" | ":"")+b.dataset.material+" | "+b.dataset.route).trim();form.scrollIntoView({behavior:"smooth",block:"center"});}));}catch(e){publicLoadBoard.innerHTML=`<p class="status error">${String(e.message).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</p>`;}})();}
const loadEnquiryForm=$("#load-enquiry-form");
loadEnquiryForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#enquiry-status");const b=$("button[type=submit]",loadEnquiryForm);b.disabled=true;status(s,"Sending enquiry…");try{await saveForm(loadEnquiryForm,"loadEnquiries");loadEnquiryForm.reset();status(s,"Thank you. Your enquiry has been sent to Kavish Enterprises.","success");}catch(err){status(s,err.message,"error");}finally{b.disabled=false;}});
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
 const tabs=["requestTanker","quoteRequests","availableLoads","loadEnquiries"];
 const labels={requestTanker:"Request a Tanker",quoteRequests:"Get a Quote",availableLoads:"Loads (Post on Website)",loadEnquiries:"Tanker Offers (on Live Loads)"};
 const collectionForTab=tab=>(tab==="requestTanker"||tab==="quoteRequests")?"customerEnquiries":tab;
 const statusOptions=["New","Under Review","Contacted","Selected","Rejected"];
 let current=tabs[0], activeRecord=null;
 const panel=$("#admin-data"), modal=$("#record-modal"), modalContent=$("#modal-content"), modalStatus=$("#modal-status"), modalMessage=$("#modal-message");
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const nice=k=>k.replace(/_/g," ").replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase());
 const display=v=>{if(v==null||v==="")return "—";if(typeof v==="object"){if(v.toDate)return v.toDate().toLocaleString("en-IN");return JSON.stringify(v);}return String(v);};
 async function render(){panel.innerHTML='<p class="admin-empty">Loading submissions…</p>';try{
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
  const entries=Object.entries(x).filter(([k,v])=>!['createdAt','status','consent','confirmation','load_id'].includes(k)&&v!==undefined);
  modalContent.innerHTML='<div class="record-detail-grid">'+entries.map(([k,v])=>{if(k==='documents'&&v&&typeof v==='object')return `<div class="record-detail"><b>Documents</b><span>${Object.entries(v).map(([dk,path])=>`<button class="btn small outline" type="button" data-modal-doc="${esc(path)}">${esc(nice(dk))}</button>`).join(' ')}</span></div>`;return `<div class="record-detail"><b>${esc(nice(k))}</b><span>${esc(display(v))}</span></div>`;}).join('')+'</div>';
  modalStatus.onchange=null;modalStatus.innerHTML=statusOptions.map(v=>`<option value="${esc(v)}" ${x.status===v?'selected':''}>${esc(v)}</option>`).join('');status(modalMessage,"");
  const isLoad=isLoadTab();
  $('#generic-status-wrap').hidden=isLoad;$('#modal-save').hidden=isLoad;
  const curSt=x.publicStatus||x.status||'New',isVerified=curSt==='Verified',isLive=curSt==='Published';
  $('#verify-load').hidden=!isLoad||isVerified||isLive;
  $('#reject-load').hidden=!isLoad||isLive||curSt==='Rejected';
  $('#publish-load').hidden=!isLoad||!isVerified;
  $('#close-load').hidden=!isLoad||!isLive;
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
   const pc=x.confirmation||{};if(!x.load_no&&ld&&ld.load_no)modalContent.insertAdjacentHTML('afterbegin',`<p class="load-no">Load No: ${esc(ld.load_no)}</p>`);
   const prev=pc.tankerNumber?`<p class="status success">Pehle confirmation bheja gaya: ${esc(pc.tankerNumber)}${pc.confirmedAt?.toDate?' — '+esc(pc.confirmedAt.toDate().toLocaleString('en-IN')):''}</p>`:'';
   modalContent.insertAdjacentHTML('beforeend',`<section class="internal-commercial confirm-box"><h3>Confirm Tanker &amp; Send on WhatsApp</h3><p>Deal final hone par tanker aur driver ki details bharo. Message neeche ban jayega (edit kar sakte ho). Send dabane par WhatsApp khulega, wahan Send dabao.</p><div class="fields"><div class="field"><label>Tanker Number *</label><input name="tanker_number" placeholder="MH43 BX 1234" value="${esc(pc.tankerNumber||'')}"></div><div class="field"><label>Driver Name</label><input name="driver_name" value="${esc(pc.driverName||'')}"></div><div class="field"><label>Driver Mobile *</label><input name="driver_mobile" type="tel" inputmode="numeric" maxlength="10" value="${esc(pc.driverMobile||'')}"></div><div class="field"><label>Report by (date &amp; time)</label><input name="report_by" type="datetime-local" value="${esc(pc.reportBy||'')}"></div><div class="field full"><label>Extra instruction (exact address / gate / contact person)</label><input name="extra" value="${esc(pc.extra||'')}"></div><div class="field full"><label>Ye message tanker wale ko jayega (yahin edit kar sakte ho)</label><textarea name="wa_message" rows="18"></textarea><button type="button" class="btn small outline" id="reset-wa" style="margin-top:8px">↺ Message dobara banao (edit hata do)</button><div class="hint">Jo yahan likha hai wahi WhatsApp mein jayega. Upar ke boxes badalne par ye apne aap update hota hai, jab tak aap ise khud edit nahi karte.</div></div></div>${(loadId&&ld)?'<label class="check"><input type="checkbox" name="close_after" checked> Send ke baad is load ko website se hata do (Close)</label>':''}<div class="form-actions"><button type="button" class="btn blue" id="send-wa">Send Confirmation on WhatsApp</button></div><p id="wa-status" class="status"></p>${prev}</section>`);
   modalContent.insertAdjacentHTML('afterbegin','<div class="confirm-hint">Deal final ho gayi? <button type="button" class="btn small blue" id="goto-confirm">WhatsApp Confirmation bhejo ↓</button></div>');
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
    if(!/^[6-9][0-9]{9}$/.test(dm)){status(st,'Driver ka 10 digit mobile number sahi daalo.','error');return;}
    if(!/^[6-9][0-9]{9}$/.test(to)){status(st,'Tanker wale ka mobile number sahi nahi hai.','error');return;}
    const w=window.open('about:blank','_blank');b.disabled=true;
    try{
     const conf={tankerNumber:tn,driverName:val('driver_name'),driverMobile:dm,reportBy:val('report_by'),extra:val('extra'),message:msg,confirmedAt:serverTimestamp()};
     const closeIt=$('[name="close_after"]',modalContent)?.checked;
     if(closeIt){const bt=writeBatch(db);bt.update(doc(db,'loadEnquiries',activeRecord.id),{status:'Selected',confirmation:conf});bt.delete(doc(db,'publicLoads',loadId));bt.update(doc(db,ldCol,loadId),{publicStatus:'Closed',closedAt:serverTimestamp(),status:'Closed'});await bt.commit();}
     else{await updateDoc(doc(db,'loadEnquiries',activeRecord.id),{status:'Selected',confirmation:conf});}
     activeRecord.data.status='Selected';modalStatus.value='Selected';
     const url='https://wa.me/91'+to+'?text='+encodeURIComponent(msg);
     if(w){w.location.href=url;status(st,'Saved. WhatsApp khul gaya, wahan Send dabao.','success');}else{st.className='status success';st.innerHTML=`Saved. <a href="${esc(url)}" target="_blank" rel="noopener">Yahan dabake WhatsApp kholo</a>`;}
     await render();
    }catch(err){if(w)w.close();status(st,'Could not save: '+(err.code?err.code+' — ':'')+err.message,'error');}finally{b.disabled=false;}
   });
  }
  modal.classList.remove('hidden');
  $$('[data-modal-doc]',modalContent).forEach(b=>b.addEventListener('click',async()=>{try{const url=await getDownloadURL(ref(storage,b.dataset.modalDoc));window.open(url,'_blank','noopener');}catch(e){status(modalMessage,'Unable to open document: '+e.message,'error');}}));
 }catch(e){alert('Unable to open submission: '+e.message);}}
 function closeModal(){modal.classList.add('hidden');activeRecord=null;}
 $$('[data-close-modal]',modal).forEach(b=>b.addEventListener('click',closeModal));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.classList.contains('hidden'))closeModal();});
 $('#modal-save').addEventListener('click',async()=>{if(!activeRecord||isLoadRec())return;const b=$('#modal-save');b.disabled=true;try{await updateDoc(doc(db,activeRecord.collection,activeRecord.id),{status:modalStatus.value});status(modalMessage,'Status updated successfully.','success');await render();activeRecord.data.status=modalStatus.value;}catch(e){status(modalMessage,e.message,'error');}finally{b.disabled=false;}});
 async function setLoadDecision(nextStatus){if(!isLoadRec())return;const button=$('#reject-load');button.disabled=true;try{await updateDoc(doc(db,activeRecord.collection,activeRecord.id),{status:nextStatus,publicStatus:nextStatus});activeRecord.data.status=nextStatus;activeRecord.data.publicStatus=nextStatus;status(modalMessage,`Load marked ${nextStatus}. It is not public yet.`, 'success');$('#reject-load').hidden=true;await render();}catch(e){status(modalMessage,'Could not update load: '+(e.code?e.code+' — ':'')+e.message,'error');}finally{button.disabled=false;}}
 $('#reject-load').addEventListener('click',()=>setLoadDecision('Rejected'));
 $('#verify-load').addEventListener('click',async()=>{
  if(!isLoadRec())return;const b=$('#verify-load');b.disabled=true;const id=activeRecord.id;
  try{const note=($('[name="verify_note"]',modalContent)?.value||'').trim();
   await updateDoc(doc(db,activeRecord.collection,id),{status:'Verified',publicStatus:'Verified',verifiedAt:serverTimestamp(),verifyNote:note});
   await render();await openRecord(id);status(modalMessage,'Load verified. Ab commission cut daalo aur Post Live karo.','success');}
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
   activeRecord.data.marketPricing=marketPricing;activeRecord.data.load_no=loadNo;activeRecord.data.publicStatus='Published';activeRecord.data.status='Published';modalStatus.value='Published';
   status(modalMessage,'Load '+loadNo+' is now LIVE on the website. Only basic details and market rate are public.','success');
   $('#close-load').hidden=false;$('#reject-load').hidden=true;b.hidden=true;b.textContent=oldLabel;await render();
  }catch(e){const hint=e.code==='permission-denied'?' Publish permission denied: open Firebase Console → Firestore Database → Rules and publish the included firestore.rules file.':'';status(modalMessage,'Could not publish load: '+(e.code?e.code+' — ':'')+e.message+hint,'error');}
  finally{b.disabled=false;if(b.textContent==='Publishing…')b.textContent=oldLabel;}
 });
 $('#close-load').addEventListener('click',async()=>{
  if(!isLoadRec())return;
  if(!confirm('Close this load and remove it from the public website? The original admin record and rates will remain saved.'))return;
  const b=$('#close-load');b.disabled=true;
  try{const batch=writeBatch(db);batch.delete(doc(db,'publicLoads',activeRecord.id));batch.update(doc(db,activeRecord.collection,activeRecord.id),{publicStatus:'Closed',closedAt:serverTimestamp(),status:'Closed'});await batch.commit();activeRecord.data.publicStatus='Closed';activeRecord.data.status='Closed';modalStatus.value='Closed';status(modalMessage,'Load closed and removed from the public website. Original admin record retained.','success');b.hidden=true;await render();}
  catch(e){status(modalMessage,'Could not close load: '+(e.code?e.code+' — ':'')+e.message,'error');}finally{b.disabled=false;}
 });
 $('#modal-delete').addEventListener('click',async()=>{if(!activeRecord)return;if(!confirm('Permanently delete this submission? This cannot be undone.'))return;const b=$('#modal-delete');b.disabled=true;try{if(isLoadRec()){const bt=writeBatch(db);bt.delete(doc(db,'publicLoads',activeRecord.id));bt.delete(doc(db,activeRecord.collection,activeRecord.id));await bt.commit();}else{await deleteDoc(doc(db,activeRecord.collection,activeRecord.id));}await render();closeModal();}catch(e){status(modalMessage,e.message,'error');}finally{b.disabled=false;}});
 $$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{$$('[data-tab]').forEach(x=>x.classList.remove('active'));b.classList.add('active');current=b.dataset.tab;$('#current-title').textContent=labels[current];render();}));
$('#current-title').textContent=labels[current];render();window.__adminRender=render;
}
