const C=window.ASJA_CONFIG||{},$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const sb=C.url&&C.key&&window.supabase?supabase.createClient(C.url,C.key):null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const grade=t=>t>=70?["A","Excellent"]:t>=60?["B","Very Good"]:t>=50?["C","Good"]:t>=45?["D","Fair"]:t>=40?["E","Pass"]:["F","Fail"];
const tot=r=>(+r.ca1||0)+(+r.ca2||0)+(+r.exam||0);
const csvEsc=v=>/[",\n]/.test(v??"")?'"'+String(v).replace(/"/g,'""')+'"':(v??"");
const toCSV=rows=>rows.map(r=>r.map(csvEsc).join(",")).join("\r\n");
function parseCSV(t){const o=[];let r=[],c="",q=false;t=t.replace(/^\uFEFF/,"");for(let i=0;i<t.length;i++){const h=t[i];if(q){if(h=='"'){if(t[i+1]=='"'){c+='"';i++}else q=false}else c+=h}else if(h=='"')q=true;else if(h==","){r.push(c);c=""}else if(h=="\n"||h=="\r"){if(h=="\r"&&t[i+1]=="\n")i++;r.push(c);o.push(r);r=[];c=""}else c+=h}if(c||r.length){r.push(c);o.push(r)}return o.filter(r=>r.some(x=>x.trim()))}
function objs(t){const [h,...b]=parseCSV(t),k=h.map(x=>x.trim().toLowerCase().replace(/\s+/g,"_"));return b.map(r=>Object.fromEntries(k.map((n,i)=>[n,(r[i]??"").trim()])))}
function save(name,text){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+text],{type:"text/csv"}));a.download=name.replace(/\s+/g,"_");a.click()}
const notConnected="The portal is not connected yet. Please contact the school office.";

function tab(n){$$(".tabs button").forEach(b=>b.classList.toggle("on",b.dataset.tab==n));$$(".panel").forEach(p=>p.hidden=p.id!="p-"+n)}
$$(".tabs button").forEach(b=>b.onclick=()=>{tab(b.dataset.tab);history.replaceState(null,"","#"+b.dataset.tab)});
tab(["student","parent","staff"].includes(location.hash.slice(1))?location.hash.slice(1):"student");

$$(".pf[data-who]").forEach(f=>f.onsubmit=async e=>{e.preventDefault();const m=f.querySelector(".msg");if(!sb)return m.textContent=notConnected;
  m.textContent="Checking…";const {data,error}=await sb.rpc("get_results",{adm:f.adm.value,pin_in:f.pin.value.trim(),who:f.dataset.who});
  if(error)return m.textContent="Something went wrong. Please try again.";if(data.error)return m.textContent=data.error;m.textContent="";f.reset();report(data,f.dataset.who)});

function report(d,who){
  $("#login").hidden=true;const el=$("#report");el.hidden=false;
  const keys=[...new Set(d.results.map(r=>r.session+"|"+r.term))].sort();
  el.innerHTML=`<div class="bar"><b>${who=="parent"?"Parent view":"Student view"}</b><span>${keys.length?`<select id="rsel">${keys.map(k=>`<option value="${esc(k)}">${esc(k.replace("|"," · "))}</option>`).join("")}</select>`:""}<button class="link" id="rprint">Print</button><button class="link" id="rout">Sign out</button></span></div><div id="rbody" class="rp"></div>`;
  const draw=()=>{const k=keys.length?$("#rsel").value:"",rows=d.results.filter(r=>r.session+"|"+r.term==k);let sum=0;
    const trs=rows.map(r=>{const t=tot(r),[g,m]=grade(t);sum+=t;return `<tr><td>${esc(r.subject)}</td><td>${r.ca1??"-"}</td><td>${r.ca2??"-"}</td><td>${r.exam??"-"}</td><td><b>${t}</b></td><td>${g}</td><td>${m}</td></tr>`}).join("");
    $("#rbody").innerHTML=`<div class="rp-head"><img src="logo.png" alt=""><div><h2>Abubakar Siddiq Jega Academy</h2><p>Birnin Yari Area, Jega, Kebbi, Nigeria · Student progress report</p></div></div>
    <div class="rp-meta"><div><b>Name:</b> ${esc(d.student.full_name)}</div><div><b>Admission no:</b> ${esc(d.student.admission_no)}</div><div><b>Class:</b> ${esc(d.student.class)}</div><div><b>Period:</b> ${esc(k.replace("|"," · "))||"-"}</div></div>
    ${rows.length?`<div class="tw"><table><tr><th>Subject</th><th>CA 1 (20)</th><th>CA 2 (20)</th><th>Exam (60)</th><th>Total</th><th>Grade</th><th>Remark</th></tr>${trs}</table></div><p class="rp-sum">Total: ${sum} · Average: ${(sum/rows.length).toFixed(1)}%</p><p class="note">A 70–100 · B 60–69 · C 50–59 · D 45–49 · E 40–44 · F below 40</p>`:"<p>No results have been published yet.</p>"}`};
  if(keys.length)$("#rsel").onchange=draw;draw();$("#rprint").onclick=()=>print();$("#rout").onclick=()=>{el.hidden=true;el.innerHTML="";$("#login").hidden=false}}

const stMsg=(t,ok)=>{const m=$("#stmsg");m.textContent=t;m.className="msg"+(ok?" ok":"")};
$("#sf").onsubmit=async e=>{e.preventDefault();const m=e.target.querySelector(".msg");if(!sb)return m.textContent=notConnected;m.textContent="Signing in…";
  const {error}=await sb.auth.signInWithPassword({email:e.target.email.value.trim(),password:e.target.password.value});if(error)return m.textContent="Incorrect email or password.";
  const {data:p}=await sb.from("profiles").select("role,full_name").maybeSingle();if(!p){await sb.auth.signOut();return m.textContent="This account has not been activated as school staff."}
  m.textContent="";e.target.reset();$("#sf").hidden=true;$("#staffApp").hidden=false;$("#who").textContent=(p.full_name||"Staff")+" · "+p.role;$$(".admin-only").forEach(x=>x.hidden=p.role!="admin")};
$("#out").onclick=async()=>{await sb.auth.signOut();$("#staffApp").hidden=true;$("#sf").hidden=false;$("#scores").innerHTML="";stMsg("")};
const sel=()=>({cls:$("#tcls").value.trim(),ses:$("#tses").value.trim(),term:$("#tterm").value,sub:$("#tsub").value.trim()});
async function pupils(cls){const {data,error}=await sb.from("students").select("admission_no,full_name").eq("class",cls).order("full_name");if(error){stMsg(error.message);return null}if(!data.length){stMsg("No students found in class “"+cls+"”.");return null}return data}
async function template(kind){const s=sel();if(!s.cls||!s.ses||!s.sub)return stMsg("Enter the class, session and subject first.");const d=await pupils(s.cls);if(!d)return;
  const cols=kind=="ca"?["ca1","ca2"]:["exam"];save(`${kind=="ca"?"CA":"Exam"}_${s.cls}_${s.sub}_${s.term}.csv`,toCSV([["admission_no","full_name","session","term","subject",...cols],...d.map(p=>[p.admission_no,p.full_name,s.ses,s.term,s.sub,...cols.map(()=>"")])]));stMsg("Template downloaded. Fill in the scores and upload it.",1)}
$("#dca").onclick=()=>template("ca");$("#dex").onclick=()=>template("exam");
$("#up").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;const s=sel(),n=v=>v===""||v==null?null:Number(v);
  const rows=objs(await f.text()).filter(r=>r.admission_no).map(r=>({admission_no:r.admission_no,session:r.session||s.ses,term:r.term||s.term,subject:r.subject||s.sub,ca1:n(r.ca1),ca2:n(r.ca2),exam:n(r.exam)}));
  if(!rows.length)return stMsg("No rows found in the file.");if(rows.some(r=>[r.ca1,r.ca2,r.exam].some(x=>x!==null&&isNaN(x))))return stMsg("Scores must be numbers.");
  const {data,error}=await sb.rpc("save_results",{rows});stMsg(error?"Not saved: "+(error.message.includes("check")?"a score is above its maximum (CA 20, Exam 60).":error.message):`Saved ${data} score row(s).`,!error)};
$("#view").onclick=async()=>{const s=sel();if(!s.cls||!s.ses||!s.sub)return stMsg("Enter the class, session and subject first.");const d=await pupils(s.cls);if(!d)return;
  const {data,error}=await sb.from("results").select("*").eq("session",s.ses).eq("term",s.term).eq("subject",s.sub).in("admission_no",d.map(p=>p.admission_no));if(error)return stMsg(error.message);
  const by=Object.fromEntries(data.map(r=>[r.admission_no,r]));stMsg("");
  $("#scores").innerHTML=`<table><tr><th>Admission no</th><th>Name</th><th>CA 1</th><th>CA 2</th><th>Exam</th><th>Total</th></tr>${d.map(p=>{const r=by[p.admission_no]||{};return `<tr><td>${esc(p.admission_no)}</td><td>${esc(p.full_name)}</td><td>${r.ca1??"-"}</td><td>${r.ca2??"-"}</td><td>${r.exam??"-"}</td><td>${by[p.admission_no]?tot(r):"-"}</td></tr>`}).join("")}</table>`};
$("#dst").onclick=()=>save("Student_list_template.csv",toCSV([["admission_no","full_name","class","gender","pin","parent_pin"],["ASJA/2026/001","Example Name","JSS 1","M","",""]]));
$("#ims").onchange=async e=>{const f=e.target.files[0];e.target.value="";if(!f)return;const rows=objs(await f.text()).filter(r=>r.admission_no&&r.full_name&&r.class);if(!rows.length)return stMsg("No valid rows. Each row needs admission_no, full_name and class.");
  const {data,error}=await sb.rpc("import_students",{rows});if(error)return stMsg(error.message);
  if(data.length)save("PIN_slips.csv",toCSV([["admission_no","full_name","class","student_pin","parent_pin"],...data.map(d=>[d.admission_no,d.full_name,d.class,d.pin,d.parent_pin])]));stMsg(`${rows.length} student(s) saved. ${data.length} new PIN slip(s) downloaded: keep the file safe and give each family its PINs.`,1)};
