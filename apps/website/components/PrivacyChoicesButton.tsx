'use client';
// Re-opens the privacy banner so a visitor can change their tracking choice.
export default function PrivacyChoicesButton(){
 return <button type="button" className="v22-button" onClick={()=>{try{localStorage.removeItem('landshop_tracking_consent')}catch{}window.dispatchEvent(new Event('landshop:privacy-choices'))}}>Change privacy choices</button>;
}
