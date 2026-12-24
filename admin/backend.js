// Gives the page the same three services it has inside Claude (data, agents, email), from Supabase.
{
const {url,key}=window.DIRA_CONFIG,sb=supabase.createClient(url,key),rows=new Map,subs=new Set;let w;
const fail=e=>{throw{code:e?.code,message:e?.message||'Something went wrong. Try again.'}},split=p=>{const i=p.indexOf('/');return[p.slice(0,i),p.slice(i+1)]};
const doc=p=>({id:split(p)[1],exists:rows.has(p),data:()=>rows.get(p)});let t;const fire=()=>{clearTimeout(t);t=setTimeout(()=>subs.forEach(f=>f()),20)};
const call=async(name,body)=>{const{data,error}=await sb.functions.invoke(name,{body:{workspace:w,...body}});if(error){const b=await error.context?.json?.().catch(()=>null);fail({code:b?.code,message:b?.error||error.message})}return data};
const db={doc:p=>{const[c,i]=split(p);return{
  async set(data){const{error}=await sb.from('records').upsert({workspace_id:w,collection:c,id:i,data});if(error)fail(error);rows.set(p,data);fire()},
  async update(d){const{data,error}=await sb.rpc('merge_record',{w,c,i,d});if(error)fail(error);if(!data)fail({message:'That item no longer exists.'});rows.set(p,{...rows.get(p),...d});fire()},
  async delete(){const{error}=await sb.from('records').delete().match({workspace_id:w,collection:c,id:i});if(error)fail(error);rows.delete(p);fire()},
  onSnapshot(f){const g=()=>f(doc(p));subs.add(g);setTimeout(g,0);return()=>subs.delete(g)}}},
 collection:c=>({onSnapshot(f){const g=()=>f({docs:[...rows.keys()].filter(k=>k.startsWith(c+'/')).map(doc),metadata:{fromCache:false}});subs.add(g);setTimeout(g,0);return()=>subs.delete(g)}})};
const load=async()=>{const n=new Map;for(let a=0;;a+=1000){const{data,error}=await sb.from('records').select('collection,id,data').eq('workspace_id',w).neq('collection','mail').order('collection').order('id').range(a,a+999);if(error)fail(error);for(const r of data)n.set(r.collection+'/'+r.id,r.data);if(data.length<1000)break}rows.clear();for(const[k,v]of n)rows.set(k,v);fire()};
const open=async()=>{const{data,error}=await sb.rpc('create_workspace',{workspace_name:'My workspace'});if(error)fail(error);w=data;await load();let first=true;
 sb.channel('records').on('postgres_changes',{event:'*',schema:'public',table:'records',filter:'workspace_id=eq.'+w},e=>{const r=e.eventType==='DELETE'?e.old:e.new;if(r.collection==='mail')return;const k=r.collection+'/'+r.id;e.eventType==='DELETE'?rows.delete(k):rows.set(k,r.data);fire()}).subscribe(s=>{if(s==='SUBSCRIBED'){if(!first)load().catch(()=>{});first=false}})};
const signin=()=>new Promise(done=>{const f=document.createElement('form');f.style.cssText='position:fixed;inset:0;z-index:99;background:var(--bg);display:grid;place-content:center;gap:14px;padding:20px;grid-template-columns:min(360px,100%)';
 f.innerHTML='<h1>Future Nostalgia</h1><p class="mute">Enter your email and we will send you a sign-in link.</p><label>Email<input id="si-email" type="email" required autocomplete="email"></label><button class="btn pri">Send link</button><p role="status"></p>';document.body.append(f);
 f.onsubmit=async e=>{e.preventDefault();const{error}=await sb.auth.signInWithOtp({email:f.querySelector('input').value,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});f.lastChild.textContent=error?'That did not work. Ask the owner to invite this address.':'Check your inbox for the link.'};
 sb.auth.onAuthStateChange((_,s)=>{if(s){f.remove();done()}})});
const ready=(async()=>{const{data:{session}}=await sb.auth.getSession();if(!session)await signin();await open()})();
const ai=()=>{};ai.limits=async()=>({webSearch:true});ai.json=async(prompt,o={})=>(await call('ask',{prompt,webSearch:!!o.webSearch})).value;
const mcp={async callTool(s,tool,i){
 if(tool==='outlook_send_mail'){await call('send-email',{to:i.to[0],subject:i.subject,body:i.body,kind:i.kind});return{content:[]}}
 if(tool==='outlook_email_search'){const{data,error}=await sb.from('records').select('id,data').match({workspace_id:w,collection:'mail'}).eq('data->>sender',i.sender.toLowerCase()).gt('data->>at',i.afterDateTime).limit(5);if(error)fail(error);return{content:data.map(m=>({type:'text',text:JSON.stringify({uri:m.id,id:m.id,subject:m.data.subject,summary:m.data.text,receivedDateTime:m.data.at})}))}}
 fail({message:'This version does not have that connection. Upload the sheet as Excel, or use the Google Sheets script in the guide.'})}};
const downloads={async save({filename,data}){const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3)}};
const site={workspace:()=>w,publish:()=>call('publish-site',{}),
 async upload(blob){const p=w+'/'+crypto.randomUUID()+'.jpg',{error}=await sb.storage.from('site').upload(p,blob,{contentType:'image/jpeg',cacheControl:'31536000'});if(error)fail(error);return sb.storage.from('site').getPublicUrl(p).data.publicUrl},signOut:()=>sb.auth.signOut().then(()=>location.reload())};
window.DIRA_BACKEND={server:true,site,use:async n=>{await ready;return({db,sample:ai,mcp,downloads})[n]||null}};
}
