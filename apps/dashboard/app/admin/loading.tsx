/**
 * Speed round (17 Dec 2026): a click used to leave the page area blank until the server
 * answered, which felt like the admin was hanging. A light outline of the page now shows
 * at once inside the admin shell (no full-screen "opening" screen) and is replaced by the
 * real page as soon as it arrives.
 */
export default function Loading(){
 return <div className="la-skeleton" role="status" aria-live="polite" aria-label="Loading page">
  <span className="la-sk la-sk-kicker"/><span className="la-sk la-sk-title"/><span className="la-sk la-sk-line"/>
  <div className="la-sk-grid">{[0,1,2,3].map(i=><span key={i} className="la-sk la-sk-card"/>)}</div>
  <span className="la-sk la-sk-panel"/>
 </div>;
}
