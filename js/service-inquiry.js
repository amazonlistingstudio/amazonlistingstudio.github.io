(function(){
'use strict';
const form=document.querySelector('#inquiry');
const {request,product,email}=form.elements;
const feedback=form.querySelector('.status');
const draft=document.querySelector('#draft');
let fallback='';
draft.addEventListener('click',e=>{
 if(fallback){e.preventDefault();location.href=fallback}
});
const submit=form.querySelector('button[type=submit]');
let launch=false;
const buttonText=document.querySelector('#buttonText');
const params=new URLSearchParams(location.search);
const src=(params.get('src')||params.get('utm_source')||'direct').toLowerCase();
const source=/^(?:behance|website|direct|linkedin|youtube|partner|photo|tool|series|portfolio|brief)(?:-[a-z0-9]{1,14})?$/.test(src)?src:'direct';
const segment=source.split('-')[0];
const offers={
 review:['I’ll review your images and email you three written suggestions.','Request my review'],
 trial:['I’ll email you to confirm the brief, photos and timing for one supporting image.','Discuss one image'],
 agency:['I’ll email you to discuss your product, the images you need and your timeline.','Discuss my project']
};
const leads={
 brief:'Have an approved image brief? I’ll turn your client’s copy and photos into a gallery you can deliver under your own name.',
 photo:'I turn finished product photos into Amazon infographics you can offer alongside a shoot. You keep the client relationship.',
 tool:'I help your users turn recommendations from a listing report into finished gallery images, starting with one change.',
 series:'Selling a family of products? Start with one image for one product. I can adapt the approved design for the rest of the range.'
};
function selectOffer(){
 let [explain,label]=offers[request.value];
 if(launch && request.value==='review'){
  explain='Tell me what you’re launching. I’ll email you three ideas for your first Amazon images.';
  label='Get my three ideas';
 }
 document.querySelector('#explain').textContent=explain;
 buttonText.textContent=label;
}
function resetStatus(){
 if(form.getAttribute('aria-busy')==='true')return;
 feedback.textContent='';
 draft.hidden=true;
 submit.disabled=false;
 selectOffer();
}
if(Object.hasOwn(leads,segment) && document.querySelector('.splash #intro') && document.querySelector('.splash .actions a.button[href="#request"]')){
 document.querySelector('#intro').textContent=leads[segment];
 request.value=segment==='series'?'trial':'agency';
 const cta=document.querySelector('.splash .actions a.button[href="#request"]');
 cta.dataset.choice=request.value;
 cta.firstChild.textContent=segment==='series'?'Start with one image ':'Discuss a partnership ';
}
if(['review','trial','agency'].includes(params.get('request')))request.value=params.get('request');
selectOffer();
document.querySelectorAll('[data-choice]').forEach(a=>a.addEventListener('click',()=>{
 if(form.getAttribute('aria-busy')!=='true'){request.value=a.dataset.choice;resetStatus()}
}));
form.addEventListener('input',()=>{product.setCustomValidity('');resetStatus()});
request.addEventListener('change',resetStatus);
function cleanProduct(raw){
 let v=raw.trim();
 if(/^[a-z0-9]{10}$/i.test(v))return v.toUpperCase();
 try{
  const shared=v.match(/https:\/\/[^\s]+/gi);
  if(shared?.length===1 && !/^https?:/i.test(v)) v=shared[0];
  if(/^(?:(?:www\.|m\.)?amazon\.|a\.co\/|amzn\.(?:to|eu|asia|in)\/)/i.test(v))v='https://'+v;
  const url=new URL(v);
  if(url.protocol!=='https:'||url.port||url.username||url.password)return '';
  const short=url.origin+url.pathname.replace(/\/$/,'');
  if(/^https:\/\/(?:(?:a\.co|amzn\.(?:eu|asia|in))\/d\/|amzn\.to\/)[A-Za-z0-9_-]{3,48}$/.test(short))return short;
  if(!/^(?:(?:www|m|smile)\.)?amazon\.(?:com|ca|co\.uk|com\.au|de|fr|es|it|nl|in|se|pl|co\.jp|com\.mx|com\.br|ae|sa|sg|co\.za|com\.be|ie|com\.tr|eg)$/.test(url.hostname))return '';
  const id=url.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d|product)\/([a-z0-9]{10})(?:\/|$)/i);
  if(id)return url.origin+'/dp/'+id[1].toUpperCase();
 }catch{}
 return '';
}
form.addEventListener('submit',async e=>{
 e.preventDefault();
 if(submit.disabled)return;
 const brief=product.value.trim();
 const cleaned=launch?(/^[^\u0000-\u001f\u007f<>]{2,140}$/u.test(brief)?'new:'+brief:''):cleanProduct(brief);
 const payload={request:request.value,product:cleaned,email:email.value.trim(),company:form.elements.company.value};
 // Optional attribution. Failure or refusal of analytics must never block a request.
 try{
  const context=window.listingAnalytics?.inquiry?.();
  if(context&&/^[0-9a-f]{32}$/.test(context.visit)&&typeof context.source==='string'){
   payload.visit=context.visit;
   payload.source=context.source;
  }
 }catch{}
 if(!payload.product){
  product.setCustomValidity(launch?'Please enter a product name or a short description.':'Enter an Amazon link, a short Amazon share link or a 10-character ASIN.');
  product.reportValidity();return;
 }
 const subject=request.options[request.selectedIndex].text;
 fallback='mailto:hello@deyartsdesign.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent('Hi Andrey,\nI’m interested in '+subject+'.\nMy product is '+(launch?brief:payload.product)+'\nReply to '+email.value);
 draft.hidden=true;
 form.setAttribute('aria-busy','true');
 for(const field of form.elements)field.disabled=true;
 feedback.textContent='Sending…';
 let ok=false;
 const controller=new AbortController();
 const limit=setTimeout(()=>controller.abort(),16000);
 try{
  const result=await fetch(form.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!result.ok||!(await result.json()).ok)throw Error('unconfirmed');
  ok=true;
  try{window.listingAnalytics?.received()}catch{}
  feedback.textContent='Thanks! I’ve received your request. I’ll reply by email.';
  buttonText.textContent='Request received';
 }catch{
  feedback.textContent='I couldn’t confirm delivery. Use the link below to send your request by email.';
  draft.hidden=false;
 }finally{
  clearTimeout(limit);
  form.removeAttribute('aria-busy');
  for(const field of form.elements)field.disabled=false;
  if(ok){product.value=''; email.value='';values=['',''];fallback='';}
  submit.disabled=ok;
 }
});
const mode=form.querySelector('.mode-switch');
const textLabel=mode.previousElementSibling;
let values=['',''];
function switchMode(next){
 values[Number(launch)]=product.value;
 launch=next;
 product.setCustomValidity('');
 product.value=values[Number(launch)];
 product.maxLength=launch?140:1500;
 product.placeholder=launch?'e.g. Unscented hand cream':'Paste an Amazon link or ASIN';
 textLabel.textContent=launch?'Your product':'Amazon link or ASIN';
 mode.textContent=launch?'Use a listing link':'Not on Amazon yet?';
 resetStatus();
}
mode.addEventListener('click',()=>{switchMode(!launch);product.focus()});
})();
