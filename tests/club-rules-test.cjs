const assert=require('node:assert/strict');
const project='demo-cesarin',base='http://'+(process.env.FIRESTORE_EMULATOR_HOST||'127.0.0.1:8180')+'/v1/projects/'+project+'/databases/(default)/documents',prefix='projects/'+project+'/databases/(default)/documents/';
function jwt(uid,email=uid+'@example.com'){const now=Math.floor(Date.now()/1000);return [Buffer.from(JSON.stringify({alg:'none',typ:'JWT'})).toString('base64url'),Buffer.from(JSON.stringify({iss:'https://securetoken.google.com/'+project,aud:project,sub:uid,user_id:uid,iat:now,exp:now+3600,email,email_verified:true,firebase:{sign_in_provider:'google.com',identities:{}}})).toString('base64url'),''].join('.')}
const val=x=>x===null?{nullValue:null}:typeof x==='boolean'?{booleanValue:x}:typeof x==='number'?{integerValue:String(x)}:{stringValue:x};
const fields=x=>Object.fromEntries(Object.entries(x).map(([k,v])=>[k,val(v)]));
function create(path,data,time=true){const w={update:{name:prefix+path,fields:fields(data)},currentDocument:{exists:false}};if(time)w.updateTransforms=[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}];return w}
function change(path,data){return {update:{name:prefix+path,fields:fields(data)},updateMask:{fieldPaths:Object.keys(data)},currentDocument:{exists:true}}}
async function commit(token,writes,expect){const res=await fetch(base+':commit',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({writes})});const data=await res.json();if(res.ok!==expect)throw Error('Unexpected '+res.status+' '+JSON.stringify(data));return data}
async function get(token,path,expect){const res=await fetch(base+'/'+path,{headers:token?{Authorization:'Bearer '+token}:{}});assert.equal(res.ok,expect,await res.text());}
function register(uid,code,inviter=null,source=null,phone='987654321'){return [create('clubProfiles/'+uid,{name:'Cliente '+uid,phone,marketing:false,inviteCode:code}),create('clubMembers/'+uid,{uid,inviteCode:code,invitedBy:inviter,invitationCode:source}),create('clubCodes/'+code,{uid}),create('clubStats/'+uid,{count:0,lastGuestUid:null,redeemed1:false,redeemed5:false})]}
function validate(guest,inviter,staff,count=1){return [create('clubVisits/'+guest,{guestUid:guest,inviterUid:inviter,staffUid:staff,coffeeEligible:true}),change('clubStats/'+inviter,{count,lastGuestUid:guest,...(count<=5?{planVersion:2}:{})})]}
function claim(uid,value,staff){return [create('clubClaims/'+uid+'_'+value,{uid,reward:value,staffUid:staff}),change('clubStats/'+uid,{['redeemed'+value]:true})]}
(async()=>{
const a=jwt('InviterA'),b=jwt('GuestB'),c=jwt('GuestC'),staff=jwt('Staff','staff@example.com');
await commit('owner',[create('clubStaff/staff@example.com',{active:true},false)],true);
await commit(a,register('InviterA','ABCDEFGH'),true);
await commit(b,register('GuestB','BCDEFGHJ','InviterA','ABCDEFGH'),true);
await commit(c,register('GuestC','CDEFGHJK','InviterA','ABCDEFGH'),true);
await get(null,'clubProfiles',false);await get(a,'clubCodes',false);await get(a,'clubProfiles/InviterA',true);await get(b,'clubProfiles/InviterA',false);await get(staff,'clubProfiles/InviterA',false);await get(null,'clubProfiles/InviterA',false);
await commit(a,register('InviterA','ZZZZZZZZ'),false);await commit(jwt('SelfD'),register('SelfD','DEFGHJKL','SelfD','DEFGHJKL'),false);await commit(a,[change('clubStats/InviterA',{count:5})],false);
await commit(a,[change('clubProfiles/InviterA',{inviteCode:'ZZZZZZZZ'})],false);
await commit(a,[change('clubProfiles/InviterA',{name:'x'.repeat(1000)})],false);
await commit(a,[change('clubProfiles/InviterA',{marketing:true})],true);
await commit(a,[create('clubStaff/InviterA@example.com',{active:true},false)],false);
await commit(b,validate('GuestB','InviterA','GuestB'),false);
await commit(staff,[change('clubStats/InviterA',{count:1,lastGuestUid:'GuestB'})],false);
await commit(staff,validate('GuestB','InviterA','Staff'),true);
await commit(staff,validate('GuestB','InviterA','Staff'),false);
await commit(staff,validate('GuestB','InviterA','Staff',2),false);
await commit(staff,[create('clubOrders/LEGACY-TEST',{guestUid:'GuestC',staffUid:'Staff'})],false);
await commit('owner',[create('clubStaff/InviterA@example.com',{active:true},false)],true);
await commit(a,validate('GuestC','InviterA','InviterA',2),false);
await commit('owner',[create('clubStaff/GuestC@example.com',{active:true},false)],true);
await commit(c,validate('GuestC','InviterA','GuestC',2),false);
await commit(a,claim('InviterA',1,'InviterA'),false);
await commit(staff,claim('InviterA',5,'Staff'),false);
await commit(staff,claim('InviterA',1,'Staff'),true);
await commit(staff,claim('InviterA',1,'Staff'),false);
await commit(staff,validate('GuestC','InviterA','Staff',2),true);
for(const [uid,code,n] of [['GuestD','DEFGHJKL',3],['GuestE','EFGHJKLM',4],['GuestF','FGHJKLMN',5]]){
await commit(jwt(uid),register(uid,code,'InviterA','ABCDEFGH'),true);
await commit(staff,validate(uid,'InviterA','Staff',n),true);
}
await commit(staff,claim('InviterA',5,'Staff'),true);
await commit(staff,claim('InviterA',5,'Staff'),false);
await commit(staff,claim('InviterA',10,'Staff'),false);
for(const [uid,code,n] of [['GuestG','GHJKLMNP',6],['GuestH','HJKLMNPQ',7],['GuestI','JKLMNPQR',8],['GuestJ','KLMNPQRS',9],['GuestK','LMNPQRST',10]]){
await commit(jwt(uid),register(uid,code,'InviterA','ABCDEFGH'),true);
await commit(staff,validate(uid,'InviterA','Staff',n),true);
}
await commit(a,claim('InviterA',10,'InviterA'),false);
await commit(staff,[change('clubStats/InviterA',{redeemed10:true})],false);
await commit(staff,claim('InviterA',10,'Staff'),true);
await commit(staff,claim('InviterA',10,'Staff'),false);
// Seed an existing earned milestone using the emulator admin identity.
const legacy=register('Legacy','ZZZZZZZY');
legacy[3].update.fields.count=val(5);legacy[3].update.fields.lastGuestUid=val('OldGuest');
await commit('owner',legacy,true);
await commit(staff,claim('Legacy',5,'Staff'),true);
await commit(staff,claim('Legacy',5,'Staff'),false);
console.log('PASS: registration, optional marketing update, PII isolation, role denial, staff-only validation, atomic counter, duplicate visit, legacy writes denied, self-benefit denied, reward thresholds and one-use redemption.');
})().catch(e=>{console.error(e);process.exitCode=1});
