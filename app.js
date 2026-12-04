
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, updateDoc, deleteDoc, doc, serverTimestamp, query, orderBy } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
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
async function uploadFile(file,path){if(!file)return "";if(file.size>8*1024*1024)throw new Error("Each document must be 8 MB or smaller.");const allowed=["image/jpeg","image/png","application/pdf"];if(!allowed.includes(file.type))throw new Error("Upload JPG, PNG or PDF files only.");const r=ref(storage,path);await uploadBytes(r,file,{contentType:file.type});return r.fullPath;}
async function saveForm(form,collectionName,extra={}){if(!configured)throw new Error(configWarning());const data=Object.fromEntries(new FormData(form).entries());Object.keys(data).forEach(k=>data[k]=clean(data[k]));await addDoc(collection(db,collectionName),{...data,...extra,status:"New",createdAt:serverTimestamp()});}
const customerForm=$("#customer-form");
customerForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");const btn=$('button[type="submit"]',customerForm);btn.disabled=true;status(s,"Submitting…");try{await saveForm(customerForm,"customerEnquiries");customerForm.reset();status(s,"Thank you. Your enquiry has been submitted successfully.","success");}catch(err){status(s,err.message,"error");}finally{btn.disabled=false;}});
const tankerForm=$("#tanker-form");
tankerForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");const b=$('button[type="submit"]',tankerForm);b.disabled=true;status(s,"Submitting…");try{await saveForm(tankerForm,"tankerRequirements");tankerForm.reset();status(s,"Requirement submitted successfully.","success");}catch(err){status(s,err.message,"error");}finally{b.disabled=false;}});
const ownerForm=$("#owner-form");
ownerForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");const b=$('button[type="submit"]',ownerForm);b.disabled=true;status(s,"Submitting…");try{await saveForm(ownerForm,"ownerApplications");ownerForm.reset();status(s,"Registration submitted. Our team will review it.","success");}catch(err){status(s,err.message,"error");}finally{b.disabled=false;}});
const driverForm=$("#driver-form");
driverForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");const b=$('button[type="submit"]',driverForm);b.disabled=true;status(s,"Uploading documents and submitting…");try{if(!configured)throw new Error(configWarning());const fd=new FormData(driverForm);const docs={};for(const key of ["aadhaar_front","aadhaar_back","dl_front","dl_back","pan_card","other_document"]){const f=fd.get(key);if(f&&f.size){docs[key]=await uploadFile(f,`driver-applications/${Date.now()}_${key}_${f.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`);}}const data=Object.fromEntries(fd.entries());for(const k of Object.keys(data)){if(data[k] instanceof File)delete data[k];else data[k]=clean(data[k]);}await addDoc(collection(db,"driverApplications"),{...data,documents:docs,status:"New",createdAt:serverTimestamp(),consent:true});driverForm.reset();status(s,"Application submitted successfully. Thank you for applying.","success");}catch(err){status(s,err.message,"error");}finally{b.disabled=false;}});
const loadForm=$("#load-form");
loadForm?.addEventListener("submit",async e=>{e.preventDefault();const s=$("#form-status");try{await saveForm(loadForm,"availableLoads");loadForm.reset();status(s,"Load posted for admin review.","success");}catch(err){status(s,err.message,"error");}});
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
 const tabs=["customerEnquiries","tankerRequirements","ownerApplications","driverApplications","availableLoads"];
 const labels={customerEnquiries:"Customer Enquiries",tankerRequirements:"Tanker Required",ownerApplications:"Tanker Owners",driverApplications:"Driver Applications",availableLoads:"Load Available"};
 const statusOptions=["New","Under Review","Contacted","Converted","Rejected","Shortlisted","Interview / Verification","Selected"];
 let current=tabs[0], activeRecord=null;
 const panel=$("#admin-data"), modal=$("#record-modal"), modalContent=$("#modal-content"), modalStatus=$("#modal-status"), modalMessage=$("#modal-message");
 const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const nice=k=>k.replace(/_/g," ").replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase());
 const display=v=>{if(v==null||v==="")return "—";if(typeof v==="object"){if(v.toDate)return v.toDate().toLocaleString("en-IN");return JSON.stringify(v);}return String(v);};
 async function render(){panel.innerHTML='<p class="admin-empty">Loading submissions…</p>';try{
  const snap=await getDocs(query(collection(db,current),orderBy("createdAt","desc")));
  if(!snap.size){panel.innerHTML='<div class="admin-empty">No submissions in this section yet.</div>';return;}
  let html='<div class="admin-record-list">';
  snap.forEach(d=>{const x=d.data();const name=x.name||x.full_name||x.company_name||x.contact_person||x.email||"New submission";const phone=x.phone||x.mobile||x.contact_number||"Mobile not provided";const date=x.createdAt?.toDate?.().toLocaleDateString("en-IN")||"Date unavailable";html+=`<article class="admin-record-card"><div class="admin-record-top"><span class="record-status">Status: ${esc(x.status||"New")}</span><small>${esc(date)}</small></div><h3>${esc(name)}</h3><div class="admin-record-meta"><span>${esc(phone)}</span><span>${esc(x.email||x.from_location||x.loading_location||"")}</span></div><button class="btn small blue" type="button" data-open-record="${esc(d.id)}">View Details</button></article>`;});
  html+='</div>';panel.innerHTML=html;
  $$('[data-open-record]',panel).forEach(b=>b.addEventListener('click',()=>openRecord(b.dataset.openRecord)));
 }catch(e){panel.innerHTML=`<p class="status error">${esc(e.message)}</p>`;}}
 async function openRecord(id){try{const snap=await getDocs(query(collection(db,current)));const found=snap.docs.find(d=>d.id===id);if(!found)return;activeRecord={id,data:found.data(),collection:current};const x=activeRecord.data;$("#modal-title").textContent=labels[current]+" Details";
  const entries=Object.entries(x).filter(([k,v])=>!['createdAt','status','consent'].includes(k)&&v!==undefined);
  modalContent.innerHTML='<div class="record-detail-grid">'+entries.map(([k,v])=>{if(k==='documents'&&v&&typeof v==='object')return `<div class="record-detail"><b>Documents</b><span>${Object.entries(v).map(([dk,path])=>`<button class="btn small outline" type="button" data-modal-doc="${esc(path)}">${esc(nice(dk))}</button>`).join(' ')}</span></div>`;return `<div class="record-detail"><b>${esc(nice(k))}</b><span>${esc(display(v))}</span></div>`;}).join('')+'</div>';
  modalStatus.innerHTML=statusOptions.map(v=>`<option value="${esc(v)}" ${x.status===v?'selected':''}>${esc(v)}</option>`).join('');status(modalMessage,"");
  const selectLoadButton=$('#select-load-whatsapp');
  selectLoadButton.hidden=current!=='availableLoads';
  modal.classList.remove('hidden');
  $$('[data-modal-doc]',modalContent).forEach(b=>b.addEventListener('click',async()=>{try{const url=await getDownloadURL(ref(storage,b.dataset.modalDoc));window.open(url,'_blank','noopener');}catch(e){status(modalMessage,'Unable to open document: '+e.message,'error');}}));
 }catch(e){alert('Unable to open submission: '+e.message);}}
 function closeModal(){modal.classList.add('hidden');activeRecord=null;}
 $$('[data-close-modal]',modal).forEach(b=>b.addEventListener('click',closeModal));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.classList.contains('hidden'))closeModal();});
 $('#modal-save').addEventListener('click',async()=>{if(!activeRecord)return;const b=$('#modal-save');b.disabled=true;try{await updateDoc(doc(db,activeRecord.collection,activeRecord.id),{status:modalStatus.value});status(modalMessage,'Status updated successfully.','success');await render();activeRecord.data.status=modalStatus.value;}catch(e){status(modalMessage,e.message,'error');}finally{b.disabled=false;}});
 $('#select-load-whatsapp').addEventListener('click',async()=>{
  if(!activeRecord||activeRecord.collection!=='availableLoads')return;
  const x=activeRecord.data;
  const rawPhone=String(x.mobile||x.phone||x.contact_number||'').replace(/\D/g,'');
  const phone=rawPhone.length===10&&/^[6-9]/.test(rawPhone)?'91'+rawPhone:(rawPhone.length===12&&rawPhone.startsWith('91')&&/^91[6-9]/.test(rawPhone)?rawPhone:'');
  if(!phone){status(modalMessage,'Valid 10-digit Indian mobile number is not available in this load post. Please verify the contact number.','error');return;}
  const parts=[
   'Hello '+(x.contact_person||x.company_name||'Transporter')+',',
   '',
   'Your posted load has been selected by Kavish Enterprises. Our team will contact you shortly to discuss freight and further details.',
   '',
   'Load Details:',
   'Material: '+(x.material||'—'),
   'Route: '+(x.loading_location||'—')+' to '+(x.unloading_location||'—'),
   'Quantity: '+(x.quantity||'—')+' '+(x.quantity_unit||''),
   x.freight?('Freight: '+x.freight+' '+(x.freight_unit||'')):null,
   x.loading_date?('Loading Date: '+x.loading_date):null,
   '',
   'Regards,',
   'Kavish Enterprises'
  ].filter(v=>v!==null);
  const waUrl='https://wa.me/'+phone+'?text='+encodeURIComponent(parts.join('\n'));
  const waWindow=window.open('about:blank','_blank');
  const b=$('#select-load-whatsapp');b.disabled=true;b.textContent='Updating…';
  try{
   await updateDoc(doc(db,activeRecord.collection,activeRecord.id),{status:'Selected'});
   activeRecord.data.status='Selected';modalStatus.value='Selected';await render();
   status(modalMessage,'Load marked as Selected. WhatsApp message is ready; review it and press Send in WhatsApp.','success');
   if(waWindow)waWindow.location.href=waUrl;else status(modalMessage,'Load selected, but your browser blocked the WhatsApp pop-up. Allow pop-ups and click the button again to open WhatsApp.','error');
  }catch(e){if(waWindow)waWindow.close();status(modalMessage,'Could not select this load: '+e.message,'error');}
  finally{b.disabled=false;b.textContent='Select Load & Send WhatsApp';}
 });
 $('#modal-delete').addEventListener('click',async()=>{if(!activeRecord)return;if(!confirm('Permanently delete this submission? This cannot be undone.'))return;const b=$('#modal-delete');b.disabled=true;try{await deleteDoc(doc(db,activeRecord.collection,activeRecord.id));await render();closeModal();}catch(e){status(modalMessage,e.message,'error');}finally{b.disabled=false;}});
 $$('[data-tab]').forEach(b=>b.addEventListener('click',()=>{$$('[data-tab]').forEach(x=>x.classList.remove('active'));b.classList.add('active');current=b.dataset.tab;$('#current-title').textContent=labels[current];render();}));
 $('#current-title').textContent=labels[current];render();
}
