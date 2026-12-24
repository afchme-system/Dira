// Menu, brief form and where-did-they-come-from. Runs on every page of the website.
const fnSite={
 start(o={}){document.documentElement.classList.add('js');const d=document,B=d.body.dataset,mem={get:k=>{try{return JSON.parse(sessionStorage.getItem(k))}catch{return null}},set:(k,v)=>{try{v==null?sessionStorage.removeItem(k):sessionStorage.setItem(k,JSON.stringify(v))}catch{}}};
  const q=new URLSearchParams(o.search??location.search),path=o.path??location.pathname;
  // First arrival in this tab: advert or link tags win, otherwise the site they came from
  let src=mem.get('fn.src');const from=q.get('utm_source')||q.get('from');
  if(!src||from){let ref='';try{ref=d.referrer&&new URL(d.referrer).host!==location.host?new URL(d.referrer).hostname:''}catch{}src={from:from||'',medium:q.get('utm_medium')||'',campaign:q.get('utm_campaign')||'',referrer:ref,landing:path};mem.set('fn.src',src)}
  const m=d.querySelector('.menu'),n=d.getElementById('nav');if(m){const set=on=>{n.classList.toggle('open',on);m.setAttribute('aria-expanded',on);m.setAttribute('aria-label',on?'Close menu':'Open menu')};m.onclick=()=>set(!n.classList.contains('open'));m.closest('header').onkeydown=e=>{if(e.key==='Escape'&&n.classList.contains('open')){set(false);m.focus()}}}
  const f=d.getElementById('brief');if(!f)return;const E=f.elements,out=d.getElementById('result'),bt=f.querySelector('button[type=submit]'),FL=['name','email','goal'];
  const read=()=>({services:[...f.querySelectorAll('[name=service]:checked')].map(x=>x.value),...Object.fromEntries(['name','company','email','budget','timing','goal'].map(k=>[k,E[k].value])),marketing:E.marketing.checked});
  const sv=mem.get('fn.brief');if(sv){for(const k of['name','company','email','budget','timing','goal'])if(sv[k])E[k].value=sv[k];E.marketing.checked=!!sv.marketing;for(const x of f.querySelectorAll('[name=service]'))if(sv.services?.includes(x.value))x.checked=true}
  const want=q.get('service');if(want)for(const x of f.querySelectorAll('[name=service]'))if(x.dataset.k===want)x.checked=true;
  let busy=false;const err=(k,t)=>{d.getElementById('e-'+k).textContent=t;t?E[k].setAttribute('aria-invalid','true'):E[k].removeAttribute('aria-invalid')};
  const say=(t,bad)=>{out.hidden=false;out.className='result'+(bad?' bad':'');out.textContent=t;out.focus()};
  let slow;f.oninput=e=>{clearTimeout(slow);slow=setTimeout(()=>{if(!busy)mem.set('fn.brief',read())},250);if(FL.includes(e.target.name)&&E[e.target.name].getAttribute('aria-invalid'))err(e.target.name,'')};
  const check=v=>{const x={};if(!v.name.trim())x.name='Enter your name.';if(!v.email.trim())x.email='Enter your email address so we can reply.';else if(!/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(v.email.trim()))x.email='Check the email address. It should look like name@company.com.';if(!v.goal.trim())x.goal='Tell us your goal in a sentence or two.';return x};
  if(B.turnstile&&!o.send){const s=d.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;s.onload=()=>{f._bot=turnstile.render('#bot',{sitekey:B.turnstile})};d.head.append(s)}
  const send=o.send||(async v=>{if(!B.endpoint)throw Error('This form is not connected yet, so your brief was not sent.');let r;try{r=await fetch(B.endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)})}catch{throw Error('We could not reach the server. Your brief is still here: check your connection and try again.')}const j=await r.json().catch(()=>({}));if(!r.ok){const x=Error(j.error||'Something went wrong and your brief was not sent. Please try again.');x.fields=j.fields;throw x}return j});
  f.onsubmit=async e=>{e.preventDefault();if(busy)return;const v=read(),x=check(v);out.hidden=true;for(const k of FL)err(k,x[k]||'');const k=FL.find(k=>x[k]);if(k){E[k].focus();return}
   busy=true;bt.disabled=true;bt.textContent='Sending…';
   try{const r=await send({...v,workspace:B.workspace,source:{...src,...(B.campaign?{campaign:src.campaign||B.campaign}:{})},fn_extra:E.fn_extra.value,bot:f._bot!=null&&window.turnstile?turnstile.getResponse(f._bot):''});
    clearTimeout(slow);f.reset();mem.set('fn.brief',null);say(`Thank you. We have your brief and will reply within ${B.reply}. Your reference is ${r.ref}.`)}
   catch(x){for(const k of FL)if(x.fields?.[k])err(k,x.fields[k]);say(x.message,true)}
   if(f._bot!=null&&window.turnstile)turnstile.reset(f._bot);busy=false;bt.disabled=false;bt.textContent='Send brief'}}};
if(!window.FN_PREVIEW)fnSite.start();
