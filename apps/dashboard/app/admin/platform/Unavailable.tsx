/** Shown when a page's database functions are not live yet (platform migration not applied). */
export default function Unavailable({what,error}:{what:string;error?:string}){
 const missing=!error||/does not exist|schema cache|PGRST20[25]|relation/.test(error);
 return <div className="la-card la-empty"><h2>{what} is ready but not switched on</h2>
  <p>{missing?'This page needs the platform database update (migration 20261217120000). It has been written and tested, and will be applied once the owner approves it.':'The records could not be loaded: '+error}</p></div>;
}
