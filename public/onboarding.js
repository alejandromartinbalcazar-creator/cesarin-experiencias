const TITLES=["Comparte tu invitación por WhatsApp","Tu amigo viene a Cesarín y realiza una compra","Cuando tu primer amigo compre en Cesarín, ganas un tamal gratis"];
const key=uid=>"cesarin-club-onboarding-v1:"+uid;
export function hasSeenOnboarding(uid){try{return localStorage.getItem(key(uid))==="1";}catch{return false;}}
export function rememberOnboarding(uid){try{localStorage.setItem(key(uid),"1");}catch{}}
const browserKey="cesarin-club-onboarding-browser-v1";
let browserSeen=false;
export function hasSeenBrowserOnboarding(){if(browserSeen)return true;try{if(localStorage.getItem(browserKey)==="1")return true;}catch{}try{return sessionStorage.getItem(browserKey)==="1";}catch{return false;}}
export function rememberBrowserOnboarding(){browserSeen=true;try{localStorage.setItem(browserKey,"1");}catch{}try{sessionStorage.setItem(browserKey,"1");}catch{}}
export function createOnboarding(dialog,{onFinish=()=>{}}={}){
  const q=s=>dialog.querySelector(s),scenes=[...dialog.querySelectorAll("[data-onboarding-scene]")],dots=[...dialog.querySelectorAll(".ob-progress span")];
  const title=q("#onboardingTitle"),count=q("#onboardingCount"),next=q("#onboardingNext"),skip=q("#onboardingSkip"),prev=q("#onboardingPrev"),forward=q("#onboardingForward");
  let step=0,finished=false;
  function render(){
    scenes.forEach((scene,i)=>{scene.hidden=i!==step;scene.classList.toggle("active",i===step);});
    dots.forEach((dot,i)=>dot.classList.toggle("active",i===step));
    title.textContent=TITLES[step];count.textContent=(step+1)+" de "+TITLES.length;
    prev.disabled=step===0;forward.disabled=step===TITLES.length-1;
    next.textContent=step===TITLES.length-1?"¡Empecemos!":"Siguiente";
  }
  function go(delta){if(!dialog.open)return;const target=step+delta;if(target<0||target>=TITLES.length)return;step=target;render();}
  function open(){if(dialog.open)return;step=0;finished=false;render();dialog.showModal();title.setAttribute("tabindex","-1");title.focus({preventScroll:true});}
  function dismiss(){if(dialog.open)dialog.close();}
  function finish(reason){if(!dialog.open||finished)return;finished=true;dismiss();onFinish(reason);}
  next.addEventListener("click",()=>{if(step===TITLES.length-1)finish("start");else go(1);});
  prev.addEventListener("click",()=>go(-1));
  forward.addEventListener("click",()=>go(1));
  skip.addEventListener("click",()=>finish("skip"));
  dialog.addEventListener("cancel",event=>{event.preventDefault();finish("skip");});
  dialog.addEventListener("keydown",event=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();go(event.key==="ArrowLeft"?-1:1);}});
  return {open,dismiss,isOpen:()=>dialog.open};
}

