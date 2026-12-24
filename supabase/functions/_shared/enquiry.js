// Built from src/shared/enquiry.mjs by build.mjs. Edit that file, not this one.
// Rules for a brief sent from the website. Used by the enquiry function and by the preview, so both behave the same.
const cut=(v,n)=>(typeof v==='string'?v:'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,n);
export const isEmail=e=>/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(e)&&e.length<=200;
export const BUDGETS=['Under £5,000','£5,000 to £15,000','£15,000 to £50,000','Over £50,000'];
export const TIMINGS=['As soon as possible','In 1 to 3 months','In 3 to 6 months','Just exploring'];
export function readEnquiry(b,services){
 b=b&&typeof b==='object'?b:{};const s=b.source&&typeof b.source==='object'?b.source:{};
 const v={name:cut(b.name,120),company:cut(b.company,120),email:cut(b.email,200).toLowerCase(),goal:cut(b.goal,4000),
  budget:BUDGETS.includes(b.budget)?b.budget:'',timing:TIMINGS.includes(b.timing)?b.timing:'',
  services:(Array.isArray(b.services)?b.services:[]).filter(x=>services.includes(x)),marketing:b.marketing===true,
  source:{from:cut(s.from,80),medium:cut(s.medium,80),campaign:cut(s.campaign,120),referrer:cut(s.referrer,120),landing:cut(s.landing,200)}};
 const errors={};if(!v.name)errors.name='Enter your name.';
 if(!v.email)errors.email='Enter your email address so we can reply.';else if(!isEmail(v.email))errors.email='Check the email address. It should look like name@company.com.';
 if(!v.goal)errors.goal='Tell us your goal in a sentence or two.';
 return{v,errors,ok:!Object.keys(errors).length}}
export function newRef(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',r=crypto.getRandomValues(new Uint8Array(7));return'FN-'+[...r].map(x=>c[x%32]).join('')}
// The enquiry as a lead in the sales app. It arrives as a message from them, so the app treats it as
// something to answer and never as someone to send cold outreach to.
export function toLead(v,ref,at,blocked=false){
 return{kind:'client',stage:'replied',score:null,name:v.company||v.name,person:v.name,email:v.email,
  about:[v.services.length&&'Wants: '+v.services.join(', '),v.budget&&'Budget: '+v.budget,v.timing&&'Timing: '+v.timing,v.goal.slice(0,600)].filter(Boolean).join('. '),
  reply:v.goal.slice(0,140),lastTouch:at,
  // A brief is a request for an answer, not permission to send marketing.
  legal:v.marketing?'consent':v.company?'':'person',...(v.marketing?{consentAt:at,consentHow:'Ticked the box on the website brief form'}:{}),
  origin:{how:'website',at,ref},web:{ref,services:v.services,budget:v.budget,timing:v.timing,source:v.source,owner:''},
  thread:[{dir:'in',at,channel:'form',text:v.goal}],
  ...(blocked?{optOut:true,suppressed:'On the do-not-contact list, but wrote to you through the website'}:{})}}
export function duplicateOf(leads,v,at){return leads.find(l=>l.origin?.how==='website'&&l.email===v.email&&l.thread?.[0]?.text===v.goal&&new Date(at)-new Date(l.origin.at)<6e5)}

export const SERVICE_NAMES=["Media and marketing","Graphic design","Brand and imagery","Physical and digital","Commercial intelligence"];
export const DEFAULT_ENQ={"notify":"","autoReply":true,"replyText":"Hi {name},\n\nThank you for your brief ({ref}). We have read it and would like to set up a 30-minute call to understand your goals.\n\nWhich day suits you this week?\n\n{you}"};
