(function () {
  'use strict';
  const site = 'https://deyartsdesign.com';
  const enabled = location.origin === site;
  const counter = 116227192;
  const privacy = 'andrey.analytics.v1', sessionKey = 'andrey.visit', browserKey = 'andrey.browser';
  const url = new URL(location.href);
  const valid = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
  // One anonymous load per document, including reloads. No path, referral,
  // cookies, visitor ID or campaign is included in this counter.
  const section = document.currentScript?.dataset.section;
  const test = ['src','utm_source'].some(k => (url.searchParams.get(k)||'').toLowerCase() === 'website-check');
  const automated = navigator.webdriver === true && !test;
  const postOpen = body => fetch('https://ynofmrdhwivpogmzcobn.supabase.co/functions/v1/amazon-metrics/open', {
    method:'POST', mode:'cors', body, keepalive:true,
    credentials:'omit', referrerPolicy:'no-referrer', redirect:'error'
  });
  let receipt, marked = false;
  function count() {
    if (!enabled || receipt || !['home','service','case','article','other'].includes(section)) return;
    const mode = test ? 'test' : automated ? 'auto' : 'web';
    receipt = postOpen('v2.' + section + '.' + mode)
      .then(r => r.status === 200 ? r.text() : '').catch(() => '');
  }
  if (document.prerendering) document.addEventListener('prerenderingchange',count,{once:true});
  else count();

  // With consent, a single trusted interaction can qualify this one load.
  // Never send the event type, key, coordinates or any input value.
  function qualify(event) {
    if (!active || marked || automated || !receipt || !event.isTrusted ||
        document.visibilityState !== 'visible') return;
    marked = true;
    receipt.then(value => {
      if (active && /^[a-f0-9]{32}\.[a-f0-9]{32}$/.test(value))
        return postOpen('active.' + value);
    }).catch(() => {});
  }
  for (const type of ['pointerdown','touchstart','keydown','wheel','click'])
    window.addEventListener(type,qualify,{passive:true,capture:type!=='click'});
  let link = url.searchParams.get('rid');
  if (!valid(link)) link = '';
  if (url.searchParams.has('rid')) {
    url.searchParams.delete('rid');
    try { history.replaceState(history.state, '', url.pathname + url.search + url.hash); }
    catch { return; }
  }
  const get = (key, session = false) => {
    try { return JSON.parse((session ? sessionStorage : localStorage).getItem(key)); } catch { return null; }
  };
  function put(key, value, session = false) {
    try {
      const storage = session ? sessionStorage : localStorage;
      if (value) storage.setItem(key, JSON.stringify(value)); else storage.removeItem(key);
    } catch { /* The visitor can still use the site with storage disabled. */ }
  }
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  const query = (url.searchParams.get('src') || url.searchParams.get('utm_source') || '').toLowerCase();
  const campaign = /^(?:behance|website|direct|linkedin|youtube|partner|photo|tool|series|portfolio|brief|email|search|referral|social)(?:-[a-z0-9]{1,14})?$/.test(query) ? query : '';
  let from;
  try { from = new URL(document.referrer); } catch { from = null; }
  function source() {
    const channel = incomingChannel();
    const id = document.querySelector('meta[name="seller-guide"]')?.content;
    if (!link && !campaign && /^g[0-9]{3,5}$/.test(id || '') && (!from || from.origin !== site)) {
      return channel + '-' + id;
    }
    return channel;
  }
  function incomingChannel() {
    if (link) return 'email';
    if (campaign) return campaign;
    if (!from || from.origin === site) return 'direct';
    const host = from.hostname;
    if (/(^|\.)behance\.net$/.test(host)) return 'behance';
    if (/(^|\.)(google|yandex|bing|duckduckgo)\./.test(host)) return 'search';
    if (/(^|\.)(instagram|facebook|linkedin|youtube|pinterest|tiktok)\./.test(host)) return 'social';
    return 'referral';
  }
  let active = false, started = false, session, visitor, choice;
  const sent = new Set();
  function current() {
    const now = Date.now();
    if (!session || now - session.at >= 1800000 || now < session.at) {
      session = {visit:random(),ref:link,source:source()};
      link = '';
      sent.clear();
    }
    session.at = now;
    put(sessionKey, session, true);
    return session;
  }
  function goal(name, item) {
    if (active && typeof window.ym === 'function') {
      try { window.ym(counter, 'reachGoal', name, item ? {project:item} : {}); } catch {}
    }
  }
  function track(action, item = '') {
    if (!active || document.visibilityState === 'prerender') return;
    const {visit,ref,source} = current();
    const key = action + '/' + item;
    if (sent.has(key)) return;
    sent.add(key);
    if (!['page','landing','project_view','report_open'].includes(action)) goal(action,item);
    if (!enabled) return;
    // The intake schema accepts project IDs for design events only. Attribute
    // WhatsApp in Metrica and in the prefilled message, never send a phone or URL.
    const payload = JSON.stringify({visit,visitor,ref,source,action,item:action === 'whatsapp_click' ? '' : item});
    const delays = [1600, 7500, 30000];
    async function post(attempt) {
      if (!active || session?.visit !== visit || !sent.has(key)) return;
      try {
        const r = await fetch('https://ynofmrdhwivpogmzcobn.supabase.co/functions/v1/amazon-metrics/visit', {
          method:'POST',headers:{'Content-Type':'application/json'},body:payload,
          keepalive:true,credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'
        });
        if (r.status === 204) return;
        if (r.status >= 400 && r.status < 500 && ![408,429].includes(r.status)) {
          if (session?.visit === visit) sent.delete(key);
          return;
        }
      } catch { /* Transient network interruption. Keep the same event and visit. */ }
      if (!active || session?.visit !== visit) return;
      if (attempt < delays.length) setTimeout(() => post(attempt + 1), delays[attempt]);
      else sent.delete(key);
    }
    post(0);
  }
  function start() {
    if (automated || started || !active || document.visibilityState !== 'visible') return;
    started = true;
    const prior = get(sessionKey,true), old = get(browserKey);
    visitor = valid(old?.id) && old.until > Date.now() ? old.id : random();
    put(browserKey, {id:visitor,until:Date.now()+30*86400000});
    if (valid(prior?.visit) && Number.isFinite(prior.at) && (!link || link === prior.ref) &&
        (!campaign || campaign === prior.source) && (!from || from.origin === site || link === prior.ref)) {
      session = prior;
      link = '';
    }
    const here = current();
    if (enabled) {
      const ym = window.ym = window.ym || function () { (ym.a = ym.a || []).push(arguments); };
      ym.l = Date.now();
      const page = new URL(url.pathname,site);
      if (here.source !== 'direct') page.searchParams.set('utm_source',here.source);
      if (here.ref) page.searchParams.set('utm_medium','email');
      ym(counter,'init',{ssr:true,clickmap:true,webvisor:!/^\/amazon-image-checker(?:\/|$)/.test(location.pathname),trackLinks:false,accurateTrackBounce:true,
        url:page.href,referrer:from && /^https?:$/.test(from.protocol) ? from.origin+'/' : ''});
      const tag = document.createElement('script');
      tag.async = true;
      tag.referrerPolicy = 'no-referrer';
      tag.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + counter;
      document.head.appendChild(tag);
    }
    track(document.querySelector('#inquiry') ? 'landing' : 'page');
    if ('IntersectionObserver' in window) {
      const timers = new Map();
      const observer = new IntersectionObserver(entries => {
        for (const {target,isIntersecting} of entries) {
          clearTimeout(timers.get(target));
          if (!isIntersecting) continue;
          timers.set(target,setTimeout(() => {
            if (document.visibilityState !== 'visible' || !active) return;
            if (target.matches('#request,#contact')) track('contacts_view');
            else if (target.matches('#work,#results,#aplus')) track('portfolio_view');
            else track('project_view',target.id);
            observer.unobserve(target);
          },900));
        }
      },{rootMargin:'-15% 0px -15% 0px'});
      document.querySelectorAll('#work,#results,#aplus,#request,#contact,.study[id],.caseset[id]').forEach(x=>observer.observe(x));
    }
    function click(e) {
      if (!e.isTrusted || !active || !(e.target instanceof Element)) return;
      const a = e.target.closest('a');
      const project = e.target.closest('.study,.caseset,#anatomy')?.id ||
          e.target.closest('#gallery')?.dataset.project || '';
      const filter = e.target.closest('#work button[data-filter],#aplus button[data-filter]')?.dataset.filter;
      if (filter && typeof window.ym === 'function') {
        const key = e.target.closest('#aplus') ? 'aplus_category' : 'portfolio_category';
        try { window.ym(counter,'params',{[key]:filter}); } catch {}
      }
      if (a?.protocol === 'mailto:') track('email_click');
      else if (a?.hostname === 'wa.me') track('whatsapp_click',project);
      else if (a?.dataset.example) track('case_open',a.dataset.example);
      else if (a?.matches('a.art[data-caption]')) track('slide_open');
      else if (a?.classList.contains('project-cover')) track('case_open',project);
      else if (a?.hasAttribute('data-preview')) track(a.classList.contains('artwork')?'case_open':'report_open',project);
      else if (a?.matches('#work a[href^="/#"]')) track('case_open',a.hash.slice(1));
      else if (e.target.matches('.caseset-grid .zoomer img,.slots .slot-shot img')) track('slide_open',project);
    }
    document.addEventListener('click',click,true);
    document.addEventListener('keydown',e => {
      if ((e.key==='Enter'||e.key===' ') && e.target.matches?.('img[role=button]')) click(e);
    },true);
    document.addEventListener('input',e => {
      if (!e.isTrusted) return;
      if (e.target.closest('#inquiry')) track('form_start');
      if (e.target.matches('#math input[type=range]')) track('calculator_use');
    },true);
    window.listingAnalytics = {
      gallerySlide(id) { if (id && document.getElementById(id)?.matches('.caseset')) track('slide_open',id); },
      inquiry() {
        if (!active) return {};
        const {visit,source} = current();
        return {visit,source};
      },
      received() {
        if (!active) return;
        goal('inquiry_success');
        // Aggregate only the on-site form path. Never send input values or URL parameters.
        if (enabled && /^\/[a-z0-9-]{1,60}\/$/.test(url.pathname)) {
          const label = current().source === 'search' ? 'searchInquiryPage' : 'inquiryPage';
          try { window.ym?.(counter, 'params', {[label]:url.pathname}); } catch {}
        }
      }
    };
  }
  function clear() {
    active = false;
    link = ''; session = null; visitor = null;
    put(sessionKey,null,true); put(browserKey,null);
    try { window.ym?.(counter,'destruct'); } catch {}
    if (enabled) {
      for (const name of document.cookie.split(';').map(x=>x.split('=')[0].trim()).filter(x=>/^_ym_[a-z0-9_]+$/i.test(x))) {
        for (const attr of ['','; Domain=deyartsdesign.com']) document.cookie = name+'=; Max-Age=0; Path=/; Secure'+attr;
      }
    }
  }
  function setup() {
    const bar = document.getElementById('analytics-choice');
    const settings = document.getElementById('analytics-settings');
    if (!bar || !settings) return;
    function select(allow,remember) {
      const was = started;
      if (remember) put(privacy,{allow,until:Date.now()+180*86400000});
      bar.hidden = true;
      if (allow) { active = true; start(); }
      else { clear(); if (was && get(privacy)?.allow === false) location.reload(); }
    }
    settings.hidden = false;
    settings.addEventListener('click',()=>{bar.hidden = false;bar.querySelector('button').focus();});
    bar.querySelector('[data-accept]').onclick = ()=>select(true,true);
    bar.querySelector('[data-decline]').onclick = ()=>select(false,true);
    document.addEventListener('visibilitychange',start);
    window.addEventListener('storage',e=>{if(e.key===privacy && !get(privacy)?.allow) select(false,false);});
    window.addEventListener('pageshow',e=>{if(e.persisted && !get(privacy)?.allow) select(false,false);});
    choice = get(privacy);
    if (choice?.until > Date.now() && typeof choice.allow === 'boolean') select(choice.allow,false);
    else bar.hidden = false;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',setup); else setup();
})();
