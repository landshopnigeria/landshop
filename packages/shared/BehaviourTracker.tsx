'use client';
// Consented behaviour tracking for the website, portal and dashboard.
// Nothing is recorded until the visitor agrees. Anonymous visitors stay anonymous:
// identity comes only from a signed-in Supabase session on the server side (auth.uid()).
// Form values are never read; only that a form was started, submitted or left.
import {useEffect, useRef, useState} from 'react';
import {usePathname} from 'next/navigation';
import {
  CONSENT_KEY, SESSION_KEY, cleanPath, formName, isPrivatePath, newSessionId, nextSession,
  productForPath, referrerHost, safeLabel, scrollMarksReached, timeBucket,
} from './comm/tracking-rules.mjs';
import './BehaviourTracker.css';

type App = 'website' | 'portal' | 'dashboard';
type Rpc = (event: string, props?: Record<string, unknown>, product?: string | null) => void;

function readConsent(): 'granted' | 'declined' | null {
  try { const v = localStorage.getItem(CONSENT_KEY); return v === 'granted' || v === 'declined' ? v : null; } catch { return null; }
}
function sessionId(): string {
  const now = Date.now();
  let stored: {id?: string; at?: number} | null = null;
  try { stored = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { stored = null; }
  const next = nextSession(stored, now);
  const id = next.id || newSessionId(() => {
    const a = new Uint8Array(1); crypto.getRandomValues(a); return a[0] / 256;
  });
  try { localStorage.setItem(SESSION_KEY, JSON.stringify({id, at: now})); } catch { /* private mode */ }
  return id;
}

// Events are batched and sent to this app's own /api/comm/track every few seconds,
// and with sendBeacon when the page is hidden, so tracking never slows the page.
let queue:Record<string,unknown>[]=[];
let timer:ReturnType<typeof setTimeout>|null=null;
function flush(){
 if(timer){clearTimeout(timer);timer=null}
 if(!queue.length)return;
 const body=JSON.stringify({session:sessionId(),events:queue.splice(0,20)});
 const blob=new Blob([body],{type:'application/json'});
 if(!(navigator.sendBeacon&&navigator.sendBeacon('/api/comm/track',blob)))
  fetch('/api/comm/track',{method:'POST',body,headers:{'Content-Type':'application/json'},keepalive:true,credentials:'same-origin'}).catch(()=>{});
 if(queue.length)timer=setTimeout(flush,1000);
}
function enqueue(e:Record<string,unknown>){
 queue.push(e);
 if(queue.length>=20)flush();else if(!timer)timer=setTimeout(flush,4000);
}

export default function BehaviourTracker({app}: {app: App}) {
  const pathname = usePathname() || '/';
  const [consent, setConsent] = useState<'granted' | 'declined' | null | 'unknown'>('unknown');
  const rpc = useRef<Rpc | null>(null);

  useEffect(() => {
    setConsent(readConsent());
    const onOpen = () => setConsent(null);
    window.addEventListener('landshop:privacy-choices', onOpen);
    return () => window.removeEventListener('landshop:privacy-choices', onOpen);
  }, []);

  // Sender: queue events; the batch goes to the server, which verifies identity itself.
  useEffect(() => {
    if (consent !== 'granted') { rpc.current = null; return; }
    rpc.current = (event, props = {}, product) => {
      const path = cleanPath(location.pathname);
      if (isPrivatePath(path)) return;
      enqueue({event, product: product ?? productForPath(path), path, referrer_host: referrerHost(document.referrer, location.hostname), props});
    };
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => { flush(); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', flush); };
  }, [consent, app]);

  // Page view, product view, scroll depth and time on page, per route.
  useEffect(() => {
    if (consent !== 'granted') return;
    const send = rpc.current;
    if (!send || isPrivatePath(pathname)) return;
    const started = Date.now();
    const product = productForPath(pathname);
    send(app === 'website' ? 'page_view' : app === 'portal' ? 'portal_view' : 'dashboard_view');
    if (product) send('product_view', {product});
    const marks = new Set<number>();
    let ticking = false;
    const onScroll = () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        const ratio = max <= 0 ? 1 : window.scrollY / max;
        for (const m of scrollMarksReached(ratio, marks)) { marks.add(m); send('scroll_depth', {percent: m}); }
      });
    };
    let sentTime = false;
    const sendTime = () => {
      if (sentTime) return; sentTime = true;
      const s = (Date.now() - started) / 1000;
      send('time_on_page', {bucket: timeBucket(s), seconds: Math.min(3600, Math.round(s))});
    };
    const onHide = () => { if (document.visibilityState === 'hidden') sendTime(); };
    window.addEventListener('scroll', onScroll, {passive: true});
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', sendTime);
    return () => {
      sendTime();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', sendTime);
    };
  }, [consent, pathname, app]);

  // Clicks, forms, calculators and video, delegated from the document.
  useEffect(() => {
    if (consent !== 'granted') return;
    const started = new Map<string, number>();
    const submitted = new Set<string>();
    let calculatorSent = false;
    const send: Rpc = (e, p, prod) => rpc.current?.(e, p, prod);
    const onClick = (ev: MouseEvent) => {
      const el = (ev.target as Element | null)?.closest?.('a,button,[role="button"],[data-track]');
      if (!el) return;
      const explicit = el.getAttribute('data-track');
      const href = el.getAttribute('href') || '';
      const isCta = explicit || el.tagName === 'BUTTON' || /btn|button|cta/i.test(el.className?.toString?.() || '')
        || /\/(applications|contact|inspection|signup|apply)/.test(href) || /mode=signup/.test(href);
      if (!isCta) return;
      let target: string | null = null;
      try { if (href) { const u = new URL(href, location.href); target = u.hostname.endsWith('landshopnigeria.com') || u.hostname === location.hostname ? cleanPath(u.pathname) : u.hostname; } } catch { target = null; }
      if (/^tel:|^mailto:|^https:\/\/wa\.me/.test(href)) target = href.split(':')[0];
      send('cta_click', {label: explicit || safeLabel((el as HTMLElement).innerText), target}, productForPath(target || location.pathname));
      if (/referral/i.test(explicit || '') && /copy/i.test(explicit || '')) send('referral_link_copied');
    };
    const onFocus = (ev: FocusEvent) => {
      const field = ev.target as HTMLElement | null;
      if (!field || !/^(INPUT|SELECT|TEXTAREA)$/.test(field.tagName)) return;
      if ((field as HTMLInputElement).type === 'password') return;
      const form = field.closest('form');
      if (form) {
        const name = formName(form);
        if (!started.has(name)) { started.set(name, Date.now()); send('form_started', {form: name}); }
      }
      if (!calculatorSent && (/calculator/.test(location.pathname) || field.closest('[data-track-calculator]'))) {
        calculatorSent = true; send('calculator_used', {calculator: cleanPath(location.pathname).split('/').filter(Boolean).pop() || 'calculator'});
      }
    };
    const onSubmit = (ev: SubmitEvent) => {
      const name = formName(ev.target as HTMLFormElement);
      submitted.add(name);
      send('form_submitted', {form: name, seconds: Math.round((Date.now() - (started.get(name) || Date.now())) / 1000)});
    };
    const onPlay = (ev: Event) => {
      if ((ev.target as HTMLElement)?.tagName === 'VIDEO') send('video_played');
    };
    const flushAbandoned = () => {
      for (const [name, at] of started) {
        if (!submitted.has(name)) send('form_abandoned', {form: name, seconds: Math.round((Date.now() - at) / 1000)});
      }
      started.clear();
    };
    const onHide = () => { if (document.visibilityState === 'hidden') flushAbandoned(); };
    document.addEventListener('click', onClick, true);
    document.addEventListener('focusin', onFocus, true);
    document.addEventListener('submit', onSubmit as EventListener, true);
    document.addEventListener('play', onPlay, true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flushAbandoned);
    return () => {
      flushAbandoned();
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('focusin', onFocus, true);
      document.removeEventListener('submit', onSubmit as EventListener, true);
      document.removeEventListener('play', onPlay, true);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flushAbandoned);
    };
  }, [consent, pathname]);

  // Staff and admin areas are never tracked, so they never ask (18 Dec 2026: the banner covered admin pages on phones).
  if (consent !== null || isPrivatePath(pathname)) return null;
  const choose = (v: 'granted' | 'declined') => {
    try { localStorage.setItem(CONSENT_KEY, v); if (v === 'declined') localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
    setConsent(v);
  };
  return (
    <aside className="ls-consent" role="dialog" aria-live="polite" aria-label="Privacy choices">
      <p className="ls-consent-text">
        <strong>Help us improve Landshop.</strong> With your permission we note which pages and products you look at, so we can
        show you more relevant options. We never record what you type into forms. <a href="https://www.landshopnigeria.com/privacy">Privacy policy</a>
      </p>
      <div className="ls-consent-actions">
        <button type="button" className="ls-consent-no" onClick={() => choose('declined')}>No thanks</button>
        <button type="button" className="ls-consent-yes" onClick={() => choose('granted')}>Allow</button>
      </div>
    </aside>
  );
}
