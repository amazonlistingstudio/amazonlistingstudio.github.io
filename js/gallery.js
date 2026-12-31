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
  let slides = [], current = 0, stacked = false, swipe, jumpTarget;

  function replaceAnchor(hash) {
    try { history.replaceState(history.state, '', '#' + hash); } catch {}
  }
  function collection(section) {
    const projects = [...section.querySelectorAll('.caseset')];
    const filters = section.querySelector('.project-filters');
    const buttons = [...filters.querySelectorAll('[data-filter]')];
    const more = section.querySelector('.more-projects');
    const status = section.querySelector('.filter-state');
    const batch = more ? 8 : projects.length;
    let category = 'all', shown = batch;
    function refresh() {
      const matches = projects.filter(p => category === 'all' || p.dataset.category === category);
      const visible = new Set(matches.slice(0,shown));
      projects.forEach(p => {p.hidden = !visible.has(p);});
      buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.filter === category)));
      if (more) {
        more.hidden = shown >= matches.length;
        more.textContent = 'Show ' + Math.min(batch,Math.max(0,matches.length-shown)) + ' more projects';
      }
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
    buttons.forEach(b => b.addEventListener('click', () => {
      select(b.dataset.filter);
      replaceAnchor(anchor());
    }));
    more?.addEventListener('click', () => {
      const old = shown;
      shown += batch;
      refresh()[old]?.querySelector('a').focus({preventScroll:true});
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
        select(project.dataset.category);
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
    const scale = stacked ? 1 : Math.min(rect.width/target.naturalWidth,rect.height/target.naturalHeight);
    const height = stacked ? rect.height : (target.naturalHeight*scale || rect.height);
    const width = stacked ? rect.width : (target.naturalWidth*scale || rect.width);
    const fx = (stage.scrollLeft+x-(rect.width-width)/2)/width;
    // With several panels in view the centre can be in a neighbouring panel.
    // Zoom buttons focus the chosen module. Tapping the art focuses that point.
    const fy = stacked && !point ? (current + 0.5)/slides.length :
      (stage.scrollTop+y-(rect.height-height)/2)/height;
    stage.classList.toggle('magnified',expanded);
    zoom.setAttribute('aria-pressed',String(expanded));
    zoom.textContent = expanded ? 'Fit' : 'Zoom in';
    stage.tabIndex = stacked || expanded ? 0 : -1;
    stage.scrollLeft = expanded ? fx*target.offsetWidth-x : 0;
    stage.scrollTop = expanded || stacked ? fy*target.offsetHeight-y : 0;
    if (stacked) {
      jumpTarget = stage.scrollTop;
      if (point) indicate(Math.max(0, Math.min(slides.length-1,Math.floor(fy*slides.length))),false);
    }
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
    if (userAction) window.listingAnalytics?.gallerySlide?.(dialog.dataset.project);
  }
  function show(index,userAction) {
    if (index < 0 || index >= slides.length) return;
    if (stacked) {
      const panel = stack.children[index];
      stage.scrollTop = panel.offsetTop - (stage.clientHeight-panel.offsetHeight)/2;
      jumpTarget = stage.scrollTop;
    } else {
      magnify(false);
      image.alt = slides[index].alt;
      image.src = slides[index].dataset.full;
    }
    indicate(index,userAction);
  }
  stage.addEventListener('scroll',() => {
    if (!stacked || !slides.length || jumpTarget === stage.scrollTop) return;
    jumpTarget = null;
    const step = stack.offsetHeight/slides.length;
    const middle = Math.floor((stage.scrollTop + stage.clientHeight/2)/step);
    const index = stage.scrollTop <= 1 ? 0 :
      stage.scrollTop + stage.clientHeight >= stage.scrollHeight-1 ? slides.length-1 : middle;
    if (current !== index && index>=0 && index<slides.length) indicate(index,true);
  },{passive:true});
  image.addEventListener('error', () => {
    const fallback = slides[current]?.getAttribute('src');
    if (fallback && fallback !== image.getAttribute('src')) image.src = fallback;
  });
  function open(p) {
    const trigger = p.querySelector('.project-cover');
    title.textContent = trigger.querySelector('h3').textContent;
    message.href = trigger.dataset.chat;
    dialog.dataset.project = p.id;
    stacked = !!p.closest('#aplus');
    dialog.classList.toggle('has-stack',stacked);
    image.hidden = stacked;
    stack.hidden = !stacked;
    slides = [...p.querySelector('template').content.querySelectorAll('img')];
    thumbs.replaceChildren();
    slides.forEach((s,i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-label',(stacked?'View module ':'View slide ') + (i+1));
      const thumb = new Image();
      thumb.src = s.getAttribute('src');
      thumb.alt = '';
      if (stacked) stack.append(s.cloneNode());
      btn.append(thumb);
      btn.addEventListener('click',() => show(i,true));
      thumbs.append(btn);
    });
    showPortfolioViewer(dialog, trigger);
    current = 0;
    if (stacked) magnify(false);
    stage.scrollTo(0,0);
    show(0,false);
  }
  dialog.querySelectorAll('.gallery-close,.gallery-back').forEach(button => {
    button.onclick = () => dialog.close();
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    slides = [];
    swipe = jumpTarget = null;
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
  stage.addEventListener('touchstart', e => {
    swipe = !stage.classList.contains('magnified') && e.touches.length === 1 ? e.touches[0] : null;
  },{passive:true});
  stage.addEventListener('touchend', e => {
    if (!swipe) return;
    const dx = e.changedTouches[0].clientX - swipe.clientX;
    const dy = e.changedTouches[0].clientY - swipe.clientY;
    swipe = null;
    if (Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy)*1.5) show(current+(dx<0?1:-1),true);
  },{passive:true});
  stage.addEventListener('touchcancel', () => {swipe=null;});
  stage.addEventListener('click',e => {
    if (e.target.tagName === 'IMG') magnify(!stage.classList.contains('magnified'),e);
  });
  zoom.onclick = () => magnify(!stage.classList.contains('magnified'));
  const sections = [...document.querySelectorAll('#work,#aplus')].map(collection);
  const followHash = () => sections.forEach(follow => follow(location.hash.slice(1)));
  followHash();
  window.addEventListener('hashchange',followHash);
})();
