// Load telemetry separately so a failure cannot block the Club.
function queueMetric(event,prize=-1){try{const day=Math.floor((Date.now()-18000000)/86400000)*86400000;localStorage.setItem("cesarin-metric-outbox:"+day+":"+event,String(prize));}catch{}}
const track=(event,prize=-1)=>{queueMetric(event,prize);void import("./analytics.js").then(m=>m.track(event,prize)).catch(()=>{});};
import {createOnboarding,hasSeenOnboarding,rememberOnboarding,hasSeenBrowserOnboarding,rememberBrowserOnboarding} from "./onboarding.js?v=4";
import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getFirestore,doc,getDoc,updateDoc,runTransaction,serverTimestamp,onSnapshot} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const $=id=>document.getElementById(id);
const screens=["loading","welcome","profile","dashboard","guest","invitationReady","invitationDone","qrScreen","staffScreen"];
let auth,db,current=null,profile=null,membership=null,stats=null,unsubscribe=null,guestUnsubscribe=null,editing=false,staffReady=false,authGeneration=0,currentScreen="loading",qrMode="",qrReturn="dashboard";
const params=new URLSearchParams(location.search);
const invite=(params.get("ref")||"").toUpperCase().trim();
const shownName=(params.get("amigo")||"").trim().slice(0,40);
if(invite&&shownName){try{sessionStorage.setItem("cesarin-invite-name-"+invite,shownName)}catch{}}
function invitationName(code){try{return (sessionStorage.getItem("cesarin-invite-name-"+code)||"").slice(0,40)}catch{return ""}}
function guestCopy(code){const name=invitationName(code),person=name||"quien te invitó";
  $("guestIntro").textContent=name?name+" te invitó a conocer Cesarín. Con tu visita, le ayudarás a conseguir sus recompensas.":"Conoce Cesarín y ayuda a quien te invitó a conseguir sus recompensas.";
  $("readyIntro").textContent="Visita Cesarín y ayuda a "+person+" a acercarse a sus recompensas.";
  $("doneIntro").textContent="Gracias por venir a Cesarín. Tu visita ya cuenta para "+person+".";
}
const staffMode=params.get("staff");
const targetUid=params.get("uid")||"";
const targetReward=Number(params.get("reward"));
const isUid=v=>/^[A-Za-z0-9_-]{1,128}$/.test(v);
const isCode=v=>/^[A-Z2-9]{8}$/.test(v);
const isStaffMode=staffMode==="visit"||staffMode==="claim";
if(!isStaffMode){track("club_view");if(isCode(invite))track("invite_view");if(params.get("from")==="ruleta")track("club_from_wheel");}
const ref=(collection,id)=>doc(db,collection,id);
const base=()=>location.origin+"/club.html";
const display=(id)=>{currentScreen=id;for(const name of screens)$(name).hidden=name!==id;window.scrollTo({top:0,behavior:"instant"});if(id==="dashboard"||id==="welcome")maybeWelcome();else onboarding.dismiss();if(id==="dashboard")void maybeCelebrate();else closeCelebration();};
const onboarding=createOnboarding($("clubOnboarding"),{onFinish:(reason)=>{
  rememberBrowserOnboarding();
  if(current&&profile?.onboardingSeen===false)void completeWelcome(current.uid);
  // The final explicit click may start Google sign-in; skipping never opens a popup.
  if(currentScreen==="dashboard")void maybeCelebrate();
  if(reason==="start"&&currentScreen==="welcome"&&!current&&auth&&!$("googleLogin").disabled){track("club_google");void login();}
}});
async function completeWelcome(uid){
  rememberOnboarding(uid);
  try{await updateDoc(ref("clubProfiles",uid),{onboardingSeen:true});if(current?.uid===uid&&profile)profile.onboardingSeen=true;}catch{/* local fallback; retry on a later Club visit */}
}
function maybeWelcome(){
  if(isStaffMode)return;
  // Normal unauthenticated visitors should learn the Club before being asked to sign in.
  if(currentScreen==="welcome"&&!current){
    if(!hasSeenBrowserOnboarding()&&!onboarding.isOpen())onboarding.open();
    return;
  }
  // Keep the invitation/QR journey separate. On a real dashboard, honor saved account state.
  if(currentScreen!=="dashboard"||!current||!profile)return;
  if(profile.onboardingSeen!==false){rememberBrowserOnboarding();return;}
  if(hasSeenOnboarding(current.uid)||hasSeenBrowserOnboarding()){rememberBrowserOnboarding();void completeWelcome(current.uid);return;}
  if(!onboarding.isOpen())onboarding.open();
}
$("replayOnboarding").onclick=$("replayWelcomeOnboarding").onclick=()=>{if(!$("rewardCelebration").open)onboarding.open();};
function message(text,type=""){const el=$("club-status");el.textContent=text;el.hidden=!text;el.className="status"+(type?" "+type:"");}
function describe(error){const code=error?.code||"";if(code.includes("popup-closed"))return "Cerraste la ventana de Google. Intenta otra vez.";if(code.includes("unauthorized-domain"))return "Este dominio todavía no está autorizado en Firebase Authentication.";if(code.includes("operation-not-allowed"))return "El acceso con Google aún no está habilitado.";if(code.includes("permission-denied"))return "No hay permiso para esta operación. Verifica el acceso autorizado y las reglas del Club.";if(code.includes("unavailable"))return "No pudimos conectar. Intenta nuevamente.";return error?.message||"Ocurrió un error. Intenta otra vez."}
function stopListeners(){unsubscribe?.();guestUnsubscribe?.();unsubscribe=null;guestUnsubscribe=null}
function randomCode(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",values=crypto.getRandomValues(new Uint8Array(8));return [...values].map(v=>alphabet[v%alphabet.length]).join("")}
async function login(){message("");const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});try{await signInWithPopup(auth,provider)}catch(e){message(describe(e),"error")}}
async function loadProfile(user,generation){
  display("loading");const [p,m]=await Promise.all([getDoc(ref("clubProfiles",user.uid)),getDoc(ref("clubMembers",user.uid))]);if(generation!==authGeneration)return;
  if(!p.exists()&&!m.exists()){
    profile=null;membership=null;editing=false;$("profileForm").querySelector("button").textContent="Crear mi cuenta";
    $("name").value=(user.displayName||"").slice(0,60);$("phone").value="";$("marketing").checked=false;display("profile");
    if(invite&&!isCode(invite))message("El código de invitación no es válido. Aún puedes unirte al Club sin él.","error");
    return;
  }
  if(!p.exists()||!m.exists())throw Error("Tu cuenta está incompleta. Contacta con el personal.");
  profile=p.data();membership=m.data();editing=false;guestCopy(membership.invitationCode||invite);
  const visit=membership.invitedBy?await getDoc(ref("clubVisits",user.uid)):null;
  if(generation!==authGeneration)return;
  display(visit&&!visit.exists()?"invitationReady":"dashboard");
  if(isCode(invite)&&invite!==membership.invitationCode)message("Las invitaciones solo son válidas al crear una cuenta nueva.");
  listenDashboard(user.uid);
}
const milestones=[1,5,10];
const oldFive=stat=>stat.count>=5&&stat.planVersion!==2;
function rewardName(threshold,stat){return threshold===1?"Tamal":threshold===5&&!oldFive(stat)?"Desayuno Maleño":"Combo Cesarín"}
// A separate immutable marker is reserved transactionally before showing, so another
// device/tab cannot show the same reward. It does not grant or consume the reward.
let celebrationBusy=false,celebrationKnown=new Set(),celebrationPending=null;
const celebration=$("rewardCelebration");
function closeCelebration(){if(celebration.open)celebration.close();}
function canCelebrate(){return !isStaffMode&&current&&currentScreen==="dashboard"&&stats&&!onboarding.isOpen()&&!celebration.open&&document.visibilityState==="visible";}
function showCelebration(items){
  const products=$("celebrationProducts");products.replaceChildren();products.classList.toggle("multiple",items.length>1);
  $("celebrationTitle").textContent=items.length>1?"¡Recompensas desbloqueadas!":"¡Recompensa desbloqueada!";
  $("celebrationDescription").textContent=items.length>1?"Disponibles para canjear en Cesarín.":"Disponible para canjear en Cesarín.";
  for(const item of items){
    const row=document.createElement("div"),photo=document.createElement("span"),name=document.createElement("strong");
    row.className="celebration-product";photo.className="reward-photo "+item.photo;photo.setAttribute("aria-hidden","true");name.textContent=item.name;row.append(photo,name);products.append(row);
  }
  const confetti=celebration.querySelector(".reward-confetti");confetti.replaceChildren();
  for(let i=0;i<24;i++){const part=document.createElement("i");for(const [key,value] of Object.entries({x:((i*37)%100)+"%",w:(4+i%5)+"px",c:["#d99b36","#f0c669","#668c55","#e8ad58"][i%4],delay:(i%6)*.045+"s",drift:((i%2?1:-1)*(14+i%20))+"px"}))part.style.setProperty("--"+key,value);confetti.append(part);}
  celebration.showModal();$("celebrationDone").focus({preventScroll:true});
}
async function maybeCelebrate(){
  if(!canCelebrate()||celebrationBusy)return;
  const uid=current.uid,generation=authGeneration;
  if(celebrationPending?.uid===uid){
    const items=celebrationPending.items.filter(i=>stats.count>=i.threshold&&!stats["redeemed"+i.threshold]);celebrationPending=null;
    if(items.length){showCelebration(items);return;}
  }
  const candidates=milestones.filter(t=>stats.count>=t&&!stats["redeemed"+t]&&!celebrationKnown.has(t));
  if(!candidates.length)return;
  celebrationBusy=true;
  try{
    const result=await runTransaction(db,async tx=>{
      const live=await tx.get(ref("clubStats",uid));if(!live.exists())return {items:[],seen:[]};
      const stat=live.data(),eligible=candidates.filter(t=>stat.count>=t&&!stat["redeemed"+t]);
      const markers=eligible.map(t=>doc(db,"clubCelebrations",uid,"milestones",String(t)));
      const prior=await Promise.all(markers.map(marker=>tx.get(marker)));const items=[];
      if(!canCelebrate()||current.uid!==uid||authGeneration!==generation)return {items:[],seen:[]};
      eligible.forEach((t,i)=>{if(!prior[i].exists()){
        tx.set(markers[i],{reward:t,createdAt:serverTimestamp()});
        items.push({threshold:t,name:rewardName(t,stat),photo:t===1?"tamal":t===5&&!oldFive(stat)?"breakfast":"combo"});
      }});
      return {items,seen:eligible};
    });
    if(generation!==authGeneration||current?.uid!==uid){queueMicrotask(()=>void maybeCelebrate());return;}
    for(const t of result.seen)celebrationKnown.add(t);
    if(result.items.length){celebrationPending={uid,items:result.items};}
  }catch(e){console.warn("Club celebration temporarily unavailable",e.code||e.message);}
  finally{celebrationBusy=false;}
  if(generation===authGeneration&&celebrationPending?.uid===uid&&canCelebrate())void maybeCelebrate();
}
$("celebrationDone").onclick=$("celebrationClose").onclick=closeCelebration;
celebration.addEventListener("close",()=>{if(canCelebrate())void maybeCelebrate();});
window.addEventListener("online",()=>void maybeCelebrate());
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void maybeCelebrate();});
function listenDashboard(uid){
  stopListeners();$("welcomeName").textContent="¡Hola, "+(profile.name.trim().split(/\s+/)[0]||"amigo")+"!";
  $("goalTitle").textContent="¡Invita a tus amigos!";$("nextGoal").textContent="Cargando tu progreso…";$("goalProgress").hidden=true;$("progressBar").style.width="0%";
  for(const t of milestones){$("claim"+t).hidden=true;$("claim"+t).disabled=true;$("locked"+t).hidden=true;$("state"+t).hidden=false;$("state"+t).textContent="Cargando…";$("state"+t).className="reward-state";$("rewardRow"+t).classList.remove("is-next","is-available");}
  $("legacyRewardNote").hidden=true;
  unsubscribe=onSnapshot(ref("clubStats",uid),snapshot=>{if(!snapshot.exists()){message("No pudimos cargar tu progreso.","error");return;}const next=snapshot.data();
    stats=next;renderStats();if(!snapshot.metadata.fromCache)void maybeCelebrate();},e=>message(describe(e),"error"));
  $("guestCard").hidden=!membership.invitedBy;
  if(membership.invitedBy){
    $("guestStatus").textContent="Esperando validación de tu primera compra.";$("guestQR").hidden=false;
    guestUnsubscribe=onSnapshot(ref("clubVisits",uid),snapshot=>{
      const validated=snapshot.exists();
      $("guestStatus").textContent=validated?"¡Tu visita ya fue validada!":"Muestra el QR al personal después de pagar tu primera compra.";
      $("guestQR").hidden=validated;
      if(validated&&(currentScreen==="invitationReady"||(currentScreen==="qrScreen"&&qrMode==="visit"))){display("invitationDone");message("");}
    },e=>message(describe(e),"error"));
  }
}
function renderStats(){
  const n=stats.count,goal=milestones.find(t=>n<t),legacy=oldFive(stats);
  $("rewardName5").textContent=rewardName(5,stats);$("photo5").className="reward-photo "+(legacy?"combo":"breakfast");
  $("legacyRewardNote").hidden=!legacy;
  const gap=goal?goal-n:0;
  $("goalTitle").textContent=n===0?"¡Invita a un amigo!":goal?(gap===1?"¡Invita a un amigo más!":"¡Invita a "+gap+" amigos más!"):"¡Completaste todas las metas!";
  const goalProduct=goal===5?"un desayuno maleño":goal===10?"un Combo Cesarín":"un tamal";
  $("nextGoal").textContent=n===0?"Si viene y compra, desbloqueas un tamal.":goal?"Cuando "+(gap===1?"compre":"compren")+", desbloqueas "+goalProduct+".":"Tus amigos aún pueden recibir su café de bienvenida.";
  $("goalProgress").hidden=!goal||n===0;
  if(goal){$("progressLabel").textContent=n+" de "+goal+" compras validadas";$("progressTrack").setAttribute("aria-valuemax",goal);$("progressTrack").setAttribute("aria-valuenow",n);$("progressBar").style.width=(n/goal*100)+"%";}
  const anyAvailable=milestones.some(t=>n>=t&&stats["redeemed"+t]!==true);
  for(const t of milestones){
    const button=$("claim"+t),locked=$("locked"+t),status=$("state"+t),row=$("rewardRow"+t);
    const redeemed=stats["redeemed"+t]===true,available=n>=t&&!redeemed;
    button.hidden=!available;button.disabled=!available;button.classList.toggle("available",available);
    button.setAttribute("aria-label","Canjear "+rewardName(t,stats));
    locked.hidden=available||redeemed;
    status.hidden=!available&&!redeemed;status.textContent=redeemed?"✓ Canjeado":available?"Disponible":"";
    status.className="reward-state"+(available?" available":redeemed?" redeemed":"");
    row.classList.toggle("is-next",!anyAvailable&&goal===t);row.classList.toggle("is-available",available);
  }
}
function inviteUrl(){return base()+"?ref="+encodeURIComponent(profile.inviteCode)+"&amigo="+encodeURIComponent(profile.name.trim().split(/\s+/)[0])}
async function saveProfile(event){
  event.preventDefault();if(!current)return;const button=event.submitter||$("profileForm").querySelector("button");button.disabled=true;message("");
  const name=$("name").value.trim(),phone=$("phone").value.trim(),marketing=$("marketing").checked;
  if(name.length<2||name.length>60||!/^9[0-9]{8}$/.test(phone)){message("Escribe un nombre válido y un celular peruano de 9 dígitos que empiece con 9.","error");button.disabled=false;return;}
  try{
    if(editing){await updateDoc(ref("clubProfiles",current.uid),{name,phone,marketing});profile={...profile,name,phone,marketing};editing=false;display("dashboard");listenDashboard(current.uid);message("Datos actualizados.","success");return;}
    const uid=current.uid;
    let registered=false;
    for(let attempt=0;attempt<4&&!registered;attempt++){
      const code=randomCode();
      try{
        await runTransaction(db,async tx=>{
          const profileRef=ref("clubProfiles",uid),memberRef=ref("clubMembers",uid),statsRef=ref("clubStats",uid),codeRef=ref("clubCodes",code);
          const [existing,member,ownCode]=await Promise.all([tx.get(profileRef),tx.get(memberRef),tx.get(codeRef)]);
          if(existing.exists()||member.exists())throw Error("already-registered");
          if(ownCode.exists())throw Error("code-collision");
          let inviter=null,source=null;
          if(isCode(invite)){
            const inviterCode=await tx.get(ref("clubCodes",invite));
            if(!inviterCode.exists())throw Error("La invitación no existe. Vuelve al inicio y entra al Club sin el enlace.");
            inviter=inviterCode.data().uid;source=invite;if(inviter===uid)throw Error("No puedes invitarte a ti mismo.");
          }
          tx.set(profileRef,{name,phone,marketing,inviteCode:code,createdAt:serverTimestamp(),onboardingSeen:false});
          tx.set(memberRef,{uid,inviteCode:code,invitedBy:inviter,invitationCode:source,createdAt:serverTimestamp()});
          tx.set(codeRef,{uid,createdAt:serverTimestamp()});
          tx.set(statsRef,{count:0,lastGuestUid:null,redeemed1:false,redeemed5:false,redeemed10:false,planVersion:2,createdAt:serverTimestamp()});
        });
        registered=true;track("club_registration");
      }catch(e){if(e.message==="code-collision")continue;if(e.message==="already-registered"){registered=true;break}throw e;}
    }
    if(!registered)throw Error("No pudimos generar tu código. Intenta nuevamente.");
    await loadProfile(current,authGeneration);
  }catch(e){message(describe(e),"error")}finally{button.disabled=false}
}
async function showQR(mode,reward=0){
  if(!current)return;message("");qrMode=mode;qrReturn=currentScreen;
  const url=base()+"?staff="+mode+"&uid="+encodeURIComponent(current.uid)+(reward?"&reward="+reward:"");
  $("qrTitle").textContent=mode==="visit"?"Tu invitación":"Tu recompensa";
  $("qrDescription").textContent=mode==="visit"?"Después de pagar tu compra, muestra este QR al personal. Al validarlo, ayudarás a "+(invitationName(membership?.invitationCode)||"quien te invitó")+" a acercarse a su próximo premio.":"Muestra este QR al personal para retirar "+("tu "+rewardName(reward,stats)+".");
  $("qrBack").textContent=qrReturn==="invitationReady"?"Volver a mi invitación":qrReturn==="invitationDone"?"Volver a mi visita":"Volver a Mi Club";
  $("qrCodeText").textContent="Solo puede validarlo el personal autorizado.";$("qrCanvas").getContext("2d").clearRect(0,0,224,224);display("qrScreen");
  try{const canvas=$("qrCanvas"),ctx=canvas.getContext("2d"),qr=window.qrcode(0,"M");qr.addData(url);qr.make();const size=qr.getModuleCount(),cell=Math.floor(224/(size+8)),offset=Math.floor((224-size*cell)/2);ctx.fillStyle="#ffffff";ctx.fillRect(0,0,224,224);ctx.fillStyle="#2e1407";for(let row=0;row<size;row++)for(let col=0;col<size;col++)if(qr.isDark(row,col))ctx.fillRect(offset+col*cell,offset+row*cell,cell,cell)}
  catch(e){$("qrCodeText").textContent="No se pudo cargar el QR. Vuelve a intentarlo.";message("No se pudo generar el QR.","error")}
}
async function loadStaff(user,generation){
  display("staffScreen");$("staffLoginPanel").hidden=true;$("staffContent").hidden=true;staffReady=false;$("confirmStaff").hidden=false;
  if(!user.emailVerified||!user.email){message("La cuenta de personal debe tener correo Google verificado.","error");return}
  const permission=await getDoc(ref("clubStaff",user.email));if(generation!==authGeneration)return;
  if(!permission.exists()||permission.data().active!==true){message("Esta cuenta no está autorizada para validar en caja.","error");return}
  if(!isUid(targetUid)||(staffMode==="claim"&&!milestones.includes(targetReward))){message("El QR no es válido.","error");return;}
  if(targetUid===user.uid){message("No puedes validar tus propias compras o recompensas.","error");return}
  const memberSnapshot=await getDoc(ref("clubMembers",targetUid));
  if(generation!==authGeneration)return;
  if(!memberSnapshot.exists()){message("No se encontró una cuenta del Club para ese QR.","error");return;}
  if(staffMode==="visit"){
    const m=memberSnapshot.data();if(!m.invitedBy||m.invitedBy===user.uid){message("Esta invitación no puede ser validada por tu cuenta.","error");return}
    const v=await getDoc(ref("clubVisits",targetUid));
    if(generation!==authGeneration)return;
    if(v.exists()){message("Esta invitación ya fue validada. No se puede repetir.","success");return}
    $("staffTitle").textContent="Validando invitación…";
    $("staffDescription").textContent="Estamos registrando la compra confirmada por el personal.";
    $("confirmStaff").hidden=true;
    staffReady=true;$("staffContent").hidden=false;
    await confirmStaff();return;
  }else{
    const stat=await getDoc(ref("clubStats",targetUid));
    if(generation!==authGeneration)return;
    if(!stat.exists()||stat.data().count<targetReward){message("El cliente todavía no alcanzó esta recompensa.","error");return}
    if(stat.data()["redeemed"+targetReward]){message("Esta recompensa ya fue canjeada.","success");return}
    $("staffTitle").textContent="Entregar "+rewardName(targetReward,stat.data());
    $("staffDescription").textContent="Confirma únicamente después de entregar el premio al cliente.";
    $("confirmStaff").textContent="Confirmar canje";
  }
  staffReady=true;$("staffContent").hidden=false;
}
async function confirmStaff(){
  if(!staffReady||!current)return;const b=$("confirmStaff");b.disabled=true;message("");
  try{
    const staffUid=current.uid,uid=targetUid;
    if(staffMode==="visit"){
      await runTransaction(db,async tx=>{
        const member=await tx.get(ref("clubMembers",uid));
        if(!member.exists())throw Error("La cuenta no existe.");
        const inviter=member.data().invitedBy;if(!inviter||uid===staffUid||inviter===staffUid)throw Error("No puedes validar tu propia invitación o la de tus invitados.");
        const vref=ref("clubVisits",uid),sref=ref("clubStats",inviter);
        const [visit,stat]=await Promise.all([tx.get(vref),tx.get(sref)]);
        if(visit.exists())throw Error("Esta invitación ya fue validada.");if(!stat.exists())throw Error("El invitante no tiene una cuenta válida.");
        tx.set(vref,{guestUid:uid,inviterUid:inviter,staffUid,coffeeEligible:true,createdAt:serverTimestamp()});
        const previous=stat.data();tx.update(sref,{count:previous.count+1,lastGuestUid:uid,...(previous.count<5&&previous.planVersion!==2?{planVersion:2}:{})});
      });
      message("¡Compra validada! Se sumó un amigo al Club.","success");
    }else{
      const reward=targetReward;
      await runTransaction(db,async tx=>{
        const sref=ref("clubStats",uid),cref=ref("clubClaims",uid+"_"+reward);
        const [stat,claim]=await Promise.all([tx.get(sref),tx.get(cref)]);if(uid===staffUid||!stat.exists()||stat.data().count<reward||stat.data()["redeemed"+reward]||claim.exists())throw Error("Esta recompensa no está disponible.");
        tx.set(cref,{uid,reward,staffUid,createdAt:serverTimestamp()});tx.update(sref,{["redeemed"+reward]:true});
      });
      message("¡Recompensa canjeada! Ya no puede volver a utilizarse.","success");
    }
    staffReady=false;$("staffContent").hidden=true;
  }catch(e){
    if(staffMode==="visit"){
      $("staffTitle").textContent="No se pudo validar";
      $("staffDescription").textContent="Verifica la conexión y vuelve a intentar.";
      b.textContent="Reintentar validación";b.hidden=false;
    }
    message(describe(e),"error");
  }finally{b.disabled=false}
}
$("googleLogin").onclick=$("guestGoogle").onclick=()=>{track("club_google");return login();};$("staffGoogle").onclick=login;
$("exitBtn").onclick=async()=>{stopListeners();await signOut(auth)};
$("profileForm").onsubmit=saveProfile;
$("copyInvite").onclick=async()=>{track("invite_copy");try{await navigator.clipboard.writeText(inviteUrl());message("Enlace copiado.","success")}catch{message("Copia este enlace: "+inviteUrl())}};
$("shareInvite").onclick=()=>{track("invite_share");const text="¡Ven a conocer Cesarín en Mala! Prueba sus tamales y chicharrones. Te invito aquí: "+inviteUrl();window.open("https://wa.me/?text="+encodeURIComponent(text),"_blank","noopener,noreferrer")};
$("claim1").onclick=()=>showQR("claim",1);$("claim5").onclick=()=>showQR("claim",5);$("claim10").onclick=()=>showQR("claim",10);$("guestQR").onclick=()=>showQR("visit");
$("readyQR").onclick=()=>showQR("visit");
$("readyClub").onclick=$("doneClub").onclick=()=>{display("dashboard");message("")};
$("qrBack").onclick=()=>{display(qrReturn);message("")};
$("editProfile").onclick=()=>{editing=true;$("name").value=profile.name;$("phone").value=profile.phone;$("marketing").checked=profile.marketing;$("profileForm").querySelector("button").textContent="Guardar mis datos";display("profile")};
$("confirmStaff").onclick=confirmStaff;
try{
  const response=await fetch("/__/firebase/init.json",{cache:"no-store"});if(!response.ok)throw Error("No se pudo cargar la configuración de Firebase.");
  const config=await response.json(),app=initializeApp(config);auth=getAuth(app);db=getFirestore(app);
  onAuthStateChanged(auth,async user=>{
    const generation=++authGeneration;onboarding.dismiss();closeCelebration();celebrationKnown=new Set();celebrationPending=null;stopListeners();current=user;profile=null;membership=null;stats=null;message("");$("exitBtn").hidden=!user;$("metricsLink").hidden=!(user?.emailVerified&&user.email==="alejandromartinbalcazar@gmail.com");
    try{
      if(isStaffMode){$("staffLoginText").textContent=staffMode==="visit"?"Ingresa con una cuenta autorizada para validar automáticamente la compra tras escanear el QR.":"Ingresa con una cuenta autorizada para confirmar el canje.";display("staffScreen");$("staffContent").hidden=true;$("staffLoginPanel").hidden=!!user;if(user)await loadStaff(user,generation);return;}
      if(!user){guestCopy(invite);display(isCode(invite)?"guest":"welcome");return;}
      await loadProfile(user,generation);
    }catch(e){if(generation===authGeneration){display(isStaffMode?"staffScreen":"welcome");message(describe(e),"error")}}
  });
}catch(e){display("welcome");$("googleLogin").disabled=true;message(describe(e),"error");}

