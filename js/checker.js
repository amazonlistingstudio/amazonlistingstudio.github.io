(() => {
 'use strict';
 const $=s=>document.querySelector(s), id=k=>document.getElementById(k);
 const results=id('check-results'), input=id('local'), sample=id('product-photo'), canvas=$('.paper canvas'), drop=$('.drop'), box=id('outline');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const size=canvas.width;
 let tick=0, measured=null;
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 function mode(value){
  $('.paper').style.setProperty('--extent',value);
  document.querySelectorAll('[data-size]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.size===value)));
  box.hidden=!measured||value!=='100%';
 }
 document.querySelectorAll('[data-size]').forEach(b=>b.onclick=()=>mode(b.dataset.size));
 function reset(){
  ++tick; input.value='';ctx.clearRect(0,0,size,size);
  sample.hidden=false;canvas.hidden=true;id('preview-label').textContent='Example · Mugler Angel';
  results.hidden=true;id('clear').hidden=true;measured=null;mode('100%');
  id('numbers').replaceChildren();id('feedback').textContent='';
 }
 id('clear').onclick=()=>{reset();id('choose').focus()};
 id('choose').onclick=id('again').onclick=()=>input.click();
 input.onchange=()=>{if(input.files.length)run(input.files[0]);};
 id('example').onclick=()=>run(null);
 for(const name of ['dragenter','dragover','dragleave','drop']){
  drop.addEventListener(name,ev=>{
   ev.preventDefault();drop.classList.toggle('over',name==='dragover'||name==='dragenter');
   if(name==='drop')run(ev.dataTransfer.files[0]||false);
  });
 }
 function result(label,value,hint){
  const row=document.createElement('div'), term=document.createElement('dt'),data=document.createElement('dd'),copy=document.createElement('p');
  term.textContent=label;data.textContent=value;copy.textContent=hint;
  data.append(copy);row.append(term,data);id('numbers').append(row);
 }
 function analyse(image,w,h){
  const factor=size/Math.max(w,h),xw=Math.max(1,Math.round(w*factor)),yh=Math.max(1,Math.round(h*factor));
  const left=Math.floor((size-xw)/2),top=Math.floor((size-yh)/2);
  ctx.drawImage(image,left,top,xw,yh);
  const a=ctx.getImageData(left,top,xw,yh).data;
  const rows=new Uint16Array(yh),cols=new Uint16Array(xw);
  let edge=0,white=0,near=0,transparent=0,ink=0;
  for(let y=0;y<yh;y++)for(let x=0;x<xw;x++){
   const k=(y*xw+x)*4,v=Math.min(a[k],a[k+1],a[k+2]),alpha=a[k+3];
   if(x===0||x===xw-1||y===0||y===yh-1){
    edge++;
    if(alpha<255)transparent++;
    if(alpha===255&&v===255)white++;
    if(alpha===255&&v>=246)near++;
   }
   if(alpha>128&&v<229){rows[y]++;cols[x]++;ink++}
  }
  const bounds=(arr,min)=>{
   let lo=arr.findIndex(n=>n>=min),hi=arr.length-1;
   while(hi>=0&&arr[hi]<min)hi--;
   return [lo,hi];
  };
  const [x0,x1]=bounds(cols,Math.max(3,Math.round(yh*.009))),[y0,y1]=bounds(rows,Math.max(3,Math.round(xw*.009)));
  const reliable=near/edge>.93&&transparent===0&&ink/(xw*yh)>.012&&x0>=0&&y0>=0&&x1>x0&&y1>y0;
  const fill=Math.round(Math.max(x1-x0+1,y1-y0+1)/size*100);
  if(reliable){
   measured={left:x0+left,top:y0+top,width:x1-x0+1,height:y1-y0+1};
   for(const [k,v] of Object.entries(measured))box.style[k]=(v/size*100)+'%';
  }
  const long=Math.max(w,h),g=gcd(w,h);
  result('Resolution',w+' × '+h+' px',long<1000?'Try exporting from a larger original. Aim for at least 1,000 px on the long side for zoom.':long>10000?'Check the file dimensions against your category limits before upload.':'The long side reaches the 1,000 px zoom target. Check sharpness at full resolution.');
  result('Aspect ratio',(w/g)+':'+(h/g),w===h?'This image fits a square preview.':'The preview adds space '+(w>h?'above and below.':'on both sides.')+' Consider a square crop only if the entire product still fits.');
  result('Outer edge',transparent?'Transparency':white===edge?'White':Math.round(white/edge*100)+'% pure white',transparent?'Export with an opaque white background.':white===edge?'All sampled edge pixels are white. Check the areas around the product too.':'Inspect shadows and edges. For a standard main image, aim for RGB 255, 255, 255 outside the product.');
  result('Estimated fill',reliable?'≈ '+fill+'%':'Check manually',!reliable?'The background or contrast makes a reliable outline difficult. Check the product at phone size.':fill<85?'Try a tighter crop toward 85% of the frame. Keep the whole item visible.':fill>=99?'Check that the crop leaves every edge of the product intact.':'The estimated span reaches 85%. Check the outline against the actual product.');
 }
 async function run(file){
  reset();const job=tick;let tmp,object;
  const feedback=id('feedback');
  try{
   if(file===false||file&&(!/^image\/(jpeg|png|webp)$/.test(file.type)||!file.size))throw Error('Choose a JPG, PNG or WebP image.');
   if(file&&file.size>15*1024*1024)throw Error('Please use a file smaller than 15 MB.');
   feedback.textContent='Checking the image…';
   if(file){
    const header=new Uint8Array(await file.slice(0,12).arrayBuffer());
    const code=String.fromCharCode(...header);
    if(!(code.startsWith('\xff\xd8\xff')||code.startsWith('\x89PNG\r\n\x1a\n')||code.startsWith('RIFF')&&code.endsWith('WEBP')))throw Error('The image format does not match the file.');
    tmp=new Image();object=URL.createObjectURL(file);tmp.src=object;
   }else tmp=sample;
   await tmp.decode();
   if(job!==tick)return;
   const w=tmp.naturalWidth,h=tmp.naturalHeight;
   if(w*h>40000000||Math.max(w,h)>14000||Math.min(w,h)<2)throw Error('Choose a photo up to 40 megapixels and 14,000 px per side.');
   analyse(tmp,w,h);
   sample.hidden=true;canvas.hidden=false;mode('100%');
   id('preview-label').textContent=file?'Your image':'Example · Mugler Angel';
   id('which').textContent=file?'Your file · Checked locally':'Sample results · Mugler Angel';
   id('clear').hidden=false;results.hidden=false;
   feedback.textContent='Four checks complete. See the results below.';
   results.focus({preventScroll:true});results.scrollIntoView({block:'start',behavior:'instant'});
  }catch(err){
   if(job!==tick)return;
   reset();feedback.textContent=err.constructor===Error?err.message:'Could not open this image. Try another JPG, PNG or WebP.';
  }finally{if(object)URL.revokeObjectURL(object)}
 }
})();
