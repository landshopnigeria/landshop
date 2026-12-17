/**
 * Landshop form identity checks: is a submitted name, email, phone number or
 * message plausibly real? Pure TypeScript, safe in the browser and on the server.
 *
 * Verdicts:
 *  - "block":  clearly fake or unusable (keyboard mash, "dadada", "asdf", no-vowel
 *              strings, disposable inboxes, impossible phone numbers). The form is refused
 *              with a friendly message telling the visitor what to fix.
 *  - "review": accepted, but flagged for staff (company name in a person field,
 *              international number, mailbox domain we could not confirm...).
 *  - "ok":     nothing suspicious found.
 *
 * Nothing here can prove a person is who they say they are. Real proof comes from
 * email/phone one-time codes (see otp-proof) and, for KYC, an identity provider.
 * The database mirrors these rules (landshop_internal.landshop_identity_assess) so a
 * client that skips the website API is still checked.
 */
export type Verdict='ok'|'review'|'block';
export type CheckIssue={field:'name'|'email'|'phone'|'message';code:string;verdict:Exclude<Verdict,'ok'>;message:string};
export type CheckResult={verdict:Verdict;issues:CheckIssue[];normalized:{name?:string;email?:string;phone?:string}};

const VOWELS=/[aeiouy]/i;
const KEYBOARD_ROWS=['qwertyuiop','asdfghjkl','zxcvbnm','1234567890','abcdefghijklmnopqrstuvwxyz'];
const PLACEHOLDER_NAMES=new Set(['test','tester','testing','fake','asdf','qwerty','abc','abcd','xyz','name','fullname','full name','first last','firstname lastname','user','username','admin','none','null','undefined','na','n a','nil','nobody','anonymous','anon','john doe','jane doe','foo','bar','foo bar','sample','demo','example','no name','unknown','me','myself','hello','hi','ok','lol','test test','test user']);
const COMPANY_WORDS=/\b(ltd|limited|plc|inc|llc|ventures|enterprises?|group|services|solutions|resources|tech|technologies|global|nigeria|company|co|agency|consult(ing|ants?)?|properties|realty|homes|investments?|holdings|international|team|hr|support|admin|office|department)\b/i;
const NAME_ALLOWED=/^[\p{L}][\p{L}\p{M}'’.\- ]*$/u;

export function normalizeName(input:string){return input.normalize('NFC').replace(/\s+/g,' ').trim()}

function letters(s:string){return s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}]/gu,'')}

/** "dadada", "abab", "aaaa", "xyzxyz" */
function isRepeatingPattern(word:string){
 const w=letters(word);
 if(w.length<4)return false;
 for(let size=1;size<=3;size++){
  if(w.length<size*3)continue;
  const unit=w.slice(0,size);
  if(unit.repeat(Math.ceil(w.length/size)).slice(0,w.length)===w)return true;
 }
 return false;
}
function hasKeyboardRun(word:string,run=4){
 const w=letters(word);
 if(w.length<run)return false;
 for(const row of KEYBOARD_ROWS){
  const rev=[...row].reverse().join('');
  for(let i=0;i+run<=w.length;i++){const part=w.slice(i,i+run);if(row.includes(part)||rev.includes(part))return true}
 }
 return false;
}
function longestConsonantRun(word:string){
 let best=0,cur=0;
 for(const ch of letters(word)){if(/[a-z]/.test(ch)&&!VOWELS.test(ch)){cur++;best=Math.max(best,cur)}else cur=0}
 return best;
}
/** Long letter strings made of very few letters or repeated trigrams: "dggegregehegrege", "sdvsdvsdv". */
export function isGibberishToken(token:string){
 const w=letters(token);
 if(w.length<8)return false;
 if(isRepeatingPattern(w))return true;
 const unique=new Set(w).size;
 if(w.length>=12&&unique<=6)return true;
 const vowels=(w.match(/[aeiouy]/g)||[]).length;
 if(w.length>=10&&vowels/w.length<0.15)return true;
 if(w.length>=15){
  const counts=new Map<string,number>();
  for(let i=0;i+3<=w.length;i++){const t=w.slice(i,i+3);counts.set(t,(counts.get(t)||0)+1)}
  const top=Math.max(...counts.values());if(top>=4||(w.length>=20&&top>=3))return true;
 }
 if(hasKeyboardRun(w,5))return true;
 return false;
}

export function checkName(raw:string):{verdict:Verdict;issues:CheckIssue[];normalized:string}{
 const name=normalizeName(raw);
 const issues:CheckIssue[]=[];
 const block=(code:string,message:string)=>issues.push({field:'name',code,verdict:'block',message});
 const review=(code:string,message:string)=>issues.push({field:'name',code,verdict:'review',message});
 const parts=name.split(' ').filter(Boolean);
 const lower=name.toLowerCase();
 if(name.length<4||name.length>120)block('name_length','Enter your full name (first name and surname).');
 else if(!NAME_ALLOWED.test(name))block('name_characters','Your name can only contain letters, spaces, hyphens and apostrophes.');
 else if(PLACEHOLDER_NAMES.has(lower.replace(/[^a-z ]/g,'').trim()))block('name_placeholder','Enter your real full name.');
 else if(parts.filter(p=>letters(p).length>=2).length<2)block('name_single','Enter your first name and surname.');
 else if(!parts.some(p=>letters(p).length>=3)||isRepeatingPattern(parts.join('')))block('name_short','Enter your full first name and surname.');
 else{
  for(const part of parts){
   const w=letters(part);
   if(w.length<2)continue;
   if(/(.)\1\1/.test(w)){block('name_repeated_letters','Your name has the same letter repeated. Please enter your real name.');break}
   if(w.length>=3&&!VOWELS.test(w)){block('name_no_vowels','That does not look like a real name. Please enter your real full name.');break}
   if(isRepeatingPattern(w)){block('name_pattern','That does not look like a real name. Please enter your real full name.');break}
   if(hasKeyboardRun(w)){block('name_keyboard','That looks like keyboard typing, not a name. Please enter your real full name.');break}
   if(longestConsonantRun(w)>=5){block('name_consonants','That does not look like a real name. Please enter your real full name.');break}
   if(w.length>=6&&new Set(w).size/w.length<0.34){block('name_low_variety','That does not look like a real name. Please enter your real full name.');break}
   if(w.length>24){block('name_part_long','One part of your name is unusually long. Please check it.');break}
  }
  if(!issues.length){
   if(COMPANY_WORDS.test(name))review('name_company','Looks like a company or team name, not a person.');
   if(parts.length>=2&&letters(parts[0])===letters(parts[parts.length-1]))review('name_same_parts','First name and surname are the same.');
   if(parts.length>5)review('name_many_parts','Unusually many name parts.');
  }
 }
 return {verdict:worst(issues),issues,normalized:name};
}

// Disposable / throwaway inbox providers (common ones; the database list can be extended by staff).
export const DISPOSABLE_DOMAINS=new Set(['mailinator.com','guerrillamail.com','guerrillamail.net','guerrillamail.org','sharklasers.com','grr.la','10minutemail.com','10minutemail.net','10minutemail.co.uk','temp-mail.org','temp-mail.io','tempmail.com','tempmail.net','tempmail.dev','tempmailo.com','tempr.email','tmpmail.org','tmpmail.net','throwawaymail.com','yopmail.com','yopmail.fr','yopmail.net','trashmail.com','trashmail.de','trashmail.net','getnada.com','nada.email','dispostable.com','maildrop.cc','mailnesia.com','mintemail.com','mohmal.com','emailondeck.com','fakeinbox.com','fakemail.net','spamgourmet.com','mailcatch.com','moakt.com','burnermail.io','mytemp.email','tempinbox.com','emailfake.com','email-fake.com','fakemailgenerator.com','inboxkitten.com','mailpoof.com','spambox.us','discard.email','33mail.com','anonaddy.me','mailsac.com','harakirimail.com','0-mail.com','0815.ru','mvrht.net','byom.de','cuvox.de','dayrep.com','einrot.com','fleckens.hu','gustr.com','jourrapide.com','rhyta.com','superrito.com','teleworm.us','armyspy.com','tempail.com','luxusmail.org','mail.tm','mail.gw','emltmp.com','minuteinbox.com','tempmailaddress.com','zetmail.com','vomoto.com','linshiyouxiang.net','spam4.me','owlymail.com','wegwerfmail.de','kurzepost.de','objectmail.com','proxymail.eu','rcpt.at','trash-mail.at','trbvm.com','mailforspam.com','incognitomail.org','jetable.org','nospam.ze.tc','mailexpire.com','tempemail.net','etranquil.com','crazymailing.com','smailpro.com','emailnax.com','tmail.ws','tmails.net','tempm.com','cool.fr.nf','courriel.fr.nf','moncourrier.fr.nf','speed.1s.fr','example.com','example.org','example.net','test.com','test.ng','domain.com','email.com.test','invalid.com','localhost']);
const DOMAIN_TYPOS:Record<string,string>={'gmial.com':'gmail.com','gmai.com':'gmail.com','gmal.com':'gmail.com','gamil.com':'gmail.com','gmail.co':'gmail.com','gmail.con':'gmail.com','gmail.cm':'gmail.com','gmail.om':'gmail.com','gmaill.com':'gmail.com','gnail.com':'gmail.com','gmail.cpm':'gmail.com','gmail.comm':'gmail.com','gmail.ng':'gmail.com','yaho.com':'yahoo.com','yahoo.con':'yahoo.com','yahoo.co':'yahoo.com','yahooo.com':'yahoo.com','yhoo.com':'yahoo.com','yaoo.com':'yahoo.com','hotmal.com':'hotmail.com','hotmail.con':'hotmail.com','hotmial.com':'hotmail.com','hotmail.co':'hotmail.com','outlok.com':'outlook.com','outlook.con':'outlook.com','outlook.co':'outlook.com','iclod.com':'icloud.com','icloud.con':'icloud.com','icoud.com':'icloud.com'};
const ROLE_LOCALS=new Set(['test','testing','noreply','no-reply','donotreply','do-not-reply','fake','none','null','asdf','qwerty','abc','xyz','example','sample','spam']);
const EMAIL_SYNTAX=/^(?=.{6,254}$)(?=.{1,64}@)[a-z0-9](?:[a-z0-9._%+'-]*[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

export function normalizeEmail(raw:string){return raw.trim().toLowerCase()}

export function checkEmail(raw:string):{verdict:Verdict;issues:CheckIssue[];normalized:string;domain:string}{
 const email=normalizeEmail(raw);
 const issues:CheckIssue[]=[];
 const block=(code:string,message:string)=>issues.push({field:'email',code,verdict:'block',message});
 const review=(code:string,message:string)=>issues.push({field:'email',code,verdict:'review',message});
 const [local='',domain='']=email.split('@');
 if(!EMAIL_SYNTAX.test(email)||email.includes('..'))block('email_syntax','Enter a valid email address, for example name@gmail.com.');
 else if(DOMAIN_TYPOS[domain])block('email_typo',`Check your email address. Did you mean ${local}@${DOMAIN_TYPOS[domain]}?`);
 else if(DISPOSABLE_DOMAINS.has(domain)||DISPOSABLE_DOMAINS.has(domain.split('.').slice(-2).join('.')))block('email_disposable','Temporary or test email addresses are not accepted. Please use your own email address.');
 else if(ROLE_LOCALS.has(local.replace(/[0-9]+$/,'')))block('email_placeholder','Please use your own email address.');
 else{
  const base=local.split('+')[0].replace(/[._-]/g,'');
  if(isRepeatingPattern(base)||(base.length>=5&&/(.)\1{3}/.test(base)))block('email_pattern','That email address does not look real. Please use your own email address.');
  else if(isGibberishToken(base.replace(/[0-9]/g,''))||hasKeyboardRun(base,5))review('email_gibberish','Mailbox name looks randomly typed.');
 }
 return {verdict:worst(issues),issues,normalized:email,domain};
}

/** Nigerian mobile prefixes as allocated by the NCC (MTN, Airtel, Glo, 9mobile, Smile, ntel and others). */
const NG_MOBILE_PREFIX=/^(70[1-9]|80[2-9]|81[0-9]|90[1-9]|91[0-9])$/;
export function normalizePhone(raw:string){
 const trimmed=raw.trim();
 let digits=trimmed.replace(/[^\d+]/g,'');
 if(digits.startsWith('00'))digits='+'+digits.slice(2);
 if(/^0\d{10}$/.test(digits))return '+234'+digits.slice(1);
 if(/^234\d{10}$/.test(digits))return '+'+digits;
 if(/^\+2340\d{10}$/.test(digits))return '+234'+digits.slice(5);
 if(/^[789]\d{9}$/.test(digits))return '+234'+digits;
 return digits.startsWith('+')?digits:digits;
}
export function checkPhone(raw:string,{required=true}:{required?:boolean}={}):{verdict:Verdict;issues:CheckIssue[];normalized:string}{
 const issues:CheckIssue[]=[];
 const block=(code:string,message:string)=>issues.push({field:'phone',code,verdict:'block',message});
 const review=(code:string,message:string)=>issues.push({field:'phone',code,verdict:'review',message});
 if(!raw.trim()){if(required)block('phone_missing','Enter your phone number.');return {verdict:worst(issues),issues,normalized:''}}
 if(/[a-z]/i.test(raw)){block('phone_characters','A phone number can only contain digits, spaces and +.');return {verdict:'block',issues,normalized:''}}
 const phone=normalizePhone(raw);
 const digits=phone.replace(/\D/g,'');
 const subscriber=digits.slice(-7);
 const fakeDigits=/^(\d)\1+$/.test(subscriber)||'0123456789012'.includes(subscriber)||'9876543210987'.includes(subscriber)||/^(\d{2})\1+\d?$/.test(subscriber);
 if(phone.startsWith('+234')){
  const national=phone.slice(4);
  if(national.length===10){
   if(!NG_MOBILE_PREFIX.test(national.slice(0,3)))block('phone_prefix','That is not a valid Nigerian mobile number. Check the first digits (for example 0803, 0816, 0905).');
  }else if(national.length>=7&&national.length<=9&&/^[1-9]/.test(national)){review('phone_landline','Nigerian landline number.')}
  else block('phone_length','A Nigerian mobile number has 11 digits, for example 0803 123 4567.');
 }else if(phone.startsWith('+')){
  if(digits.length<8||digits.length>15)block('phone_length','Enter your phone number with the country code, for example +44 7700 900123.');
  else review('phone_international','International number.');
 }else block('phone_format','Enter a Nigerian number such as 0803 123 4567, or include your country code (+44...).');
 if(!issues.some(i=>i.verdict==='block')&&fakeDigits)block('phone_fake','That phone number does not look real. Please enter the number we can reach you on.');
 return {verdict:worst(issues),issues,normalized:phone};
}

export function checkMessage(raw:string):{verdict:Verdict;issues:CheckIssue[]}{
 const issues:CheckIssue[]=[];
 const tokens=raw.split(/[^\p{L}]+/u).filter(Boolean);
 const totalLetters=tokens.reduce((n,t)=>n+t.length,0);
 const junk=tokens.filter(isGibberishToken);
 const junkLetters=junk.reduce((n,t)=>n+t.length,0);
 if(junk.some(t=>t.length>=15)||(totalLetters>0&&junkLetters/totalLetters>0.3&&junkLetters>=12))
  issues.push({field:'message',code:'message_gibberish',verdict:'block',message:'Your message looks like random typing. Please tell us in a few words what you need.'});
 else if(junk.length)issues.push({field:'message',code:'message_partly_gibberish',verdict:'review',message:'Part of the message looks randomly typed.'});
 return {verdict:worst(issues),issues};
}

export type IdentityInput={name?:string;email?:string;phone?:string;message?:string;phoneRequired?:boolean};
/** Check every supplied field. Fields left undefined are skipped. */
export function checkIdentity(input:IdentityInput):CheckResult{
 const issues:CheckIssue[]=[];
 const normalized:CheckResult['normalized']={};
 if(input.name!==undefined){const r=checkName(input.name);issues.push(...r.issues);normalized.name=r.normalized}
 if(input.email!==undefined){const r=checkEmail(input.email);issues.push(...r.issues);normalized.email=r.normalized}
 if(input.phone!==undefined){const r=checkPhone(input.phone,{required:input.phoneRequired??false});issues.push(...r.issues);normalized.phone=r.normalized}
 if(input.message!==undefined){const r=checkMessage(input.message);issues.push(...r.issues)}
 if(normalized.name&&normalized.email&&!issues.some(i=>i.verdict==='block')){
  // A soft signal only: many real people use mailboxes unrelated to their name.
  const nameParts=normalized.name.toLowerCase().split(' ').map(letters).filter(p=>p.length>=3);
  const local=letters(normalized.email.split('@')[0]);
  if(nameParts.length&&!nameParts.some(p=>local.includes(p.slice(0,4)))&&COMPANY_WORDS.test(normalized.email.split('@')[0].replace(/[._-]/g,' ')))
   issues.push({field:'email',code:'email_shared_mailbox',verdict:'review',message:'Looks like a shared company mailbox, not a personal one.'});
 }
 return {verdict:worst(issues),issues,normalized};
}

/** The first blocking message, for a single-line form error. */
export function firstBlockMessage(result:{issues:CheckIssue[]}){return result.issues.find(i=>i.verdict==='block')?.message}

function worst(issues:CheckIssue[]):Verdict{return issues.some(i=>i.verdict==='block')?'block':issues.length?'review':'ok'}
