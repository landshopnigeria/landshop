import test from 'node:test';
import assert from 'node:assert/strict';
import {checkName,checkEmail,checkPhone,checkMessage,checkIdentity} from './identity-check.ts';
const v=(r)=>r.verdict;
test('real Nigerian and international names pass',()=>{
 for(const n of ['Wisdom Ebinda Egba','Chukwuemeka Nwachukwu','Oluwaseun Adebayo-Ogunleye',"Ngozi O'Neil",'Ifeoma Okafor','Abdullahi Bello','Gbenga Ajayi','Tunde Bakare','Nkechi Obi','Mary Jane Uzo','Zainab Yusuf','Yemi Alade','Bisi Ojo','Ọlá Adéyẹmí','Mbah Kelechi','Ndubuisi Kanu'])assert.equal(v(checkName(n)),'ok',n);
});
test('fake names from the inbox are blocked',()=>{
 for(const n of ['SASC','daF','cvsvf','dadadada','da da','DGF','D GF','asdf ghjk','test test','John Doe','aaaa bbbb','xyzxyzxyz ababab','qwerty uiop','Bcdfg Hjkl','sdfsdf sdfsdf','john 123','x y'])assert.equal(v(checkName(n)),'block',n);
});
test('company names are flagged, not blocked',()=>{
 assert.equal(v(checkName('Human Resources')),'review');assert.equal(v(checkName('Zen Tech')),'review');
});
test('emails',()=>{
 assert.equal(v(checkEmail('wisdomegba@gmail.com')),'ok');
 assert.equal(v(checkEmail('pdo@revgroup.ng')),'ok');
 assert.equal(v(checkEmail('a.b@gmial.com')),'block');
 assert.match(checkEmail('ada@gmial.com').issues[0].message,/gmail\.com/);
 assert.equal(v(checkEmail('me@mailinator.com')),'block');
 assert.equal(v(checkEmail('test@gmail.com')),'block');
 assert.equal(v(checkEmail('aaaaaa@gmail.com')),'block');
 assert.equal(v(checkEmail('dadada@yahoo.com')),'block');
 assert.equal(v(checkEmail('not-an-email')),'block');
 assert.equal(v(checkEmail('x@example.com')),'block');
});
test('phones',()=>{
 assert.equal(checkPhone('0803 123 4568').normalized,'+2348031234568');
 assert.equal(v(checkPhone('0816 997 3359')),'ok');
 assert.equal(v(checkPhone('+234 916 997 3359')),'ok');
 assert.equal(v(checkPhone('2349169973359')),'ok');
 assert.equal(v(checkPhone('+234 1 888 0063')),'review');
 assert.equal(v(checkPhone('+44 7700 900123')),'review');
 assert.equal(v(checkPhone('0800 000 0000')),'block');
 assert.equal(v(checkPhone('0803 111 1111')),'block');
 assert.equal(v(checkPhone('0803 123 4567')),'block');
 assert.equal(v(checkPhone('0603 552 1934')),'block');
 assert.equal(v(checkPhone('12345')),'block');
 assert.equal(v(checkPhone('call me')),'block');
 assert.equal(v(checkPhone('',{required:false})),'ok');
});
test('gibberish messages from the inbox are blocked, real ones pass',()=>{
 assert.equal(v(checkMessage('Develop: Product: Develop. Request: Develop next-step consultation. dggegregehegregeGRergeEGGeeGReggGGGg')),'block');
 assert.equal(v(checkMessage('Grow: Product: Grow. Request: Grow next-step consultation. DSCSDCVSDVSDVSDVSDVSDVSDVSDVSDVSDVSSDVDS')),'block');
 assert.equal(v(checkMessage('Incubate: Product: Incubate. Request: Incubate next-step consultation. dbgsetbedgetgethgetgegeqgergergergegwegfrw')),'block');
 assert.equal(v(checkMessage('Other: Please call me back about the Famous Gardens offer (1% down until 31 December 2026).')),'ok');
 assert.equal(v(checkMessage('Mortgage Guidance: Assessment report request. Beta Mortgage. Home price N198,408, age 34, monthly pay N600,000.')),'ok');
 assert.equal(v(checkMessage('I want internationalisation of my portfolio and documentation')),'ok');
});
test('combined',()=>{
 const r=checkIdentity({name:'cvsvf',email:'pdo@revgroup.ng',phone:'08031234568',message:'hello I want land in Lekki'});
 assert.equal(r.verdict,'block');assert.equal(r.issues[0].field,'name');
});
