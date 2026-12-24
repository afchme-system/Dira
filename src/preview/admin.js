// Preview only: stands in for the database, email and AI.
bar('Sample data. No email is sent, and AI answers are samples.','site.html','Open the website');
const doc=p=>({id:p.split('/').pop(),exists:Store.rows.has(p),data:()=>structuredClone(Store.rows.get(p))}),sub=g=>{Store.subs.add(g);setTimeout(g,0)};
const db={doc:p=>({set:async d=>Store.set(p,d),update:async d=>{if(!Store.rows.has(p))throw{message:'That item no longer exists.'};Store.set(p,{...Store.rows.get(p),...d})},delete:async()=>Store.del(p),onSnapshot:f=>sub(()=>f(doc(p)))}),
 collection:c=>({onSnapshot:f=>sub(()=>f({docs:[...Store.rows.keys()].filter(k=>k.startsWith(c+'/')).map(doc),metadata:{fromCache:false}}))})};
const first=n=>String(n||'').split(' ')[0]||'there',ai=async()=>({});ai.limits=async()=>({webSearch:true});
ai.json=async p=>{await new Promise(r=>setTimeout(r,600));const m=p.match(/<data>([\s\S]*)<\/data>/),d=m&&JSON.parse(m[1]),who=p.match(/Sign off with just (.*?)\./)?.[1]||'Alex';
 if(p.startsWith('Someone sent'))return{body:`Hi ${first(d.name)},\n\nThank you for your brief${d.services?.length?` about ${d.services.join(' and ').toLowerCase()}`:''}. I have read it, and it would help to know two things: who you most want to reach, and what you have already tried.\n\nCould we speak for 30 minutes this week?\n\n${who}`};
 if(p.startsWith('Score each'))return d.map((l,i)=>({id:l.id,fit:26-i%5,market:16,profile:14,need:4,contact:7,why:'Sample score: matches the offer, with no sign of timing'}));
 if(p.startsWith('Write three short posts'))return['Instagram','LinkedIn','Email'].map(where=>({where,text:`${d.title}\n\n${d.summary}\n\nTell us what you are working on.`}));
 if(p.startsWith('Write an article'))return{summary:'A sample summary. The live version writes this for you.',body:`This is a sample draft about "${d.title}". With an AI key connected, a full article appears here.\n\n## A first heading\n\nCheck every fact before you publish.`};
 if(p.startsWith('Write a brief'))return d.map(l=>({id:l.id,brief:'Sample brief: read their message and agree the next step.'}));
 if(p.startsWith('A lead has replied'))return{intent:/\bno\b|not interested/i.test(d.reply)?'no':'interested',summary:'Sample reading of the reply',answer:/\bno\b|not interested/i.test(d.reply)?'':'Thank you for getting back to me. Which day suits you for a call this week?\n\nAlex',order:null};
 if(p.startsWith('Search the web'))return[1,2,3].map(n=>({name:`Sample business ${n}`,city:'London',country:'UK',about:'A made-up result. The live version searches the web.',why:'Matches your brief',site:'',email:`hello@sample${n}.example.com`,source:`https://example.com/sample-${n}`}));
 if(p.startsWith('Match these'))return{groups:[{name:'Independent shops',what:'Buy a few pieces at a time'}],buyers:d.buyers.map(b=>({id:b.id,group:'Independent shops',products:d.products.slice(0,2).map(x=>({id:x.id,fit:70,why:'Sample match'}))}))};
 if(p.startsWith('Compare'))return{traits:['about to launch something'],message:['one clear question'],avoid:[],scout:'Small brands preparing a launch',kind:'client'};
 if(p.startsWith('Write a web search'))return{brief:'Small UK brands preparing to launch a product'};
 if(p.startsWith('Write '))return d.map(l=>({id:l.id,subject:`${l.name} and Future Nostalgia`,body:`Hi ${l.contactName||l.name+' team'},\n\nI saw that you are a ${String(l.sells||l.about||'business').toLowerCase()}. We are a design studio, and we help businesses prepare a launch: the brand, the packaging and the pages that sell it.\n\nWould a short call be useful?\n\n${who}`}));
 throw{message:'This preview has no sample answer for that. It works once your AI key is connected.'}};
const mcp={callTool:async(s,t)=>{if(['outlook_send_mail','outlook_email_search'].includes(t))return{content:[]};throw{message:'This is not part of the preview.'}}};
window.DIRA_BACKEND={preview:true,site:{publish:async()=>{await new Promise(r=>setTimeout(r,500))}},use:async n=>({db,sample:ai,mcp})[n]||null};
