import {initializeApp,getApps} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,signInAnonymously} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getFirestore,doc,setDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
// Named app keeps metrics authentication separate from the Club Google session.
const EVENTS=new Set(["home_view","review_click","wheel_view","wheel_play","club_view","invite_view","invite_share","invite_copy","club_google","journey_start","review_skip","review_continue","review_return","wheel_result","wheel_next","club_from_wheel","club_registration"]);
const DAY=86400000,OFFSET=18000000,PREFIX="cesarin-metric-outbox:";let connection;const pending=new Map();
const today=()=>Math.floor((Date.now()-OFFSET)/DAY)*DAY;
const valid=(event,prize)=>EVENTS.has(event)&&Number.isInteger(prize)&&(event==="wheel_play"?prize>=0&&prize<=5:prize===-1);
const outboxKey=(day,event)=>PREFIX+day+":"+event;
const forget=key=>{try{localStorage.removeItem(key)}catch{}};
async function connect(){
 const response=await fetch("/__/firebase/init.json",{cache:"no-store"});if(!response.ok)throw Error("config");
 const config=await response.json(),app=getApps().find(a=>a.name==="cesarin-metrics")||initializeApp(config,"cesarin-metrics");
 const auth=getAuth(app);await auth.authStateReady();const user=auth.currentUser?.isAnonymous?auth.currentUser:(await signInAnonymously(auth)).user;
 return {db:getFirestore(app),uid:user.uid};
}
async function write(event,prize,day){
 const queue=outboxKey(day,event);if(day!==today()){forget(queue);return;}
 const {db,uid}=await (connection??=(connect().catch(e=>{connection=null;throw e})));
 if(day!==today()){forget(queue);return;}
 const id=uid+"_"+day+"_"+event,key="cesarin-analytics:"+event;
 try{if(localStorage.getItem(key)===id){forget(queue);return;}}catch{}
 if(pending.has(id))return pending.get(id);
 const promise=setDoc(doc(db,"experienceEvents",id),{event,day,prize,createdAt:serverTimestamp()})
  .then(()=>{try{localStorage.setItem(key,id)}catch{}forget(queue);},error=>{if(error?.code==="permission-denied"){forget(queue);}})
  .finally(()=>pending.delete(id));
 pending.set(id,promise);return promise;
}
export function track(event,prize=-1){
 if(!valid(event,prize))return;
 const day=today();try{localStorage.setItem(outboxKey(day,event),String(prize));}catch{}
 void write(event,prize,day).catch(()=>{});
}
function flushOutbox(){
 try{
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(PREFIX))continue;
   const [rawDay,event]=key.slice(PREFIX.length).split(":"),day=Number(rawDay),prize=Number(localStorage.getItem(key));
   if(day!==today()||!valid(event,prize)){forget(key);continue;}
   void write(event,prize,day).catch(()=>{});
  }
 }catch{}
}
window.cesarinTrack=track;
for(const args of window.cesarinPending||[])track(...args);
window.cesarinPending=[];
flushOutbox();
window.addEventListener("online",flushOutbox);
