'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { extractTestableFn } = require('../dashboard/extractTestableFn');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'DeseTourDashboard.jsx'), 'utf8');
const labels = (() => { const b = SRC.slice(SRC.indexOf('// TESTABLE:_calLabels:start'), SRC.indexOf('// TESTABLE:_calLabels:end')); return new Function(`${b}\nreturn { _calTourShort, _calLangShort };`)(); })();
const suggest = (() => { const l = SRC.slice(SRC.indexOf('// TESTABLE:_calLabels:start'), SRC.indexOf('// TESTABLE:_calLabels:end'));
  const b = SRC.slice(SRC.indexOf('// TESTABLE:_calMergeSuggestions:start'), SRC.indexOf('// TESTABLE:_calMergeSuggestions:end'));
  return new Function(`${l}\n${b}\nreturn _calMergeSuggestions;`)(); })();

const E = (o) => ({ id: o.id, dayISO: o.day, tour: o.tour || 'Bosforo y Barrio Sultanahmet', tourLanguage: o.lang || 'İtalyanca', paxTotal: o.pax || 2, guest: o.guest || o.id, guide: o.guide || null, externalBookingId: o.ext || null, resNumber: 'R-' + o.id });

test('calendar labels: short tour names and language codes', () => {
  assert.equal(labels._calTourShort('Bosforo y Barrio Sultanahmet'), 'Bosforo');
  assert.equal(labels._calTourShort('Crociera sul Bosforo + Moschea Blu'), 'Bosforo');
  assert.equal(labels._calTourShort('Topkapi Palace Complete Tour: Harem & Hagia Irene'), 'Topkapı');
  assert.equal(labels._calTourShort('Estambul Histórica'), 'Estambul Hist.');
  assert.equal(labels._calTourShort('Grand Bazaar Experience'), 'Grand Bazaar');
  assert.deepEqual(['İtalyanca', 'İspanyolca', 'Portekizce', ''].map(labels._calLangShort), ['IT', 'ES', 'PT', '']);
});

test('merge suggestions (±2 days): groups of the same tour + language within 2 days gather on one day; never across languages, wider gaps or the past', () => {
  const ev = [
    E({ id: 'a', day: '2026-12-15', pax: 2 }), E({ id: 'b', day: '2026-12-17', pax: 3 }),              // 2 days apart → 15 moves to 17 (more guests)
    E({ id: 'c', day: '2026-12-20', pax: 2 }), E({ id: 'd', day: '2026-12-21', pax: 4, guide: 'Ayşe' }), E({ id: 'e', day: '2026-12-22', pax: 1 }), // three days → all to 21
    E({ id: 'f', day: '2026-12-21', pax: 2, lang: 'Portekizce' }),                                        // other language
    E({ id: 'g', day: '2026-12-26', pax: 2 }), E({ id: 'h', day: '2026-12-29', pax: 2 }),                 // 3 days apart → no
    E({ id: 'i', day: '2026-11-29', pax: 2 }), E({ id: 'j', day: '2026-12-01', pax: 2 }),                 // the earlier one is in the past
  ];
  const s = suggest(ev, '2026-11-30', 90);
  assert.deepEqual(s.map(x => [x.tourShort, x.lang, x.keep.day, x.moves.map(m => `${m.day}:${m.days}:${m.direction}`), x.totalPax, x.saved]), [
    ['Bosforo', 'İtalyanca', '2026-12-17', ['2026-12-15:2:later'], 5, 1],
    ['Bosforo', 'İtalyanca', '2026-12-21', ['2026-12-20:1:later', '2026-12-22:1:earlier'], 7, 2],
  ]);
  const near = suggest([E({ id: 'x', day: '2026-12-01', pax: 2 }), E({ id: 'y', day: '2026-12-02', pax: 2 })], '2026-11-30', 90);
  assert.deepEqual(near.map(x => [x.keep.day, x.moves[0].day]), [['2026-12-01', '2026-12-02']], 'tie → the earlier day stays');
  assert.match(SRC, /const _CAL_MERGE_WINDOW_DAYS = 2;/);
});

test('calendar view lives in the address so Back returns to the previous view; real start time on events', () => {
  assert.match(SRC, /navigate\(`\/calendar\/\$\{_CAL_VIEW_TO_URL\[v\]\}\/\$\{offset\}`\)/);
  assert.match(SRC, /<CalendarPage param=\{param\} subParam=\{subParam\} navigate=\{navigate\}\/>/);
  assert.match(SRC, /<PageRouter base=\{base\} param=\{param\} subParam=\{subParam\}/);
  assert.match(SRC, /T\$\{hm \|\| '09:00'\}:00`/, 'known check-in time is used instead of the fixed 09:00 anchor');
});

test('monthly view on desktop shows no Operasyon Özeti sidebar; daily/weekly keep it', () => {
  assert.match(SRC, /\{!\(effectiveView === "monthly" && !isMobile\) && <CalSidebar todayEvents=\{todayEvents\} weekEvents=\{visibleEvents\}\/>\}/);
});
