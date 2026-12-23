'use strict';
/* Unit tests: extract pure-logic script from index.html. No deps. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script id="app">([\s\S]*?)<\/script>/);
if (!m) { console.error('FAIL: app script not found'); process.exit(1); }
const sandbox = { module: { exports: {} }, console,
  crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, btoa, atob };
vm.createContext(sandbox);
vm.runInContext(m[1], sandbox);
const A = sandbox.module.exports;

let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; console.log('  ok - ' + name); } else { fail++; console.log('  FAIL - ' + name); } }
function eq(a, b, name) { ok(JSON.stringify(a) === JSON.stringify(b), name + ' (got ' + JSON.stringify(a) + ')'); }

console.log('== i18n completeness ==');
const langs = Object.keys(A.I18N);
eq(langs.sort(), ['en', 'zh-CN', 'zh-HK'], 'three languages present');
const baseKeys = Object.keys(A.I18N['zh-HK']).sort();
for (const l of langs) eq(Object.keys(A.I18N[l]).sort(), baseKeys, l + ' same keys as zh-HK');
for (const l of langs) {
  const empty = Object.entries(A.I18N[l]).filter(([, v]) =>
    (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length !== 7));
  eq(empty.map(e => e[0]), [], l + ' no empty strings / weekday arrays length 7');
}
eq(A.DISTRICTS.length, 18, '18 districts');
for (const l of langs) {
  const tpl = A.CHECKLIST_TPL[l];
  ok(tpl.before.length >= 5 && tpl.during.length >= 3 && tpl.after.length >= 3, l + ' checklist template 3 stages');
}

console.log('== stock maths ==');
const now = new Date(2026, 11, 19); // Saturday
const daily = { id: 'm1', elderId: 'e1', name: 'A', dose: '1', time: '08:00', meal: 'after', days: [0,1,2,3,4,5,6], qtyPerDose: 1, stock: 28, lowDays: 7, expiry: '2027-06-01', active: true };
eq(A.dailyUse(daily), 1, 'daily use 1/day');
let info = A.stockInfo(daily, now);
eq(info.daysLeft, 28, '28 stock = 28 days');
eq(info.runOut, '2027-01-16', 'run-out date +28d');
eq(info.low, false, '28 days not low');
const lowMed = Object.assign({}, daily, { stock: 5 });
info = A.stockInfo(lowMed, now);
eq(info.daysLeft, 5, '5 stock = 5 days');
eq(info.low, true, '5 days <= 7 threshold = low');
const mwf = Object.assign({}, daily, { days: [1,3,5], stock: 12 });
eq(Math.round(A.dailyUse(mwf) * 100) / 100, 0.43, 'Mon/Wed/Fri daily use 3/7');
eq(A.stockInfo(mwf, now).daysLeft, 28, '12 stock at 3/week = 28 days');
const twice = Object.assign({}, daily, { qtyPerDose: 2, stock: 30 });
eq(A.stockInfo(twice, now).daysLeft, 15, '2 per dose halves days');
const unknown = Object.assign({}, daily, { stock: null });
info = A.stockInfo(unknown, now);
eq(info.daysLeft, null, 'unknown stock daysLeft null');
eq(info.low, false, 'unknown stock not flagged low');
const expired = Object.assign({}, daily, { expiry: '2026-12-01' });
eq(A.stockInfo(expired, now).expired, true, 'past expiry = expired');
const expiring = Object.assign({}, daily, { expiry: '2027-01-10' });
eq(A.stockInfo(expiring, now).expiring, true, 'expiry within 30d = expiring');
const farExpiry = Object.assign({}, daily, { expiry: '2027-12-01' });
eq(A.stockInfo(farExpiry, now).expiring, false, 'far expiry not expiring');

console.log('== taken deduct / undo ==');
const s = A.demoState();
const elderId = s.elders[0].id;
const medA = s.meds[0];
const beforeStock = medA.stock;
A.applyTaken(s, medA, '2026-12-19', true);
eq(medA.stock, beforeStock - 1, 'taken deducts qtyPerDose');
A.applyTaken(s, medA, '2026-12-19', false);
eq(medA.stock, beforeStock, 'undo restores stock');
eq(s.stockLog.length, 2, 'stock log entries recorded');

console.log('== refill list ==');
const refills = A.refillList(s, elderId, new Date());
ok(refills.some(x => x.med.name === '示範藥 B'), 'demo low-stock med B in refill list');
ok(!refills.some(x => x.med.name === '示範藥 A'), 'demo well-stocked med A not in refill list');
const s2 = A.defaultState();
s2.elders = [{ id: 'e1', name: 'X' }]; s2.currentElderId = 'e1';
s2.meds = [Object.assign({}, daily, { id: 'm9', stock: 10 })];
s2.appointments = [{ id: 'a1', elderId: 'e1', date: '2027-01-05', time: '10:00', hospital: 'H' }];
ok(A.refillList(s2, 'e1', now).length === 1, 'runs out before appointment = refill');
s2.appointments[0].date = '2026-12-22';
ok(A.refillList(s2, 'e1', now).length === 0, 'runs out after appointment, not low = no refill');

console.log('== today / appointments / ICS ==');
const satMeds = A.medsForDate(s, elderId, new Date());
ok(satMeds.length >= 2, 'demo meds for today');
const appt = A.nextAppointment(s, elderId, new Date());
ok(appt && appt.hospital.includes('示範'), 'next appointment found');
eq(A.daysUntil(appt.date, new Date()), 7, 'demo appointment 7 days out');
ok(appt.checklist.before.length >= 5, 'demo appointment has checklist');
const ics = A.buildICS(s, elderId, new Date(2026, 11, 19, 7, 0, 0));
ok(ics.startsWith('BEGIN:VCALENDAR\r\n'), 'ICS header CRLF');
ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH,FR,SA'), 'daily med RRULE');
ok(ics.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'), 'MWF med RRULE');
ok(ics.includes('覆診'), 'appointment event in ICS');

console.log('== import / export ==');
const exported = A.exportData(s);
eq(exported.app, 'CareMateHK', 'export app tag');
const roundTrip = A.validateImport(JSON.parse(JSON.stringify(exported)));
eq(roundTrip.meds.length, s.meds.length, 'round-trip meds preserved');
eq(roundTrip.meds[0].stock, s.meds[0].stock, 'round-trip stock preserved');
eq(roundTrip.appointments[0].checklist.before.length, s.appointments[0].checklist.before.length, 'round-trip checklist preserved');
let threw = false;
try { A.validateImport({ app: 'SomethingElse' }); } catch (e) { threw = true; }
ok(threw, 'wrong-app import rejected');
threw = false;
try { A.validateImport(null); } catch (e) { threw = true; }
ok(threw, 'null import rejected');

console.log('== ElderMedicationCard import mapping ==');
const elderCardBackup = {
  app: 'ElderMedicationCard', version: 1, lang: 'zh-HK', currentElderId: 'e-old',
  elders: [{ id: 'e-old', name: '婆婆', note: '' }],
  meds: [{ id: 'm-old', elderId: 'e-old', name: '舊藥', dose: '1 粒', time: '08:00', meal: 'after', days: [0,1,2,3,4,5,6], note: '', active: true }],
  appointments: [{ id: 'a-old', elderId: 'e-old', date: '2027-01-05', time: '09:30', hospital: '醫院', doctor: '醫生', items: '身份證', note: '' }],
  contacts: [{ id: 'c-old', elderId: 'e-old', name: '仔', phone: '12345678', relation: '家人' }],
  taken: { '2026-12-19': { 'm-old': true } }
};
const imported = A.importElderMedCard(elderCardBackup);
eq(imported.elders[0].name, '婆婆', 'elder mapped');
eq(imported.meds[0].name, '舊藥', 'med mapped');
eq(imported.meds[0].stock, null, 'imported med stock unknown (not invented)');
eq(imported.meds[0].qtyPerDose, 1, 'imported med qtyPerDose default 1');
eq(imported.appointments[0].hospital, '醫院', 'appointment mapped');
ok(imported.appointments[0].checklist.before.length >= 5, 'imported appointment gets checklist template');
eq(imported.contacts[0].phone, '12345678', 'contact mapped');
eq(imported.currentElderId, 'e-old', 'current elder preserved');
threw = false;
try { A.importElderMedCard({ app: 'CareMateHK' }); } catch (e) { threw = true; }
ok(threw, 'own backup rejected by ElderMedCard importer');

console.log('== official resources ==');
ok(A.OFFICIAL_RESOURCES.some(r => r.phone === '999'), '999 present');
ok(A.OFFICIAL_RESOURCES.some(r => r.phone === '182183'), 'caregiver hotline 182183 present');
ok(A.OFFICIAL_RESOURCES.some(r => r.phone === '23432255'), 'SWD hotline present');
for (const r of A.OFFICIAL_RESOURCES) {
  ok(r.name['zh-HK'] && r.name['zh-CN'] && r.name.en, 'resource ' + r.id + ' trilingual name');
}

console.log('== privacy / static checks ==');
ok(!/googletagmanager|google-analytics|facebook\.net|adsbygoogle|doubleclick/i.test(html), 'no analytics/ads scripts');
ok(!/fetch\s*\(|XMLHttpRequest/.test(m[1]), 'logic makes no network requests');
ok(!/api[_-]?key/i.test(html.replace(/API Key/g, '')), 'no API key handling');
ok(html.includes('localStorage'), 'localStorage persistence');
ok(html.includes('manifest.webmanifest'), 'PWA manifest linked');
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
ok(sw.includes('caches.open'), 'service worker caches for offline');
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.webmanifest'), 'utf8'));
eq(manifest.display, 'standalone', 'manifest standalone');
ok(manifest.icons.length >= 2, 'manifest icons');
for (const size of [512, 192, 180, 64, 32]) {
  ok(fs.existsSync(path.join(__dirname, '..', 'assets', 'icon-' + size + '.png')), 'icon-' + size + '.png exists');
}


console.log('== restore point + taken sanitise + allergy round-trip ==');
const elderWithAllergy=Object.assign({},elderCardBackup,{elders:[{id:'e-old',name:'婆婆',note:'',allergy:'青霉素',conditions:'血壓',clinic:'醫院',district:'沙田區'}],
 taken:{'2026-12-19':{'m-old':true,'x':false},'bad':{'m-old':true}}});
const imp2=A.importElderMedCard(elderWithAllergy);
eq(imp2.elders[0].allergy,'青霉素','ElderCard allergy preserved into CareMate');
eq(imp2.elders[0].district,'沙田區','ElderCard district preserved');
eq(imp2.taken,{'2026-12-19':{'m-old':true}},'taken sanitised on ElderCard import');
const rp=A.makeRestorePoint(imp2,new Date(2026,11,22,20,30));
eq(A.restorePointState(rp).elders[0].allergy,'青霉素','restore point restores elder data');
let threw2=false;try{A.restorePointState(null);}catch(e){threw2=true;}
ok(threw2,'bad restore point rejected');
for(const l of langs)ok(A.I18N[l].importConfirm&&A.I18N[l].undoImport&&A.I18N[l].importTooBig,l+' import/restore i18n present');
ok(html.includes('update-check:start'),'update-check banner present (same-origin only)');
ok(!/raw\.githubusercontent/.test(html),'update-check has no remote URL (sensitive app)');

console.log('== encrypted backup ==');
(async()=>{
  const plain=A.exportData(A.demoState());
  const env=await A.encryptBackup(plain,'correct horse battery');
  ok(A.isEncryptedBackup(env)&&env.cipher==='AES-GCM-256'&&env.iterations>=100000,'encrypted envelope params');
  ok(!JSON.stringify(env).includes('示範藥'),'no plaintext medicine name in encrypted file');
  const back=await A.decryptBackup(env,'correct horse battery');
  eq(back.app,'CareMateHK','decrypt round-trip');
  let bad=false;try{await A.decryptBackup(env,'wrong password here');}catch(e){bad=true;}
  ok(bad,'wrong password rejected');
  const tampered=JSON.parse(JSON.stringify(env));
  tampered.data=(tampered.data[0]==='A'?'B':'A')+tampered.data.slice(1);
  bad=false;try{await A.decryptBackup(tampered,'correct horse battery');}catch(e){bad=true;}
  ok(bad,'tampered file rejected');
  bad=false;try{await A.encryptBackup(plain,'short');}catch(e){bad=true;}
  ok(bad,'short password rejected');
  for(const l of langs)ok(A.I18N[l].encExport&&A.I18N[l].encHint&&A.I18N[l].encWrong,l+' encrypted-backup i18n present');
  console.log('\n' + pass + '/' + (pass + fail) + ' tests passed');
  process.exit(fail ? 1 : 0);
})();
