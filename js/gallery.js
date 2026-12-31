// Axis lock keeps a vertical reading gesture, pinch or zoomed pan out of the pager.
// Mouse drag also works in a scaled phone preview on a desktop.
function phoneLayout() { return matchMedia('(max-width: 700px), (max-height: 490px) and (orientation: landscape)').matches; }
function lessMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
function pageGesture(area, {step, enabled, drag, restore, dismiss, handle = false}) {
  let track, blockClick = false;
  function reset() {
    if (track?.axis === 'down') dismiss.style.removeProperty('translate');
    if (track?.axis === 'x') restore?.();
    track = null;
  }
  function start(point, event) {
    reset();
    blockClick = false;
    if (!point || (enabled && !enabled()) || (window.visualViewport?.scale || 1) > 1.01 ||
        (handle && event.target.closest('button,a,input'))) return;
    if (point.clientX < 16 || point.clientX > innerWidth - 16) return;
    track = {x:point.clientX, y:point.clientY, t:event.timeStamp, atTop:area.scrollTop <= 1};
  }
  function move(point,event,final=false) {
    if (!track) return;
    if (!point || (!track.pan && enabled && !enabled())) return reset();
    const dx = point.clientX-track.x, dy = point.clientY-track.y;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (!track.axis) {
      if (Math.max(ax,ay)<9) return;
      if (track.pan) track.axis='pan';
      else if (step && ax>ay*1.35) track.axis='x';
      else if (dismiss && track.atTop && area.scrollTop<=1 && dy>ax*1.5 && phoneLayout()) track.axis='down';
      else if(event.pointerType==='mouse' && dismiss && !handle) track.axis='pan';
      else return reset();
      blockClick = true;
    }
    if (event.cancelable) event.preventDefault();
    if (track.axis==='pan') {
      area.scrollLeft=track.left-dx;
      area.scrollTop=track.top-dy;
      return;
    }
    if (final || lessMotion()) return;
    if (track.axis==='down') dismiss.style.translate='0 '+Math.max(0,dy*.75)+'px';
    else drag?.(dx);
  }
  function finish(point,event) {
    if (!track) return;
    move(point,event,true);
    if (!track?.axis) return reset();
    const dx=point.clientX-track.x, dy=point.clientY-track.y;
    const fast = event.timeStamp-track.t < 240;
    const axis=track.axis;
    const offset=dismiss?.style.translate;
    reset();
    if (axis==='pan') return;
    if (axis==='down') {
      if (dy>=(fast?64:98) && dy>Math.abs(dx)*1.5) dismiss.close();
      else if (offset && !lessMotion()) dismiss.animate?.([{translate:offset},{translate:'0 0'}],{duration:170,easing:'ease-out'});
    } else if (Math.abs(dx)>=(fast?30:48) && Math.abs(dx)>Math.abs(dy)*1.25) {
      step(dx<0?1:-1,dx);
    }
  }
  area.addEventListener('touchstart',e=>start(e.touches.length===1 ? e.touches[0] : null,e),{passive:true});
  area.addEventListener('touchmove',e=>move(e.touches.length===1 ? e.touches[0] : null,e),{passive:false});
  area.addEventListener('touchend',e=>finish(e.changedTouches[0], e),{passive:false});
  area.addEventListener('touchcancel',reset,{passive:true});
  area.addEventListener('pointerdown',e=>{
    if (e.pointerType!=='mouse' || e.button!==0 || !phoneLayout()) return;
    start(e,e);
    // Touch pans magnified art natively. A mouse needs the same behaviour in the simulator.
    if (!track && dismiss && !handle && enabled && !enabled()) track={x:e.clientX,y:e.clientY,pan:true};
    if (track) {
      track.left=area.scrollLeft;
      track.top=area.scrollTop;
      e.target.setPointerCapture?.(e.pointerId);
    }
  });
  area.addEventListener('pointermove',e=>{if(e.pointerType==='mouse' && (e.buttons & 1)) move(e,e);});
  area.addEventListener('pointerup',e=>{if(e.pointerType==='mouse') finish(e,e);});
  area.addEventListener('pointercancel',e=>{if(e.pointerType==='mouse') reset();});
  area.addEventListener('dragstart',e=>{if(track) e.preventDefault();});
  area.addEventListener('click',e=>{
    if (blockClick && e.detail!==0) {e.preventDefault();e.stopImmediatePropagation();}
    blockClick=false;
  },true);
  dismiss?.addEventListener('close',reset);
}

function easeInSlide(el, direction, distance=35) {
  if (!phoneLayout() || lessMotion()) return;
  el.getAnimations?.().filter(a=>a.id==='slide-in').forEach(a=>a.cancel());
  el.animate?.([{translate:(direction*distance)+'px 0',opacity:.8},{translate:'0 0',opacity:1}],
               {id:'slide-in',duration:210,easing:'cubic-bezier(.16,.76,.35,1)'});
}

// The close controls and the browser's Back action return to the same card.
// A side-by-side preview must not insert entries into the outer page's history.
function showPortfolioViewer(viewer, opener) {
  const y = window.scrollY;
  const token = Date.now();
  let ownsEntry = false;
  function back() {
    if (viewer.open && history.state?.portfolioViewer !== token) {
      ownsEntry = false;
      viewer.close();
    }
  }
  viewer.showModal();
  if (self === top) {
    try {
      history.pushState({...history.state,portfolioViewer:token}, '', location.href);
      ownsEntry = true;
      window.addEventListener('popstate',back);
    } catch { /* Close and Escape still work without history. */ }
  }
  viewer.addEventListener('close', () => {
    window.removeEventListener('popstate',back);
    if (ownsEntry && history.state?.portfolioViewer === token) history.back();
    opener.focus({preventScroll:true});
    window.scrollTo({top:y,behavior:'instant'});
  },{once:true});
}

(() => {
  'use strict';
  const dialog = document.getElementById('gallery');
  if (!dialog?.showModal) return;
  const stage = dialog.querySelector('.gallery-stage');
  const image = stage.querySelector('img');
  const stack = stage.querySelector('.gallery-stack');
  const title = dialog.querySelector('h2');
  const thumbs = dialog.querySelector('.gallery-thumbs');
  const prev = dialog.querySelector('.gallery-prev');
  const next = dialog.querySelector('.gallery-next');
  const zoom = dialog.querySelector('.gallery-zoom');
  const count = dialog.querySelector('.gallery-count');
  const message = dialog.querySelector('.project-message');
  const ghost = stage.querySelector('.swipe-preview');
  let slides = [], current = 0, stacked = false, jumpTarget, trimmer = false;
  const track = document.querySelector('.trimmer-track');
  const shots = track ? [...track.querySelectorAll('.slot-shot img')] : [];
  function trackPosition(i,smooth) {
    if (!track?.clientWidth || !shots[i]) return;
    const delta=shots[i].closest('article').offsetLeft - shots[0].closest('article').offsetLeft;
    track.scrollTo({left:delta,behavior:smooth && !lessMotion() ? 'smooth':'instant'});
  }
  if (shots.length) {
    const nav = document.querySelector('.trimmer-nav');
    const [left,right] = nav.querySelectorAll('button');
    const status = nav.querySelector('span');
    const progress = nav.querySelector('i');
    let position=0;
    function updatePosition() {
      const stride=shots[1].closest('article').offsetLeft - shots[0].closest('article').offsetLeft;
      position=stride>0 ? Math.max(0, Math.min(shots.length-1,Math.round(track.scrollLeft/stride))) : 0;
      left.disabled = position===0;
      right.disabled = position===shots.length-1;
      const label=(position+1)+' / '+shots.length;
      if (label!==status.textContent) status.textContent=label;
      progress.style.setProperty('--progress', (position+1)/shots.length);
    }
    nav.hidden=false;
    track.classList.add('swipable');
    track.addEventListener('scroll',updatePosition,{passive:true});
    window.addEventListener('resize',updatePosition);
    left.onclick=()=>trackPosition(position-1,true);
    right.onclick=()=>trackPosition(position+1,true);
    updatePosition();
    // Native snap scrolling on a phone. Make mouse drags in the phone preview work too.
    let origin, moved=false;
    track.addEventListener('pointerdown', e=>{
      if(e.pointerType!=='mouse'||e.button!==0||!track.clientWidth) return;
      moved=false;
      origin={x:e.clientX, y:e.clientY, left:track.scrollLeft};
      e.target.setPointerCapture?.(e.pointerId);
    });
    track.addEventListener('dragstart',e=>{if(origin)e.preventDefault()});
    track.addEventListener('pointermove',e=>{
      if (!origin || e.pointerType!=='mouse') return;
      const dx=e.clientX-origin.x;
      if(!moved && Math.abs(dx)<9) return;
      if (!moved && Math.abs(e.clientY-origin.y)>Math.abs(dx)) {origin=null;return;}
      moved=true;
      track.classList.add('dragging');
      track.scrollLeft=origin.left-dx;
    });
    const release=()=>{
      origin=null;
      track.classList.remove('dragging');
    };
    track.addEventListener('pointerup',release);
    track.addEventListener('pointercancel',release);
    track.addEventListener('click',e=>{
      if(moved && e.detail){e.preventDefault();e.stopImmediatePropagation();}
      moved=false;
    },true);
  }

  function replaceAnchor(hash) {
    try { history.replaceState(history.state, '', '#' + hash); } catch {}
  }
  function collection(section) {
    const projects = [...section.querySelectorAll('.caseset')];
    const filters = section.querySelector('.project-filters');
    const buttons = [...filters.querySelectorAll('[data-filter]')];
    const more = section.querySelector('.more-projects');
    const status = section.querySelector('.filter-state');
    const batch = section.id === 'aplus' ? 4 : 8;
    let category = 'all', shown = batch;
    function refresh() {
      const matches = projects.filter(p => category === 'all' || p.dataset.category === category);
      const visible = new Set(matches.slice(0,shown));
      projects.forEach(p => {p.hidden = !visible.has(p);});
      buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.filter === category)));
      if (more) {
        more.hidden = shown >= matches.length;
        const remaining = Math.min(batch,Math.max(0,matches.length-shown));
        more.textContent = 'Show ' + remaining + (remaining === 1 ? ' more project' : ' more projects');
      }
      back.hidden = visible.size <= (section.id==='aplus'?2:4);
      status.textContent = 'Showing ' + visible.size + ' of ' + matches.length +
        (matches.length === 1 ? ' project.' : ' projects.');
      return matches;
    }
    function select(key) {
      category = key;
      shown = batch;
      refresh();
    }
    const anchor = () => section.id + (category === 'all' ? '' : '-' + category);
    filters.hidden = false;
    const grid = section.querySelector('.project-grid');
    function change(next) {
      if(!next) return;
      if(next.dataset.filter===category){replaceAnchor(anchor());return;}
      const dir=Math.sign(buttons.indexOf(next)-buttons.findIndex(b=>b.dataset.filter===category));
      select(next.dataset.filter);
      replaceAnchor(anchor());
      easeInSlide(grid,dir,14);
    }
    buttons.forEach(b => b.addEventListener('click', () => change(b)));
    pageGesture(filters,{
      enabled:phoneLayout,
      step:dir=>change(buttons[buttons.findIndex(b=>b.dataset.filter===category)+dir])
    });
    const back = document.createElement('button');
    back.type='button';
    back.className='to-filters';
    back.textContent='Categories ↑';
    back.setAttribute('aria-label','Back to '+(section.id==='aplus'?'A+':'work')+' categories');
    back.onclick=()=>{
      buttons.find(b=>b.dataset.filter===category)?.focus({preventScroll:true});
      filters.scrollIntoView({block:'start',behavior:lessMotion()?'instant':'smooth'});
    };
    const actions = document.createElement('div');
    actions.className='project-actions';
    more.before(actions);
    actions.append(more,back);
    more?.addEventListener('click', () => {
      const old = shown;
      shown += batch;
      const nextProject = refresh()[old];
      nextProject?.querySelector('a').focus({preventScroll:true});
      if (nextProject && nextProject.getBoundingClientRect().top > innerHeight-120)
        nextProject.scrollIntoView({block:'start'});
    });
    projects.forEach(p => p.querySelector('a').addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      open(p);
    }));
    refresh();

    // Preserve direct links to projects, including those outside the first batch.
    return function follow(id) {
      const project = projects.find(p => p.id === id);
      if (project) {
        category=project.dataset.category;
        const position=projects.filter(p => p.dataset.category === category).indexOf(project);
        shown=Math.ceil((position+1)/batch)*batch;
        refresh();
        replaceAnchor(anchor());
        project.scrollIntoView({behavior:'instant',block:'center'});
        open(project);
      } else if (id.startsWith(section.id + '-')) {
        const key = id.slice(section.id.length+1);
        if (!buttons.some(b => b.dataset.filter === key)) return;
        select(key);
        section.scrollIntoView({behavior:'instant'});
      } else if (id === section.id) {
        select('all');
        section.scrollIntoView({behavior:'instant'});
    }
    };
  }

  function magnify(expanded, point) {
    const bounds = stage.getBoundingClientRect();
    const x = point ? point.clientX-bounds.left : bounds.width/2;
    const y = point ? point.clientY-bounds.top : bounds.height/2;
    const target = stacked ? stack : image;
    const rect = target.getBoundingClientRect();
    const scale = stacked || stage.classList.contains('long-page') ? 1 : Math.min(1,rect.width/target.naturalWidth,rect.height/target.naturalHeight);
    const height = stacked ? rect.height : (target.naturalHeight*scale || rect.height);
    const width = stacked ? rect.width : (target.naturalWidth*scale || rect.width);
    const fx = (stage.scrollLeft+x-(rect.width-width)/2)/width;
    // With several panels in view the centre can be in a neighbouring panel.
    // Zoom buttons focus the chosen module. Tapping the art focuses that point.
    const panel = stacked && stack.children[current];
    const fy = stacked && !point && panel && panel.offsetHeight < stage.clientHeight ?
      (panel.offsetTop+panel.offsetHeight/2)/height :
      (stage.scrollTop+y-(rect.height-height)/2)/height;
    stage.classList.toggle('magnified',expanded);
    zoom.setAttribute('aria-pressed',String(expanded));
    zoom.textContent = expanded ? 'Fit' : 'Zoom in';
    stage.tabIndex = stacked || expanded || stage.classList.contains('long-page') ? 0 : -1;
    stage.scrollLeft = expanded ? fx*target.offsetWidth-x : 0;
    stage.scrollTop = expanded || stacked || stage.classList.contains('long-page') ? fy*target.offsetHeight-y : 0;
    if (stacked) {
      jumpTarget = stage.scrollTop;
      if (point) indicate(moduleAt(fy*stack.offsetHeight),false);
    }
  }
  function moduleAt(offset) {
    const n=[...stack.children].findIndex(el => offset < el.offsetTop + el.offsetHeight);
    return n===-1?slides.length-1:n;
  }
  function indicate(index, userAction) {
    current = index;
    count.textContent = (index+1) + ' / ' + slides.length;
    prev.disabled = index === 0;
    next.disabled = index === slides.length-1;
    [...thumbs.children].forEach((el,i) => el.setAttribute('aria-pressed',String(i===index)));
    const active = thumbs.children[index];
    thumbs.scrollLeft += active.getBoundingClientRect().left - thumbs.getBoundingClientRect().left
                          - (thumbs.clientWidth - active.clientWidth) / 2;
    if (trimmer) {
      title.textContent='VGR · '+shots[index].closest('article').querySelector('h3').textContent;
    }
    if (userAction) window.listingAnalytics?.gallerySlide?.(dialog.dataset.project);
  }
  function show(index,userAction,drag=0) {
    if (index < 0 || index >= slides.length) return;
    const direction=Math.sign(index-current);
    if (stacked) {
      const panel = stack.children[index];
      if(userAction && phoneLayout() && !lessMotion()) {
        panel.getAnimations?.().forEach(a=>a.cancel());
        panel.animate?.([{outlineColor:'var(--accent)'},{outlineColor:'transparent'}],{duration:850});
      }
      stage.scrollTop = panel.offsetTop - Math.max(0,(stage.clientHeight-panel.offsetHeight)/2);
      jumpTarget = stage.scrollTop;
    } else {
      magnify(false);
      const longPage = !!slides[index].dataset.long;
      stage.classList.toggle('long-page',longPage);
      stage.tabIndex = longPage ? 0 : -1;
      stage.scrollTop=0;
      image.width=Number(slides[index].getAttribute('width'))||640;
      image.height=Number(slides[index].getAttribute('height'))||640;
      image.alt = slides[index].alt;
      image.src = slides[index].dataset.full;
      if(userAction && direction){
        const distance=drag ? Math.max(0,stage.clientWidth-Math.abs(drag)) : 42;
        easeInSlide(image,direction,distance);
      }
    }
    indicate(index,userAction);
  }
  stage.addEventListener('scroll',() => {
    if (!stacked || !slides.length || jumpTarget === stage.scrollTop) return;
    jumpTarget = null;
    const middle = moduleAt(stage.scrollTop + stage.clientHeight/2);
    const index = stage.scrollTop <= 1 ? 0 :
      stage.scrollTop + stage.clientHeight >= stage.scrollHeight-1 ? slides.length-1 : middle;
    if (current !== index && index>=0 && index<slides.length) indicate(index,true);
  },{passive:true});
  // Keep the first render small. Warm just the adjacent full-size image after the
  // current one is available, unless the device is saving data.
  const upcoming = new Image();
  upcoming.fetchPriority='low';
  image.addEventListener('load',()=>{
    if(!dialog.open || stacked || !phoneLayout() || navigator.connection?.saveData) return;
    const adjacent=slides[current+1]?.dataset.full;
    if(adjacent && adjacent!==upcoming.getAttribute('src')) upcoming.src=adjacent;
  });
  image.addEventListener('error', () => {
    const fallback = slides[current]?.getAttribute('src');
    if (fallback && fallback !== image.getAttribute('src')) image.src = fallback;
  });
  function open(p) {
    const trigger = p.querySelector('.project-cover');
    title.textContent = trigger.querySelector('h3').textContent;
    const chat = trigger.dataset.chat;
    message.hidden = !chat;
    if (chat) message.href = chat;
    else message.removeAttribute('href');
    display(p,trigger,0);
  }
  function display(p,trigger,initial) {
    trimmer=p===track;
    stage.classList.remove('long-page','magnified');
    stage.scrollTop=0;
    dialog.dataset.project = trimmer ? 'anatomy' : p.id;
    stacked = !trimmer && !!p.closest('#aplus');
    dialog.classList.toggle('has-stack',stacked);
    image.hidden = stacked;
    stack.hidden = !stacked;
    slides = trimmer ? shots : [...p.querySelector('template').content.querySelectorAll('img')];
    if(p.dataset.responsive) {
      const device=window.matchMedia('(max-width: 700px)').matches?'mobile':'desktop';
      slides=slides.filter(s=>s.dataset.version===device);
    }
    if(stacked && slides[0].hasAttribute('width')){
      const maxPanelWidth = Math.max(...slides.map(s=>Number(s.getAttribute('width'))));
      dialog.style.setProperty('--art-width',Math.max(800,maxPanelWidth+2)+'px');
    } else dialog.style.removeProperty('--art-width');
    dialog.querySelector('.gallery-controls').hidden=slides.length===1;
    dialog.classList.toggle('single-art',slides.length===1);
    thumbs.replaceChildren();
    slides.forEach((s,i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label',(stacked?'View module ':'View slide ') + (i+1));
      const thumb = new Image();
      thumb.src = s.dataset.previewSrc || s.getAttribute('src');
      thumb.alt = '';
      if (stacked) stack.append(s.cloneNode());
      btn.append(thumb);
      btn.addEventListener('click',() => show(i,true));
      thumbs.append(btn);
    });
    showPortfolioViewer(dialog, trigger);
    current = 0;
    zoom.textContent='Zoom in';
    zoom.setAttribute('aria-pressed','false');
    stage.tabIndex=stacked?0:-1;
    stage.scrollTo(0,0);
    show(initial,false);
  }
  // Reuse the same mobile controls and history entry for the six annotated slides.
  window.openTrimmerSlide = shot=>{
    if(!phoneLayout() || !shots.includes(shot)) return false;
    message.hidden=true;
    message.removeAttribute('href');
    shots.forEach(img=>img.dataset.full=img.getAttribute('src'));
    display(track,shot,shots.indexOf(shot));
    return true;
  };
  dialog.querySelectorAll('.gallery-close,.gallery-back').forEach(button => {
    button.onclick = () => dialog.close();
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (trimmer) {
      const last=current;
      requestAnimationFrame(()=>trackPosition(last,false));
    }
    trimmer=false;
    slides = [];
    jumpTarget = null;
    upcoming.removeAttribute('src');
    image.removeAttribute('src');
    stack.replaceChildren();
    thumbs.replaceChildren();
  });
  prev.onclick = () => show(current-1,true);
  next.onclick = () => show(current+1,true);
  dialog.addEventListener('keydown', e => {
    if (stage.classList.contains('magnified') && e.target === stage) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      show(current + (e.key === 'ArrowRight' ? 1 : -1),true);
    }
  });
  function pull(dx) {
    const neighbour=slides[current+(dx<0?1:-1)];
    const frame=stacked ? stack : image;
    const width=stage.clientWidth;
    const preview=neighbour && !stacked && !stage.classList.contains('long-page') && !neighbour.dataset.long;
    frame.style.translate=(preview?dx:Math.sign(dx)*Math.min(32,Math.abs(dx)*.16))+'px 0';
    ghost.hidden=!preview;
    if(preview){
      const src=neighbour.dataset.full;
      if(ghost.getAttribute('src')!==src) ghost.src=src;
      ghost.style.translate=(dx+(dx<0?1:-1)*width)+'px 0';
    }
  }
  function clearPull(){
    image.style.removeProperty('translate');
    stack.style.removeProperty('translate');
    ghost.hidden=true;
    ghost.removeAttribute('src');
  }
  pageGesture(stage,{
    enabled:()=>!stage.classList.contains('magnified') && !!slides.length,
    dismiss:dialog, drag:pull, restore:clearPull,
    step:(dir,dx)=>show(current+dir,true,stacked||stage.classList.contains('long-page')?0:dx)
  });
  pageGesture(dialog.querySelector('header'),{dismiss:dialog,handle:true});
  stage.addEventListener('click',e => {
    if (e.target.tagName === 'IMG') magnify(!stage.classList.contains('magnified'),e);
  });
  zoom.onclick = () => magnify(!stage.classList.contains('magnified'));
  const sections = [...document.querySelectorAll('#work,#aplus')].map(collection);
  const followHash = () => sections.forEach(follow => follow(location.hash.slice(1)));
  followHash();
  window.addEventListener('hashchange',followHash);
})();
