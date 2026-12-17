'use client';
export default function Feedback({error,notice}:{error:string;notice:string}){
 return <>{error&&<p className="la-alert" role="alert">{error}</p>}<p className="la-notice" role="status" aria-live="polite">{notice}</p></>;
}
