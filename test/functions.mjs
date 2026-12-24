// Runs the real functions against the real schema, with stand-ins for Claude and Resend.
// deno run -A --node-modules-dir=auto test/functions.mjs
import {openDb,A} from './setup.mjs';import assert from 'node:assert/strict';
const pg=await openDb();await pg.exec(`select set_config('test.uid','${A}',false)`);const w=(await pg.query("select public.create_workspace('A') w")).rows[0].w;
for(const[k,v]of Object.entries({SUPABASE_URL:'http://sb.test',SUPABASE_SERVICE_ROLE_KEY:'k',ANTHROPIC_API_KEY:'k',RESEND_API_KEY:'k',MAIL_FROM:'a@b.co',HOOK_SECRET:'hook',APP_ORIGIN:'https://app.test',SITE_ORIGIN:'https://site.test, https://www.site.test/',DEPLOY_HOOK_URL:'https://host.test/build'}))Deno.env.set(k,v);
let mailDown=false;const builds=[],mails=[],J=(b,s=200,h={})=>new Response(b==null?null:JSON.stringify(b),{status:s,headers:{'content-type':'application/json',...h}});
const col=c=>c.includes('->>')?`data->>'${c.split('->>')[1]}'`:`"${c}"`,OP={eq:'=',neq:'<>',gt:'>',gte:'>=',ilike:'ilike'};
async function rest(u,m,h,body){const t=u.pathname.split('/').pop();
 if(u.pathname.includes('/rpc/')){const a=JSON.parse(body),k=Object.keys(a);const r=await pg.query(`select ${t==='merge_record'?`public.${t}(${k.map((x,i)=>`${x} => $${i+1}`)}) r`:`* from public.${t}(${k.map((x,i)=>`${x} => $${i+1}`)})`}`,k.map(x=>typeof a[x]==='object'?JSON.stringify(a[x]):a[x]));return J(t==='merge_record'?r.rows[0].r:t==='enquiry_allowed'?r.rows[0].enquiry_allowed:r.rows)}
 const P=[],W=[];for(const[k,v]of u.searchParams)if(!['select','order','offset','limit','on_conflict','columns'].includes(k)){const i=v.indexOf('.');if(v.slice(0,i)==='in'){P.push(v.slice(4,-1).split(',').map(x=>x.replace(/"/g,'')));W.push(`${col(k)} = any($${P.length}::text[])`);continue}P.push(v.slice(i+1));W.push(`${col(k)}${k==='workspace_id'||k==='user_id'?'::text':''} ${OP[v.slice(0,i)]} $${P.length}${k==='at'?'::timestamptz':''}`)}
 const where=W.length?' where '+W.join(' and '):'';
 if(m==='HEAD'){const n=(await pg.query(`select count(*)::int n from public.${t}${where}`,P)).rows[0].n;return J(null,200,{'content-range':`*/${n}`})}
 if(m==='DELETE'){await pg.query(`delete from public.${t}${where}`,P);return J(null,204)}
 if(m==='POST'){const pk={records:'workspace_id,collection,id',lead_vectors:'workspace_id,lead_id'}[t];for(const o of[].concat(JSON.parse(body))){const k=Object.keys(o);await pg.query(`insert into public.${t}(${k}) values(${k.map((_,i)=>'$'+(i+1))})${pk?` on conflict(${pk}) do update set ${k.map(x=>x+'=excluded.'+x)}`:''}`,k.map(x=>typeof o[x]==='object'&&o[x]?JSON.stringify(o[x]):o[x]))}return J(null,201)}
 const sel=(u.searchParams.get('select')||'*');const rows=(await pg.query(`select ${sel} from public.${t}${where} order by 1,2 limit ${+(u.searchParams.get('limit')||1000)} offset ${+(u.searchParams.get('offset')||0)}`.replace('order by 1,2',sel.split(',').length>1?'order by 1,2':'order by 1'),P)).rows;return J((h.get('accept')||'').includes('object')?rows[0]??null:rows)}
const answer=p=>{const d=JSON.parse(p.match(/<data>([\s\S]*)<\/data>/)?.[1]||'null');
 if(p.startsWith('These are tabs'))return[{tab:0,purpose:'leads',kind:'buyer',header:0,map:{name:0,email:1,about:2,stage:3}}];if(p.startsWith('Score'))return d.map(l=>({id:l.id,score:80,why:'fit'}));
 if(p.startsWith('A lead has'))return{intent:'interested',summary:'yes',answer:'Great',order:null};if(p.startsWith('Write a brief'))return d.map(l=>({id:l.id,brief:'Call '+l.name}));
 if(p.startsWith('Write'))return d.map(l=>({id:l.id,subject:'S',body:'B'}));if(p.startsWith('Match these'))return{groups:[{name:'Clubs',what:'kit'}],buyers:d.buyers.map(b=>({id:b.id,group:'Clubs',products:[{id:'tee',fit:90,why:'w'}]}))};if(p.startsWith('Compare'))return{traits:['t'],message:['m'],avoid:[],scout:'s',kind:'buyer'};return[]};
globalThis.fetch=async(i,o={})=>{const q=new Request(i,o),u=new URL(q.url),b=await q.text();
 if(u.host==='sb.test'){if(u.pathname==='/auth/v1/user')return q.headers.get('authorization')==='Bearer good'?J({id:A,aud:'authenticated'}):J({msg:'bad'},401);try{return await rest(u,q.method,q.headers,b)}catch(e){return J({message:e.message,code:e.code},400)}}
 if(u.host==='api.anthropic.com')return J({stop_reason:'end_turn',usage:{input_tokens:1},content:[{type:'text',text:'```json\n'+JSON.stringify(answer(JSON.parse(b).messages[0].content))+'\n```'}]});
 if(u.host==='host.test'){builds.push(q.method);return J({})}
 if(u.host==='challenges.cloudflare.com')return J({success:JSON.parse(b).response==='good'});
 if(u.host==='api.resend.com'){if(mailDown)return J({},500);mails.push(JSON.parse(b));return J({id:'m'})}throw new Error('unexpected '+u)};
globalThis.Supabase={ai:{Session:class{run(s){return Promise.resolve(Array.from({length:384},(_,i)=>((s.charCodeAt(i%s.length)*(i+7))%97)/97))}}}};
const jobs=[];globalThis.EdgeRuntime={waitUntil:p=>jobs.push(p)};const F={};let last;Deno.serve=f=>{last=f};
for(const n of['ask','send-email','inbound-mail','ingest-sheet','run-agents','enquiry','site-content','publish-site']){await import(`../supabase/functions/${n}/index.ts`);F[n]=last}
const call=async(n,b,h={})=>{const r=await F[n](new Request('http://x',{method:'POST',body:JSON.stringify(b),headers:h}));return[r.status,await r.json()]},hk={'x-hook-secret':'hook'},au={authorization:'Bearer good'};
const all=async c=>(await pg.query('select id,data from public.records where collection=$1',[c])).rows;
assert.equal((await call('run-agents',{}))[0],401);assert.equal((await call('ask',{workspace:w,prompt:'x'}))[0],401);assert.equal((await call('ask',{workspace:'00000000-0000-4000-8000-0000000000ff',prompt:'x'},au))[0],403);
const rows=[['Name','Email','About','Status'],['Tideway','t@tx.co','boxing club','New'],['Fern','f@fx.co','boxing shop','Contacted'],['Moss','m@mx.co','hotel','Interested'],['Oak','o@ox.co','club','Interested'],['Ash','a@ax.co','club','Won']];
let r=await call('ingest-sheet',{workspace:w,sheet:{id:'abc',name:'Buyers'},tabs:[{name:'B',rows}]},hk);assert.deepEqual(r,[200,{added:5,updated:0,orders:0,products:0}]);
r=await call('ingest-sheet',{workspace:w,sheet:{id:'abc',name:'Buyers'},tabs:[{name:'B',rows}]},hk);assert.equal(r[1].added,0);
const fern=(await all('leads')).find(l=>l.data.name==='Fern');await pg.query("select public.merge_record($1,'leads',$2,$3)",[w,fern.id,JSON.stringify({thread:[{dir:'out',text:'hello',at:new Date(Date.now()-864e5).toISOString()}]})]);
assert.equal((await call('inbound-mail',{workspace:w,id:'<1@x>',sender:'Fern <F@fx.co>',subject:'Re',text:'yes please'},hk))[0],200);
await pg.query("insert into public.records values($1,'app','settings',$2)",[w,JSON.stringify({autoTeam:true,review:false,team:[{name:'Mina',email:'mina@x.co',role:'both'}]})]);
await pg.query("insert into public.records values($1,'products','tee',$2)",[w,JSON.stringify({name:'Tee',brand:'B',price:10})]);
assert.equal((await call('run-agents',{},hk))[0],202);await Promise.all(jobs);
const L=Object.fromEntries((await all('leads')).map(l=>[l.data.name,l.data]));assert.equal(L.Fern.stage,'talking');assert.equal(L.Fern.positive,true);assert.equal(L.Tideway.score,80);assert.equal(L.Tideway.segment,'Clubs');assert.equal(L.Tideway.match[0].id,'tee');
const D=(await all('drafts')).map(d=>d.data);assert.ok(D.some(d=>d.kind==='reply'));assert.ok(D.some(d=>d.kind==='first'));assert.equal((await all('app')).find(a=>a.id==='memory').data.count,4);
jobs.length=0;await pg.query("insert into public.records values($1,'tasks','job1',$2)",[w,JSON.stringify({who:'agent:follow',title:'Write follow-ups',due:new Date().toISOString().slice(0,10),time:'00:00',status:'open'})]);
assert.equal((await call('run-agents',{jobs:true},hk))[0],202);await Promise.all(jobs);assert.equal((await all('tasks')).find(t=>t.id==='job1').data.status,'done');
assert.ok((await all('tasks')).length>=1);assert.deepEqual([...new Set(mails.map(m=>m.to[0]))],['mina@x.co'],'the daily run may only email the team');
assert.ok((await pg.query('select count(*)::int n from public.lead_vectors')).rows[0].n===5);
const mail=(to)=>call('send-email',{workspace:w,to,subject:'s',body:'b'},au);assert.equal((await mail('t@tx.co'))[0],200);assert.equal((await mail('stranger@x.co'))[0],403);
await pg.query("update public.records set data=data||'{\"optOut\":true}' where data->>'name'='Tideway'");assert.equal((await mail('T@tx.co'))[0],403);
assert.deepEqual(await call('ask',{workspace:w,prompt:'Compare'},au),[200,{value:{traits:['t'],message:['m'],avoid:[],scout:'s',kind:'buyer'}}]);
// Website: briefs, public content and rebuilds
mails.length=0;const site={origin:'https://site.test','x-forwarded-for':'1.1.1.1'},good={workspace:w,name:'Ann <b>',email:'Ann@v.co',goal:'A new site',services:['Graphic design'],source:{from:'instagram',campaign:'c1'}};
const raw=async(n,req)=>{const r=await F[n](new Request('http://x/?workspace='+w,req));return[r.status,r.status===204?null:await r.json().catch(()=>null),r.headers]};
let e=await call('enquiry',{...good,email:'nope',goal:''},site);assert.equal(e[0],422);assert.deepEqual(Object.keys(e[1].fields),['email','goal']);
assert.equal((await call('enquiry',good,{...site,origin:'https://evil.test'}))[0],403);assert.equal((await call('enquiry',{...good,workspace:'00000000-0000-4000-8000-0000000000ff'},site))[0],400);assert.equal((await call('enquiry',{...good,fn_extra:'bot'},site))[0],200);assert.equal((await raw('enquiry',{method:'POST',body:'{'}))[0],400);
const web=async()=>(await all('leads')).filter(l=>l.data.web);assert.equal((await web()).length,0,'none of those saved anything');
await pg.query("insert into public.records values($1,'app','enquiries',$2)",[w,JSON.stringify({notify:'team@studio.co'})]);
e=await call('enquiry',good,site);assert.equal(e[0],200);const ref=e[1].ref;let L1=await web();assert.equal(L1.length,1);assert.equal(L1[0].data.origin.ref,ref);assert.equal(L1[0].data.legal,'person');assert.equal(L1[0].data.web.source.campaign,'c1');
assert.deepEqual(mails.map(m=>m.to[0]),['team@studio.co','ann@v.co']);assert.equal(mails[0].reply_to,'ann@v.co');assert.ok(!mails[1].text.includes('A new site')&&!mails[1].text.includes('Ann'),'the receipt never repeats typed words');
assert.equal((await call('enquiry',good,site))[1].ref,ref,'sending twice is one enquiry');assert.equal((await web()).length,1);
mails.length=0;await call('enquiry',{...good,goal:'Something else'},{...site,'x-forwarded-for':'2.2.2.2'});assert.deepEqual(mails.map(m=>m.to[0]),['team@studio.co'],'one receipt a day for each address');
mailDown=true;e=await call('enquiry',{...good,email:'bo@v.co'},{...site,'x-forwarded-for':'3.3.3.3'});mailDown=false;assert.equal(e[0],200);assert.ok((await web()).some(l=>l.data.email==='bo@v.co'),'a failed email never loses a brief');
await pg.query("insert into public.records values($1,'suppress','s1',$2)",[w,JSON.stringify({key:'d:cy.co'})]);mails.length=0;await call('enquiry',{...good,email:'cy@cy.co'},{...site,'x-forwarded-for':'3.3.3.3'});assert.equal((await web()).find(l=>l.data.email==='cy@cy.co').data.optOut,true);assert.deepEqual(mails.map(m=>m.to[0]),['team@studio.co']);
const st=[];for(let i=0;i<7;i++)st.push((await call('enquiry',{...good,goal:'g'+i,email:`x${i}@v.co`},{...site,'x-forwarded-for':'9.9.9.9'}))[0]);assert.deepEqual(st,[200,200,200,200,200,429,429]);
Deno.env.set('TURNSTILE_SECRET','t');assert.equal((await call('enquiry',{...good,goal:'t1',bot:'bad'},{...site,'x-forwarded-for':'4.4.4.4'}))[0],400);assert.equal((await call('enquiry',{...good,goal:'t1',bot:'good'},{...site,'x-forwarded-for':'4.4.4.4'}))[0],200);
const reply=(to,kind)=>call('send-email',{workspace:w,to,subject:'s',body:'b',kind},au);assert.equal((await reply('ann@v.co','first'))[0],403);assert.equal((await reply('ann@v.co','reply'))[0],200);assert.equal((await reply('cy@cy.co','reply'))[0],403);
const put=(id,d)=>pg.query("insert into public.records values($1,'content',$2,$3)",[w,id,JSON.stringify(d)]);await put('a',{type:'work',slug:'one',state:'published',kind:'concept',title:'One',posts:[{text:'private'}],notes:'private'});await put('b',{type:'work',slug:'two',state:'draft',title:'Secret draft'});await put('c',{type:'work',slug:'three',state:'published',kind:'client',title:'No permission'});await pg.query("insert into public.records values($1,'app','site',$2)",[w,JSON.stringify({studio:'FN',secret:'x'})]);
const c=await raw('site-content',{method:'GET',headers:{origin:'https://www.site.test'}});assert.equal(c[2].get('access-control-allow-origin'),'https://www.site.test');assert.deepEqual(c[1],{site:{studio:'FN'},work:[{title:'One',kind:'concept',id:'one'}],journal:[],campaigns:[]});
assert.equal((await call('publish-site',{workspace:w}))[0],401);assert.deepEqual(await call('publish-site',{workspace:w},au),[200,{started:true}]);assert.deepEqual(builds,['POST']);
// The agents load the do-not-contact list, and a brief never becomes cold outreach
jobs.length=0;await pg.query("delete from public.records where collection='drafts'");await call('run-agents',{},hk);await Promise.all(jobs);const ids=new Set((await web()).map(l=>l.id));assert.ok(!(await all('drafts')).some(d=>ids.has(d.data.leadId)));
console.log('functions: all checks passed');Deno.exit(0);
