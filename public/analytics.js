import {initializeApp,getApps} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {getAuth,signInAnonymously} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {getFirestore,doc,setDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
// Named app keeps metrics authentication separate from the Club Google session.
const EVENTS=new Set(["home_view","review_click","wheel_view","wheel_play","club_view","invite_view","invite_share","invite_copy","club_google"]);
const DAY=86400000,OFFSET=18000000;let connection;const pending=new Map();
async function connect(){
 const response=await fetch("/__/firebase/init.json",{cache:"no-store"});if(!response.ok)throw Error("config");
 const config=await response.json(),app=getApps().find(a=>a.name==="cesarin-metrics")||initializeApp(config,"cesarin-metrics");
 const auth=getAuth(app);await auth.authStateReady();const user=auth.currentUser?.isAnonymous?auth.currentUser:(await signInAnonymously(auth)).user;
 return {db:getFirestore(app),uid:user.uid};
}
async function write(event,prize){
 const {db,uid}=await (connection??=(connect().catch(e=>{connection=null;throw e})));
 const day=Math.floor((Date.now()-OFFSET)/DAY)*DAY,id=uid+"_"+day+"_"+event,key="cesarin-analytics:"+event;
 try{if(localStorage.getItem(key)===id)return}catch{}
 if(pending.has(id))return pending.get(id);
 const promise=setDoc(doc(db,"experienceEvents",id),{event,day,prize,createdAt:serverTimestamp()}).then(()=>{try{localStorage.setItem(key,id)}catch{}},()=>{}).finally(()=>pending.delete(id));
 pending.set(id,promise);return promise;
}
export function track(event,prize=-1){
 if(!EVENTS.has(event)||!Number.isInteger(prize)||(event==="wheel_play"?(prize<0||prize>5):prize!==-1))return;
 void write(event,prize).catch(()=>{});
}
window.cesarinTrack=track;
for(const args of window.cesarinPending||[])track(...args);
window.cesarinPending=[];
