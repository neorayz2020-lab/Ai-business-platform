const enc=new TextEncoder(),dec=new TextDecoder();
const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
export async function encryptCredentials(secret,site,owner,credentials){
 const key=await keyFor(secret);const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('nova-wp:v1:'+site+':'+owner)},key,enc.encode(JSON.stringify(credentials)));
 return 'v1.'+b64(iv)+'.'+b64(cipher);
}
export async function decryptCredentials(secret,site,owner,cipher){
 const [version,iv,data]=cipher.split('.');if(version!=='v1')throw Error('Invalid credential version');
 const key=await keyFor(secret);const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:enc.encode('nova-wp:v1:'+site+':'+owner)},key,unb64(data));
 return JSON.parse(dec.decode(plain));
}
async function keyFor(secret){const bytes=unb64(secret||'');if(bytes.length!==32)throw Error('Missing credential encryption key');return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);}
const visible=row=>({id:row.id,review:row.review,status:row.status,result:row.result,created_at:row.created_at});
export async function wordpressRoute({b,site,user,env,db,scan,reply,err,quota}){
 if(!env.NOVA_WP_CREDENTIAL_KEY||!env.NOVA_SCANNER_URL||!env.NOVA_SCANNER_SECRET)return err('חיבור WordPress מאובטח עדיין לא הוגדר.',503);
 await keyFor(env.NOVA_WP_CREDENTIAL_KEY);
 const where='site_id=eq.'+site.id+'&owner_id=eq.'+user.id;
 const credentialPath='external_wordpress_credentials?'+where;
 const rows=await db(credentialPath+'&select=cipher,identity&limit=1');const connection=rows[0];
 const invoke=async(operation,args={},creds=null)=>{
  if(!(await quota()))throw Error('Request quota exhausted');
  const credentials=creds||await decryptCredentials(env.NOVA_WP_CREDENTIAL_KEY,site.id,user.id,connection.cipher);
  return scan('/wordpress',{operation,origin:site.origin,credentials,...args});
 };
 if(b.action==='wp_status')return reply({connected:!!connection,identity:connection?.identity||null});
 if(b.action==='wp_connect'){
  if(connection)return err('יש לנתק את החיבור הקודם לפני החלפה.',409);
  if(b.confirmed!==true)return err('יש לאשר חיבור.',400);
  const username=typeof b.username==='string'?b.username.trim():'',password=typeof b.password==='string'?b.password.trim():'';
  if(!username||username.length>100||!password||password.length>150)return err('יש להזין שם משתמש וסיסמת אפליקציה בלבד.',400);
  const credentials={username,password};
  const result=await invoke('connect',{},credentials);if(!result.identity?.editPosts)return err('אין הרשאת עריכה מתאימה.',403);
  const cipher=await encryptCredentials(env.NOVA_WP_CREDENTIAL_KEY,site.id,user.id,credentials);
  await db('external_wordpress_credentials',{method:'POST',body:JSON.stringify({site_id:site.id,owner_id:user.id,cipher,identity:result.identity})});
  return reply({connected:true,identity:result.identity});
 }
 if(b.action==='wp_disconnect'){
  await db(credentialPath,{method:'DELETE'});
  // Unresolved previews cannot be reused after reconnecting with another account.
  await db('external_wordpress_reviews?'+where+'&status=eq.pending',{method:'PATCH',body:JSON.stringify({status:'cancelled',updated_at:new Date().toISOString()})});
  return reply({ok:true});
 }
 if(!connection)return err('חברו WordPress באמצעות סיסמת אפליקציה.',403);
 const reviews='external_wordpress_reviews?'+where;
 if(b.action==='wp_list')return reply({reviews:(await db(reviews+'&select=id,review,status,result,created_at&order=created_at.desc&limit=20')).map(visible)});
 if(b.action==='wp_prepare'){
  const p=b.payload;if(!p||!['title','draft','media'].includes(p.kind))return err('פעולה לא נתמכת.',400);
  const result=await invoke('prepare',{payload:p});
  const row=(await db('external_wordpress_reviews',{method:'POST',body:JSON.stringify({site_id:site.id,owner_id:user.id,review:result.review})}))[0];
  return reply({review:visible(row)});
 }
 if(!uuid(b.reviewID)||b.confirmed!==true)return err('חסר אישור מפורש לשינוי.',400);
 const path=reviews+'&id=eq.'+b.reviewID;
 const row=(await db(path+'&select=*&limit=1'))[0];if(!row)return err('טיוטת שינוי לא נמצאה.',404);
 const undo=b.action==='wp_undo';
 if(!undo&&b.action!=='wp_apply')return err('פעולה לא נתמכת.',400);
 if(undo&&row.review.kind!=='title')return err('מחיקת מדיה או פוסט דורשת פעולה נפרדת שאינה זמינה.',400);
 const expected=undo?'applied':'pending',active=undo?'undoing':'applying';
 if(row.status!==expected)return err('הפעולה כבר בוצעה או אינה זמינה.',409);
 const claimed=await db(path+'&status=eq.'+expected,{method:'PATCH',body:JSON.stringify({status:active,updated_at:new Date().toISOString()})});if(!claimed.length)return err('הפעולה כבר בטיפול.',409);
 try{
  const out=await invoke(undo?'undo':'apply',{review:row.review,result:row.result,payload:row.review.kind==='media'?b.payload:undefined});
  const saved=(await db(path+'&status=eq.'+active,{method:'PATCH',body:JSON.stringify({status:undo?'undone':'applied',result:out.result,updated_at:new Date().toISOString()})}))[0];
  if(!saved)throw Error('Update outcome uncertain');
  return reply({review:visible(saved)});
 }catch{
  await db(path+'&status=eq.'+active,{method:'PATCH',body:JSON.stringify({status:'uncertain',updated_at:new Date().toISOString()})}).catch(()=>{});
  return err('תוצאת השינוי לא אומתה. בדקו באתר עצמו לפני ביצוע חוזר.',409);
 }
}
