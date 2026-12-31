(()=>{
 const dlg=document.getElementById('zoom');
 if(!dlg?.showModal)return;
 const list=Array.from(document.querySelectorAll('a.art')), pic=dlg.querySelector('img');
 let idx=0,origin,point;
 function show(i){
   idx=(i+list.length)%list.length;
   const a=list[idx],img=a.querySelector('img');
   pic.alt=img.alt;pic.src=a.href;
   dlg.querySelector('output').textContent=(idx+1)+' / '+list.length;
   dlg.querySelector('.caption').textContent=a.dataset.caption;
 }
 function close(){
   if(history.state?.serviceViewer){history.back();return}
   dlg.close();
 }
 list.forEach((a,i)=>a.addEventListener('click',e=>{
   if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   e.preventDefault();origin=a;show(i);dlg.showModal();
   history.pushState({serviceViewer:true},'',location.href);
 }));
 window.addEventListener('popstate',()=>{if(dlg.open)dlg.close()});
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
 dlg.addEventListener('close',()=>{origin?.focus({preventScroll:true});pic.removeAttribute('src')});
 dlg.querySelector('.close').onclick=close;
 dlg.querySelector('.back').onclick=()=>show(idx-1);
 dlg.querySelector('.next').onclick=()=>show(idx+1);
 dlg.addEventListener('keydown',e=>{if(e.key==='ArrowRight')show(idx+1);if(e.key==='ArrowLeft')show(idx-1)});
 pic.addEventListener('touchstart',e=>{point=e.touches.length===1?e.touches[0]:null},{passive:true});
 pic.addEventListener('touchend',e=>{
   if(!point||e.touches.length||window.visualViewport?.scale>1.05)return;
   const dx=e.changedTouches[0].clientX-point.clientX,dy=e.changedTouches[0].clientY-point.clientY;
   if(Math.abs(dx)>Math.max(42,Math.abs(dy)*1.4))show(idx+(dx>0?-1:1));point=null;
 },{passive:true});
})();
