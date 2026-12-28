const TITLES=["Comparte tu invitación por WhatsApp","Tu amigo viene a Cesarín y realiza una compra","Cuando validemos la compra de tu primer amigo, ganas un tamal"];
const key=uid=>"cesarin-club-onboarding-v1:"+uid;
export function hasSeenOnboarding(uid){try{return localStorage.getItem(key(uid))==="1";}catch{return false;}}
export function rememberOnboarding(uid){try{localStorage.setItem(key(uid),"1");}catch{}}
const browserKey="cesarin-club-onboarding-browser-v1";
let browserSeen=false;
export function hasSeenBrowserOnboarding(){if(browserSeen)return true;try{if(localStorage.getItem(browserKey)==="1")return true;}catch{}try{return sessionStorage.getItem(browserKey)==="1";}catch{return false;}}
export function rememberBrowserOnboarding(){browserSeen=true;try{localStorage.setItem(browserKey,"1");}catch{}try{sessionStorage.setItem(browserKey,"1");}catch{}}
export function createOnboarding(dialog,{onFinish=()=>{}}={}){
  const q=s=>dialog.querySelector(s),scenes=[...dialog.querySelectorAll("[data-onboarding-scene]")],dots=[...dialog.querySelectorAll(".ob-progress span")];
  const title=q("#onboardingTitle"),count=q("#onboardingCount"),next=q("#onboardingNext"),skip=q("#onboardingSkip"),pause=q("#onboardingPause");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  let step=0,timer=null,playing=false,notified=false;
  const clear=()=>{clearTimeout(timer);timer=null;};
  function render(){
    scenes.forEach((scene,i)=>{scene.hidden=i!==step;scene.classList.toggle("active",i===step);});
    dots.forEach((dot,i)=>dot.classList.toggle("active",i<=step));
    title.textContent=TITLES[step];count.textContent=(step+1)+" de 3";
    next.textContent=step===2?"¡Empecemos!":"Siguiente";
    skip.textContent="Omitir";skip.hidden=step===2;
    pause.textContent=playing?"Pausar":"Reproducir";pause.hidden=step===2;
    dialog.classList.toggle("paused",!playing&&step!==2);
  }
  function notifySeen(){if(!notified){notified=true;onFinish();}}
  function schedule(){clear();if(!dialog.open||document.visibilityState==="hidden")return;if(step===2){if(!notified)timer=setTimeout(notifySeen,4100);return;}if(playing)timer=setTimeout(()=>{step++;if(step===2)playing=false;render();schedule();},4100); }
  function open(){if(dialog.open)return;step=0;notified=false;playing=!reduced.matches;render();dialog.showModal();schedule();title.setAttribute("tabindex","-1");title.focus({preventScroll:true});}
  function dismiss(){clear();playing=false;if(dialog.open)dialog.close();}
  function finish(){notifySeen();dismiss();}
  next.addEventListener("click",()=>{if(step===2){finish();return;}step++;playing=false;render();schedule();});
  skip.addEventListener("click",finish);
  pause.addEventListener("click",()=>{if(step===2)return;playing=!playing;render();schedule();});
  dialog.addEventListener("cancel",event=>{event.preventDefault();finish();});
  dialog.addEventListener("close",clear);
  document.addEventListener("visibilitychange",schedule);
  return {open,dismiss,isOpen:()=>dialog.open};
}