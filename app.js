import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, addDoc, collection, query, where, orderBy, getDocs, updateDoc, serverTimestamp, limit } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { firebaseConfig, academySettings } from "./firebase-config.js";

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const configReady = firebaseConfig.apiKey !== "PASTE_API_KEY" && firebaseConfig.appId !== "PASTE_APP_ID";
let app, auth, db, currentUser=null, currentProfile=null, authMode="login", activeTab="overview";
const phoneDigits = v => (v||"").replace(/\D/g,"");

function showStatus(el,msg,isError=false){if(el){el.textContent=msg;el.style.color=isError?"#b04435":"#477b54";}}
function escapeHTML(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function openAuth(mode="login"){authMode=mode;$("#authModal").classList.add("show");$("#authModal").setAttribute("aria-hidden","false");renderAuthMode();}
function closeAuth(){$("#authModal").classList.remove("show");$("#authModal").setAttribute("aria-hidden","true");}
function renderAuthMode(){
  const admin=authMode==="admin", reg=authMode==="register";
  $("#authTitle").textContent=admin?"Admin / Staff Login":reg?"Create Student Account":"Student Login";
  $("#authHint").textContent=admin?"Sign in using an academy staff account.":reg?"Register to access your student portal.":"Sign in to access your student dashboard.";
  $("#authNameWrap").classList.toggle("hidden",!reg);$("#authPhoneWrap").classList.toggle("hidden",!reg);
  $("#authSubmit").textContent=reg?"Create Account":"Login";
  $("#switchAuth").classList.toggle("hidden",admin);
  $("#switchAuth").textContent=reg?"Already registered? Login":"New student? Create an account";
  showStatus($("#authStatus"),"");
}
$$("[data-open-auth]").forEach(b=>b.addEventListener("click",()=>openAuth(b.dataset.openAuth)));
$("#closeModal").addEventListener("click",closeAuth);
$("#authModal").addEventListener("click",e=>{if(e.target===$("#authModal"))closeAuth();});
$("#switchAuth").addEventListener("click",()=>openAuth(authMode==="register"?"login":"register"));
$("#hamb").addEventListener("click",()=>$("#nav").classList.toggle("open"));
$$('#nav a').forEach(a=>a.addEventListener("click",()=>$("#nav").classList.remove("open")));
$("#year").textContent=new Date().getFullYear();
$("#langBtn").addEventListener("click",()=>{
  const kn=$("#langBtn").textContent==="ಕನ್ನಡ";$("#langBtn").textContent=kn?"English":"ಕನ್ನಡ";
  $$("[data-en]").forEach(el=>el.innerHTML=kn?el.dataset.kn:el.dataset.en);
});
if(academySettings.appUrl)$("#appLink").href=academySettings.appUrl;
if(academySettings.youtubeUrl)$$('a[href*="youtube.com"]').forEach(a=>a.href=academySettings.youtubeUrl);

if(configReady){
  app=initializeApp(firebaseConfig);auth=getAuth(app);db=getFirestore(app);
  onAuthStateChanged(auth,async user=>{
    currentUser=user;
    if(user){await loadProfile();closeAuth();openDashboard();}
    else{currentProfile=null;$("#dashboard").classList.add("hidden");}
  });
}else{
  $("#admissionStatus").textContent="Website preview mode: add your Firebase web configuration to enable secure online submissions and student accounts.";
}

$("#authForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!configReady){showStatus($("#authStatus"),"Firebase is not configured yet. Follow SETUP-GUIDE.txt.",true);return;}
  const f=new FormData(e.target),email=f.get("email").trim(),password=f.get("password");
  try{
    if(authMode==="register"){
      const cred=await createUserWithEmailAndPassword(auth,email,password);
      await setDoc(doc(db,"users",cred.user.uid),{name:f.get("name").trim(),email,phone:f.get("phone").trim(),role:"student",createdAt:serverTimestamp(),course:""});
    }else{
      const cred=await signInWithEmailAndPassword(auth,email,password);
      const snap=await getDoc(doc(db,"users",cred.user.uid));
      if(authMode==="admin"&&(!snap.exists()||!["admin","staff"].includes(snap.data().role))){await signOut(auth);throw new Error("This account is not assigned an admin or staff role.");}
    }
    e.target.reset();
  }catch(err){showStatus($("#authStatus"),err.message||"Unable to sign in.",true);}
});

async function loadProfile(){
  const snap=await getDoc(doc(db,"users",currentUser.uid));
  currentProfile=snap.exists()?snap.data():{email:currentUser.email,role:"student",name:"Student"};
}
function openDashboard(){
  $("#dashboard").classList.remove("hidden");$("#dashUser").textContent=currentProfile?.name||currentUser.email;
  const isAdmin=["admin","staff"].includes(currentProfile?.role);
  $$(".admin-only").forEach(el=>el.classList.toggle("hidden",!isAdmin));
  setDashTab("overview");
}
$("#logoutBtn").addEventListener("click",async()=>{if(auth)await signOut(auth);});
$$(".dash-tab").forEach(b=>b.addEventListener("click",()=>setDashTab(b.dataset.tab)));
async function setDashTab(tab){
  activeTab=tab;$$(".dash-tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
  const panel=$("#dashPanel");panel.innerHTML='<p class="dash-empty">Loading…</p>';
  if(!currentUser||!db)return;
  const admin=["admin","staff"].includes(currentProfile?.role);
  try{
    if(tab==="overview"){
      panel.innerHTML=`<h2>Welcome, ${escapeHTML(currentProfile?.name||"Student")}</h2><p class="muted">Swarajya IAS Academy student services.</p><div class="dash-cards"><div class="dash-stat"><small>YOUR COURSE</small><b>${escapeHTML(currentProfile?.course||"Not assigned")}</b></div><div class="dash-stat"><small>ACCOUNT TYPE</small><b>${escapeHTML(currentProfile?.role||"student")}</b></div><div class="dash-stat"><small>REGISTERED EMAIL</small><b style="font:600 11px 'DM Sans'">${escapeHTML(currentUser.email||"—")}</b></div></div><div class="dash-box"><h3>Quick information</h3><p class="dash-empty">Use the menu to view academy notices, attendance and fee information. Contact the academy if your course details are missing.</p></div>`;
    }else if(tab==="notices"){
      const snap=await getDocs(query(collection(db,"notices"),orderBy("createdAt","desc"),limit(30)));
      panel.innerHTML=`<h2>Academy Notices</h2>${snap.empty?'<p class="dash-empty">No notices published yet.</p>':snap.docs.map(d=>{const n=d.data();return `<div class="dash-box"><span class="pill">${escapeHTML(n.category||"NOTICE")}</span><h3>${escapeHTML(n.title)}</h3><p class="dash-empty">${escapeHTML(n.body)}</p></div>`}).join("")}`;
    }else if(tab==="attendance"){
      const snap=await getDocs(query(collection(db,"attendance"),where("studentUid","==",currentUser.uid),limit(100)));
      panel.innerHTML=`<h2>Attendance</h2>${snap.empty?'<p class="dash-empty">Attendance records have not been added yet. Please contact academy administration.</p>':`<table class="data-table"><thead><tr><th>Date</th><th>Class / Subject</th><th>Status</th></tr></thead><tbody>${snap.docs.map(d=>{const a=d.data();return `<tr><td>${escapeHTML(a.date||"—")}</td><td>${escapeHTML(a.subject||"—")}</td><td>${escapeHTML(a.status||"—")}</td></tr>`}).join("")}</tbody></table>`}`;
    }else if(tab==="fees"){
      const snap=await getDocs(query(collection(db,"fees"),where("studentUid","==",currentUser.uid),limit(50)));
      panel.innerHTML=`<h2>Fee Information</h2>${snap.empty?'<p class="dash-empty">No fee record found. Contact the academy office for your current fee details.</p>':`<table class="data-table"><thead><tr><th>Course</th><th>Total</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>${snap.docs.map(d=>{const f=d.data();return `<tr><td>${escapeHTML(f.course||"—")}</td><td>₹${escapeHTML(f.total||0)}</td><td>₹${escapeHTML(f.paid||0)}</td><td>₹${escapeHTML(f.balance??((Number(f.total)||0)-(Number(f.paid)||0)))}</td><td>${escapeHTML(f.status||"Pending")}</td></tr>`}).join("")}</tbody></table>`}<p class="dash-empty">Online payment gateway is not connected. Pay only through academy-verified payment details.</p>`;
    }else if(tab==="admissions"&&admin){
      const snap=await getDocs(query(collection(db,"admissions"),orderBy("createdAt","desc"),limit(100)));
      panel.innerHTML=`<h2>Admission Enquiries</h2>${snap.empty?'<p class="dash-empty">No enquiries received.</p>':`<table class="data-table"><thead><tr><th>Name / Contact</th><th>Place</th><th>Course</th><th>Status</th><th>Action</th></tr></thead><tbody>${snap.docs.map(d=>{const a=d.data();return `<tr><td>${escapeHTML(a.name)}<br>${escapeHTML(a.phone)}</td><td>${escapeHTML(a.place)}</td><td>${escapeHTML(a.course)}</td><td>${escapeHTML(a.status||"New")}</td><td><button class="btn btn-small" data-status="${d.id}">Mark Contacted</button></td></tr>`}).join("")}</tbody></table>`}`;
      $$("[data-status]").forEach(b=>b.addEventListener("click",async()=>{await updateDoc(doc(db,"admissions",b.dataset.status),{status:"Contacted"});setDashTab("admissions");}));
    }else if(tab==="manage"&&admin){
      panel.innerHTML=`<h2>Manage Notices</h2><div class="dash-box"><h3>Publish an announcement</h3><form id="noticeForm"><input name="title" placeholder="Notice title" required><textarea name="body" placeholder="Notice details" required rows="4"></textarea><select name="category"><option>Academy</option><option>Class Schedule</option><option>Exam Update</option><option>Test</option><option>Admission</option></select><button class="btn" type="submit">Publish Notice</button><p class="form-status" id="noticeStatus"></p></form></div>`;
      $("#noticeForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.target);try{await addDoc(collection(db,"notices"),{title:f.get("title"),body:f.get("body"),category:f.get("category"),createdAt:serverTimestamp(),createdBy:currentUser.uid});showStatus($("#noticeStatus"),"Notice published.");e.target.reset();}catch(err){showStatus($("#noticeStatus"),err.message,true);}});
    }else if(tab==="students"&&admin){
      const snap=await getDocs(query(collection(db,"users"),limit(100)));
      panel.innerHTML=`<h2>Student Accounts</h2>${snap.empty?'<p class="dash-empty">No student accounts yet.</p>':`<table class="data-table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Course</th></tr></thead><tbody>${snap.docs.map(d=>{const u=d.data();return `<tr><td>${escapeHTML(u.name||"—")}</td><td>${escapeHTML(u.email||"—")}</td><td>${escapeHTML(u.phone||"—")}</td><td>${escapeHTML(u.role||"student")}</td><td>${escapeHTML(u.course||"—")}</td></tr>`}).join("")}</tbody></table>`}`;
    }
  }catch(err){panel.innerHTML=`<h2>Unable to load this section</h2><p class="dash-empty">${escapeHTML(err.message)}</p>`;}
}

$("#admissionForm").addEventListener("submit",async e=>{
  e.preventDefault();const f=new FormData(e.target);
  const record={name:f.get("name").trim(),place:f.get("place").trim(),phone:f.get("phone").trim(),email:f.get("email").trim(),course:f.get("course"),medium:f.get("medium"),message:f.get("message").trim(),status:"New",createdAt:serverTimestamp()};
  const msg=`Hello Swarajya IAS Academy,%0AAdmission enquiry:%0AName: ${encodeURIComponent(record.name)}%0APlace: ${encodeURIComponent(record.place)}%0APhone: ${encodeURIComponent(record.phone)}%0ACourse: ${encodeURIComponent(record.course)}%0AMedium: ${encodeURIComponent(record.medium)}`;
  if(configReady){
    try{await addDoc(collection(db,"admissions"),record);showStatus($("#admissionStatus"),"Thank you! Your enquiry has been submitted successfully. The academy team will contact you.");e.target.reset();}
    catch(err){showStatus($("#admissionStatus"),"Could not save enquiry. Please use WhatsApp or call the academy. "+err.message,true);}
  }else{showStatus($("#admissionStatus"),"Firebase setup is pending. Your WhatsApp enquiry is ready to send.");}
  window.open(`https://wa.me/${academySettings.whatsappNumber}?text=${msg}`,"_blank","noopener");
});

function showDashboardForDemo(){}
