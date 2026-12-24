// node build.mjs: makes dist/site (public website), dist/admin (private admin) and dist/preview (both, with sample data, no accounts needed).
import {readFileSync as r,writeFileSync as w,mkdirSync,rmSync,cpSync} from 'node:fs';import {dirname} from 'node:path';import {fileURLToPath} from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url)));
const env=process.env,file=JSON.parse(r(env.FN_CONFIG||'config.json','utf8')),cfg={siteUrl:env.SITE_URL||file.siteUrl,url:env.SUPABASE_URL||file.supabaseUrl,key:env.SUPABASE_PUBLISHABLE_KEY||file.publishableKey,workspace:env.WORKSPACE_ID||file.workspace,turnstile:env.TURNSTILE_SITE_KEY||file.turnstileSiteKey};
for(const k in cfg)cfg[k]=String(cfg[k]||'').trim().replace(/\/$/,'');
if(/^sb_secret_|service_role/.test(cfg.key)||(()=>{try{return JSON.parse(atob(cfg.key.split('.')[1])).role==='service_role'}catch{return false}})())throw Error('config: publishableKey holds a secret key. Use the publishable (anon) key.');
const out=process.env.FN_OUT||'dist',put=(p,t)=>{mkdirSync(dirname(out+'/'+p),{recursive:true});w(out+'/'+p,t)};
const src=f=>r('src/'+f,'utf8'),plain=t=>t.replace(/^import .*$/gm,'').replace(/^export\{.*?\};?/gm,'').replace(/^export (const|function|let)/gm,'$1').replace(/;export const/g,';const');
const css=src('site/site.css');
// Shared code as one plain script, for the admin and the preview
const LIB=`const FN=(()=>{\n${['shared/enquiry.mjs','site/art.mjs','site/content.mjs','site/render.mjs'].map(f=>plain(src(f))).join('\n')}\nreturn{readEnquiry,newRef,toLead,duplicateOf,isEmail,SERVICES,SLUG,DEFAULT_SITE,DEFAULT_ENQ,DEFAULT_JOURNAL,pages,shell,withDefaults,slugify,safeImg,PATHS,legalText}})();\n`;
const safe=t=>t.replace(/<\/script/gi,'<\\/script');
// 1. Public website
const {pages,shell}=await import('./src/site/render.mjs');const {DEFAULT_JOURNAL}=await import('./src/site/content.mjs');
let data={journal:DEFAULT_JOURNAL};
if(cfg.url&&cfg.workspace){const q=await fetch(`${cfg.url}/functions/v1/site-content?workspace=${cfg.workspace}`);if(!q.ok)throw Error(`Could not load the website content (${q.status}). The live site is unchanged. ${await q.text()}`);data=await q.json()}
else console.log('No backend in config.json yet: the site uses its starting content and the brief form cannot send.');
rmSync(out,{recursive:true,force:true});
const opt={siteUrl:cfg.siteUrl,workspace:cfg.workspace,turnstile:cfg.turnstile,endpoint:cfg.url?cfg.url+'/functions/v1/enquiry':''},P=pages(data);
for(const p of P)put('site'+(p.path.endsWith('/')?p.path+'index.html':p.path),shell(p,data,opt));
put('site/assets/site.css',css.replaceAll('FONTPATH','/assets/'));put('site/assets/site.js',src('site/site.js'));
for(const f of['inter.woff2','unbounded.woff2'])cpSync('src/fonts/'+f,out+'/site/assets/'+f);cpSync('src/site/icon.svg',out+'/site/assets/icon.svg');try{cpSync('src/site/share.png',out+'/site/assets/share.png')}catch{}
const pub=P.filter(p=>!p.noindex);
put('site/robots.txt',cfg.siteUrl?`User-agent: *\nAllow: /\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`:'User-agent: *\nDisallow: /\n');
if(cfg.siteUrl)put('site/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pub.map(p=>`<url><loc>${cfg.siteUrl}${p.path}</loc></url>`).join('\n')}\n</urlset>\n`);
const host=cfg.url?new URL(cfg.url).origin:'',sec=`  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  Strict-Transport-Security: max-age=31536000\n`;
put('site/_headers',`/*\n${sec}  Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' ${host}; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'\n/assets/*.woff2\n  Cache-Control: public, max-age=31536000, immutable\n`);
// 2. Private admin
const core=src('admin/core.js'),app=src('admin/app.js'),studio=src('admin/studio.js'),page=src('admin/page.html').replace('<dialog id="dlg"',()=>'<style>'+src('admin/theme-fn.css')+src('admin/studio.css')+'</style>\n<dialog id="dlg"');
const appJs='{\n'+LIB+`const SITE_CSS=${JSON.stringify(css)},SITE_URL=${JSON.stringify(cfg.siteUrl)};\n`+core+app.replace('/*STUDIO*/',()=>studio)+'}';
put('admin/index.html',page.replace('</head>','<meta name="robots" content="noindex"></head>')+['supabase.js','config.js','backend.js','app.js'].map(f=>`<script src="${f}"></script>`).join('')+'</body></html>');
put('admin/app.js',appJs);put('admin/config.js',`// Both values are safe to publish. Made by build.mjs from config.json.\nwindow.DIRA_CONFIG=${JSON.stringify({url:cfg.url,key:cfg.key})};\n`);
cpSync('admin/supabase.js',out+'/admin/supabase.js');cpSync('admin/backend.js',out+'/admin/backend.js');put('admin/robots.txt','User-agent: *\nDisallow: /\n');
put('admin/_headers',`/*\n${sec}  X-Robots-Tag: noindex\n  Cache-Control: no-cache\n  Content-Security-Policy: default-src 'self'; script-src 'self' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' ${host} ${host.replace(/^http/,'ws')}; frame-src 'self' about: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'\n`);
// 3. Preview of both, sharing sample data in the browser
const search='A preview of the Future Nostalgia studio website and its private admin. The website shows services, work, journal, campaign pages and a brief form; the admin handles enquiries, leads, an AI outbox, orders, website content and campaigns with sample data.';
put('preview/index.html',`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Future Nostalgia website and admin</title><meta name="claude:search" content="${search}"><style>html,body{height:100%;margin:0;background:#E9EAF2}iframe{display:block;border:0;width:100%;height:100%}</style></head><body><iframe src="site.html" title="Future Nostalgia website and admin" allow="clipboard-write"></iframe></body></html>\n`);
put('preview/site.html',`<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Future Nostalgia</title><meta name="claude:search" content="${search}"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Unbounded:wght@400;600;700&family=Inter:wght@400;500;600;700&display=swap"><style>${css.replace(/@font-face.*\n/g,'')}${src('preview/bar.css')}</style></head><body><div id="fnbar"></div><div id="page"></div><script>window.FN_PREVIEW=1</script><script>{\n${safe(LIB+src('preview/store.js')+src('site/site.js')+src('preview/site.js'))}}</script></body></html>`);
put('preview/admin.html',page.replace(/<title>.*?<\/title>/,'<title>Future Nostalgia admin</title>').replace('</head>',()=>`<style>${src('preview/bar.css')}</style></head>`).replace('</style></head><body>','</style></head><body><div id="fnbar"></div>')+`<script>{\n${safe(LIB+src('preview/store.js')+src('preview/admin.js'))}}</script><script>${safe(appJs)}</script></body></html>`);
// Files the server functions share with the pages
w('supabase/functions/_shared/core.js','// Built from src/admin/core.js by build.mjs. Edit that file, not this one.\n'+core+'\nexport {diraCore,newState,DEF,iso,mail,str,occurs,addDays,clockIn,instant};\n');
w('supabase/functions/_shared/enquiry.js','// Built from src/shared/enquiry.mjs by build.mjs. Edit that file, not this one.\n'+src('shared/enquiry.mjs')+`\nexport const SERVICE_NAMES=${JSON.stringify((await import('./src/site/content.mjs')).SERVICES.map(x=>x[1]))};\nexport const DEFAULT_ENQ=${JSON.stringify((await import('./src/site/content.mjs')).DEFAULT_ENQ)};\n`);
console.log(`Built ${P.length} website pages, the admin and the preview in ${out}/`);
