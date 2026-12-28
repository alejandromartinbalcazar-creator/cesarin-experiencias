import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getFirestore,collection,query,where,orderBy,documentId,startAfter,limit,getDocsFromServer,getCountFromServer,Timestamp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
const ADMIN="alejandromartinbalcazar@gmail.com",DAY=86400000,OFFSET=18000000,PAGE_SIZE=1000;
const $=id=>document.getElementById(id),nf=new Intl.NumberFormat("es-PE"),df=new Intl.DateTimeFormat("es-PE",{day:"2-digit",month:"short",timeZone:"UTC"}),dateKey=t=>Math.floor((t-OFFSET)/DAY)*DAY;
let auth,db,days=7,generation=0,authorized=false;
const val=(id,n)=>$(id).textContent=typeof n==="number"?nf.format(n):n;
const percent=(a,b)=>b?nf.format(Math.round(a/b*100))+"%":"—";
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function status(text,error=false){$("status").textContent=text;$("status").classList.toggle("error",error);$("status").hidden=!text}
const labels=["Dulces Cesarín","Sigue intentando","Café para llevar","Dulces Cesarín","Cupón de descuento (20% / 25%)","Tamal"];
function distribution(el,items,total){el.replaceChildren();for(const [label,n] of items){const row=node("div",undefined,"distrow"),track=node("div",undefined,"track"),bar=node("i");bar.style.width=(total?n/total*100:0)+"%";track.append(bar);row.append(node("span",label),node("b",nf.format(n)),track);el.append(row)}}
function renderFunnel(events){
 const byDay=new Map();
 for(const record of events){const d=record.data(),suffix="_"+d.day+"_"+d.event;
  if(typeof record.id!=="string"||!record.id.endsWith(suffix))continue;
  const key=record.id.slice(0,-suffix.length)+"_"+d.day;
  if(!byDay.has(key))byDay.set(key,new Set());byDay.get(key).add(d.event);}
 const cohort=[...byDay.values()].filter(set=>set.has("journey_start"));
 const base=cohort.length;val("funnelTotal",base);$("funnelEmpty").hidden=base>0;$("funnelData").hidden=base===0;$("funnelStages").replaceChildren();
 const has=(set,e)=>set.has(e),count=(test)=>cohort.filter(test).length;
 val("fReview",count(s=>has(s,"review_click")));val("fReturn",count(s=>has(s,"review_click")&&has(s,"review_return")));
 val("fManual",count(s=>has(s,"review_click")&&has(s,"review_continue")));
 val("fSkip",count(s=>has(s,"review_skip")));val("fDrop",count(s=>!has(s,"wheel_view")));
 const stages=[
 ["Inicio del recorrido",()=>true],
 ["Abrieron Maps o eligieron continuar",s=>has(s,"review_click")||has(s,"review_skip")],
 ["Llegaron a la ruleta",s=>has(s,"wheel_view")],
 ["Realizaron un giro",s=>has(s,"wheel_play")],
 ["Vieron el resultado",s=>has(s,"wheel_result")],
 ["Pulsaron continuar al Club",s=>has(s,"wheel_next")],
 ["Entraron al Club desde la ruleta",s=>has(s,"club_from_wheel")],
 ["Iniciaron acceso con Google",s=>has(s,"club_google")],
 ["Se registraron en el Club",s=>has(s,"club_registration")]
 ];
 let remaining=cohort,previous=base;
 for(const [index,[title,test]] of stages.entries()){remaining=remaining.filter(test);const n=remaining.length,row=node("div",undefined,"funnel-row"),bar=node("div",undefined,"funnel-track"),fill=node("i");
 fill.style.width=(base?n/base*100:0)+"%";bar.append(fill);row.append(node("span",title),node("b",nf.format(n)+" · "+(base?percent(n,base):"—")),bar);
 if(index>0)row.append(node("small",previous?"Conversión desde etapa anterior: "+percent(n,previous)+" · "+nf.format(previous-n)+" no avanzaron":"Sin actividad en la etapa anterior"));
 $("funnelStages").append(row);previous=n;}
}
function render(events,members,visits,claims,lifetime,start,end){
 renderFunnel(events);
 const counts={},prizes=Array(6).fill(0),clubPrizes={1:0,5:0,10:0},rows=new Map;
 for(let d=start;d<=end;d+=DAY)rows.set(d,{day:d,review:0,spin:0,members:0,visits:0,claims:0});
 for(const record of events){const d=record.data(),row=rows.get(d.day);if(!row)continue;counts[d.event]=(counts[d.event]||0)+1;
  if(d.event==="review_click")row.review++;if(d.event==="wheel_play"){row.spin++;if(Number.isInteger(d.prize)&&d.prize>=0&&d.prize<6)prizes[d.prize]++}}
 const cnt=k=>counts[k]||0,refer=members.filter(m=>!!m.data().invitedBy).length;
 for(const [records,key] of [[members,"members"],[visits,"visits"],[claims,"claims"]])for(const r of records){const d=r.data(),day=dateKey(d.createdAt.toMillis()),row=rows.get(day);if(row)row[key]++;if(key==="claims"&&Object.hasOwn(clubPrizes,d.reward))clubPrizes[d.reward]++}
 const values={kReview:cnt("review_click"),kSpin:cnt("wheel_play"),kMembers:members.length,kVisits:visits.length,homeViews:cnt("home_view"),reviewClicks:cnt("review_click"),reviewRate:percent(cnt("review_click"),cnt("home_view")),wheelViews:cnt("wheel_view"),wheelPlays:cnt("wheel_play"),wheelWins:prizes.reduce((a,b)=>a+b,0)-prizes[1],wheelRate:percent(cnt("wheel_play"),cnt("wheel_view")),clubViews:cnt("club_view"),inviteViews:cnt("invite_view"),inviteShares:cnt("invite_share")+cnt("invite_copy"),clubGoogle:cnt("club_google"),referred:refer,visits:visits.length,claims:claims.length,lifetime};
 for(const [k,v] of Object.entries(values))val(k,v);
 distribution($("prizes"),[[labels[0],prizes[0]+prizes[3]],[labels[2],prizes[2]],[labels[5],prizes[5]],[labels[4],prizes[4]],[labels[1],prizes[1]]],cnt("wheel_play"));
 distribution($("clubPrizes"),[["1 amigo · Tamal",clubPrizes[1]],["5 amigos · Desayuno / combo",clubPrizes[5]],["10 amigos · Combo",clubPrizes[10]]],claims.length);
 const list=[...rows.values()],scale=Math.max(1,...list.flatMap(r=>[r.review,r.spin,r.visits]));
 $("bars").replaceChildren();$("daily").replaceChildren();
 for(const r of list){const group=node("div",undefined,"day"),bars=node("div",undefined,"daybars");
  for(const [k,cls] of [["review","review"],["spin","wheel"],["visits","visit"]]){const b=node("i",undefined,"bar "+cls);b.style.height=(r[k]/scale*100)+"%";b.title=df.format(r.day)+": "+r[k];bars.append(b)}
  group.append(bars,node("small",df.format(r.day)));$("bars").append(group);}
 for(const r of list.reverse()){const tr=node("tr");for(const v of [df.format(r.day),r.review,r.spin,r.members,r.visits,r.claims])tr.append(node("td",typeof v==="number"?nf.format(v):v));$("daily").append(tr)}
}
async function load(){
 if(!authorized)return;const request=++generation,end=dateKey(Date.now()),start=end-(days-1)*DAY;
 $("dateLabel").textContent=df.format(start)+" – "+df.format(end)+" · Hora de Perú";$("data").hidden=true;status("Cargando datos…");$("refresh").disabled=true;
 const from=Timestamp.fromMillis(start+OFFSET),to=Timestamp.fromMillis(end+DAY+OFFSET);
 const read=async(name)=>{
  const records=[];let cursor=null;
  const filters=[where("createdAt",">=",from),where("createdAt","<",to),orderBy("createdAt"),orderBy(documentId())];
  while(request===generation&&authorized){
   const snap=await getDocsFromServer(query(collection(db,name),...filters,...(cursor?[startAfter(cursor)]:[]),limit(PAGE_SIZE)));
   records.push(...snap.docs);
   if(snap.size<PAGE_SIZE)return records;
   cursor=snap.docs[snap.docs.length-1];
  }
  return records;
 };
 try{const [events,members,visits,claims,total]=await Promise.all([read("experienceEvents"),read("clubMembers"),read("clubVisits"),read("clubClaims"),getCountFromServer(collection(db,"clubMembers"))]);if(request!==generation||!authorized)return;render(events,members,visits,claims,total.data().count,start,end);$("data").hidden=false;status(events.length?"":"Todavía no hay actividad web registrada en este período. Verifica que el acceso anónimo esté habilitado; los datos del Club sí pueden aparecer.");
 }catch(e){if(request!==generation)return;status(e.code==="permission-denied"?"No hay permiso para consultar las métricas. Revisa que las reglas de Firestore estén publicadas.":e.message||"No se pudo cargar el panel.",true)}
 finally{if(request===generation)$("refresh").disabled=false}
}
for(const b of document.querySelectorAll("[data-days]"))b.onclick=()=>{days=Number(b.dataset.days);for(const other of document.querySelectorAll("[data-days]")){other.classList.toggle("active",other===b);other.setAttribute("aria-pressed",String(other===b))}load()};
$("refresh").onclick=load;$("logout").onclick=()=>signOut(auth);
try{const res=await fetch("/__/firebase/init.json",{cache:"no-store"});if(!res.ok)throw Error("No se pudo cargar Firebase.");const app=initializeApp(await res.json());auth=getAuth(app);db=getFirestore(app);
 $("login").disabled=false;$("login").onclick=async()=>{try{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:"select_account"});await signInWithPopup(auth,p)}catch(e){$("gateMessage").textContent="No se pudo iniciar sesión. Intenta nuevamente."}};
 onAuthStateChanged(auth,async user=>{const g=++generation;authorized=false;$("dashboard").hidden=true;$("data").hidden=true;$("gate").hidden=false;$("logout").hidden=!user;
  if(!user){$("gateMessage").textContent="Accede con tu cuenta autorizada de Google." ;return;}
  if(user.emailVerified&&user.email===ADMIN){try{const token=await user.getIdTokenResult();if(g!==generation)return;if(token.signInProvider==="google.com"){authorized=true;$("gate").hidden=true;$("dashboard").hidden=false;load();return}}catch{}}
  if(g===generation)$("gateMessage").textContent="Esta cuenta no tiene acceso al panel. Selecciona la cuenta autorizada.";});
}catch(e){$("gateMessage").textContent="No pudimos conectar con Firebase. Recarga la página."}

