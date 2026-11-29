import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { qrMatrix, qrSVG } from '../src/v3/qr-gen.js';
import { strategyHint } from '../src/v3/math-combat.js';
import { renderQuestionVisual } from '../src/question-visual.js';
import { generateProblem } from '../src/math-engine.js';
import { createStore } from '../src/storage.js';
import { studentCSV, mergeResults } from '../src/v3/teacher.js';
import { TRACKS, createWorldSynth } from '../src/v3/music.js';
import { createProgress } from '../src/v3/progress.js';
import { speakableMath } from '../src/speech.js';
import { analyzeMisconceptions, extractMisconception, computeStreak, renderTrendSVG } from '../src/diagnostics.js';

const curriculum = JSON.parse(fs.readFileSync(new URL('../data/curriculum.json', import.meta.url), 'utf8'));

test('오프라인 QR 생성기는 ISO 18004 행렬 규칙과 긴 과제 URL을 지원한다', () => {
  const shortMat = qrMatrix('https://gmlduqzhd123-lab.github.io/Math-Survival/');
  const n = shortMat.length;
  assert.equal((n - 17) % 4, 0);
  assert.equal(shortMat[0][0], 1);
  assert.equal(shortMat[0][6], 1);
  assert.equal(shortMat[6][0], 1);
  assert.equal(shortMat[n - 8][8], 1);
  // Format bit 0 and bit 14 mirror consistency
  assert.equal(shortMat[0][8], shortMat[8][n - 1]);
  assert.equal(shortMat[8][0], shortMat[n - 1][8]);

  const longUrl = 'https://gmlduqzhd123-lab.github.io/Math-Survival/?task=%7B%22version%22%3A1%2C%22grade%22%3A4%2C%22domain%22%3A%22number%22%2C%22unit%22%3A%22g4-add%22%2C%22level%22%3A2%2C%22auto%22%3Atrue%2C%22target%22%3A20%2C%22limit%22%3A600%2C%22combat%22%3A%22easy%22%2C%22questionMode%22%3A%22orbs%22%7D';
  const longMat = qrMatrix(longUrl);
  assert(longMat.length >= 57, `expected V10+ matrix for long URL, got ${longMat.length}`);
  const svg = qrSVG(longUrl, '과제 QR');
  assert(svg.startsWith('<svg ') && svg.includes('aria-label="과제 QR"') && svg.includes('<path d="M'));
});

test('2단계 힌트의 1단계 전략 힌트는 정답 풀이를 누설하지 않고 모든 유형을 다룬다', () => {
  const seenTypes = new Set();
  for (const g of curriculum.grades) {
    for (const u of g.units) {
      const p = generateProblem({ grade: g.grade, domain: u.domain, unit: u.id, level: u.supportedLevels[0], seed: 7 }, curriculum);
      const hint = strategyHint(p);
      seenTypes.add(p.type);
      assert.equal(typeof hint, 'string');
      assert(hint.length >= 10, `${p.type}: hint too short`);
      assert.notEqual(hint, p.explain, `${p.type}: strategy hint equals full explanation`);
    }
  }
  assert(seenTypes.size >= 20);
});

test('그래프 시각 자료는 색상에만 의존하지 않고 패턴과 기호 라벨을 함께 제공한다', () => {
  const host = { innerHTML: '', hidden: true };
  renderQuestionVisual({ type: 'barGraph', operands: [5, 8], grade: 3 }, host);
  assert.equal(host.hidden, false);
  assert(host.innerHTML.includes('id="qvHatch"') && host.innerHTML.includes('url(#qvHatch)'));

  renderQuestionVisual({ type: 'percentGraph', operands: [40], grade: 6 }, host);
  assert(host.innerHTML.includes('url(#qvHatch)'));
  assert(host.innerHTML.includes('■ 축구 40%') && host.innerHTML.includes('▤ 농구 □%'));
  assert(!host.innerHTML.includes('초록:') && !host.innerHTML.includes('노랑:'));
});

test('CSS 괄호 균형 및 서비스 워커 앱 셸 필수 자산 등록 확인', () => {
  const css = fs.readFileSync(new URL('../src/play-ui.css', import.meta.url), 'utf8');
  const opens = (css.match(/\{/g) || []).length;
  const closes = (css.match(/\}/g) || []).length;
  assert.equal(opens, closes, `play-ui.css unbalanced braces: {=${opens}, }=${closes}`);

  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert(sw.includes("'./src/tokens.css'"));
  assert(sw.includes("'./src/v3/qr-gen.js'"));
  const shellMatch = sw.match(/APP_SHELL\s*=\s*\[([\s\S]*?)\]/);
  assert(shellMatch, 'APP_SHELL array missing in sw.js');
  const shellEntries = [...shellMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert(shellEntries.length > 10);
  assert.equal(new Set(shellEntries).size, shellEntries.length, 'sw.js APP_SHELL contains duplicate entries');

  const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.background_color, '#fff3d6');
});

function parseRational(text) {
  const s = String(text).trim();
  if (s.includes('/')) {
    const [n, d] = s.split('/').map(Number);
    return d ? n / d : NaN;
  }
  return Number(s);
}

test('가능성(probability) 문항 선택지는 항상 [0, 1] 구간이고 신규 유형 힌트 및 오개념 오답지가 완비된다', () => {
  const probUnits = curriculum.grades.flatMap(g => g.units.map(u => ({ grade: g.grade, ...u }))).filter(u => u.type === 'probability');
  assert(probUnits.length >= 1, 'probability unit should exist');
  for (const u of probUnits) {
    for (const level of u.supportedLevels) {
      for (let seed = 1; seed <= 200; seed++) {
        const p = generateProblem({ grade: u.grade, domain: u.domain, unit: u.id, level, seed }, curriculum);
        assert.equal(p.options.length, 4);
        assert.equal(new Set(p.options).size, 4);
        assert(p.options.includes(p.answer));
        for (const opt of p.options) {
          const v = parseRational(opt);
          assert(Number.isFinite(v) && v >= 0 && v <= 1, `probability option out of [0,1]: ${opt} (seed=${seed}, level=${level})`);
        }
      }
    }
  }

  const fallback = strategyHint({ type: '__unknown__' });
  for (const type of ['commonDivisor', 'commonMultiple', 'probability']) {
    const hint = strategyHint({ type });
    assert.notEqual(hint, fallback, `${type} fell back to generic hint`);
  }
  assert.notEqual(strategyHint({ type: 'commonDivisor' }), strategyHint({ type: 'commonMultiple' }));

  const targetTypes = new Set([
    'fractionSubtract', 'commonDivisor', 'commonMultiple', 'percentGraph',
    'lineGraph', 'correspondence', 'decimalSubtract', 'decimalPlace',
    'unlikeSubtract', 'tableCount', 'pictureGraph', 'barGraph'
  ]);
  const unitsByType = curriculum.grades.flatMap(g => g.units.map(u => ({ grade: g.grade, ...u }))).filter(u => targetTypes.has(u.type));
  assert(unitsByType.length >= 10);
  for (const u of unitsByType) {
    for (let seed = 1; seed <= 20; seed++) {
      const p = generateProblem({ grade: u.grade, domain: u.domain, unit: u.id, level: u.supportedLevels[0], seed }, curriculum);
      assert.equal(p.options.length, 4, `${u.type} options count`);
      assert.equal(new Set(p.options).size, 4, `${u.type} duplicate options at seed ${seed}`);
      assert(p.options.includes(p.answer), `${u.type} answer missing from options`);
      assert(Array.isArray(p.optionMisconceptions) && p.optionMisconceptions.length === 4, `${u.type} optionMisconceptions missing`);
    }
  }
});

test('부분 삭제는 남은 단원 숙련도를 보존하고 전체 삭제만 숙련도를 비운다', () => {
  const map = new Map();
  const mem = {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
  const store = createStore(mem);
  const makeRec = (sessionId, unit, correct) => ({
    schemaVersion: 2,
    sessionId,
    date: '2026-11-24T00:00:00.000Z',
    config: { grade: 3, domain: 'number', unit, level: 2, mode: 'survival' },
    outcome: 'complete',
    score: 100,
    survivalSeconds: 30,
    level: 2,
    kills: 5,
    correct: correct ? 1 : 0,
    wrong: correct ? 0 : 1,
    accuracy: correct ? 100 : 0,
    hintCount: 0,
    answers: [{
      instanceId: sessionId + '-q1',
      unit,
      type: unit === 'g3-div' ? 'divide' : 'add',
      level: 2,
      text: '6 ÷ 2 = ?',
      selected: correct ? '3' : '2',
      answer: '3',
      correct,
      hintUsed: false,
      review: false,
      elapsed: 5,
      responseMs: 1200,
      date: '2026-11-24T00:00:00.000Z'
    }]
  });

  assert.equal(store.save(makeRec('rec-1', 'g3-div', true), { 'g3-div': { level: 3, streak: 2, due: [] } }), true);
  assert.equal(store.save(makeRec('rec-2', 'g4-add', false), { 'g3-div': { level: 3, streak: 2, due: [] }, 'g4-add': { level: 2, streak: 0, due: ['q'] } }), true);

  assert.equal(store.remove(['rec-1'], false), true);
  assert.equal(store.data.records.length, 1);
  assert.equal(store.data.records[0].sessionId, 'rec-2');
  assert.equal(store.data.mastery['g3-div'], undefined);
  assert(store.data.mastery['g4-add'], 'remaining unit mastery should stay intact after partial delete');

  assert.equal(store.remove([], true), true);
  assert.equal(store.data.records.length, 0);
  assert.deepEqual(store.data.mastery, {});
});

test('도형·각도·넓이·부피·분수 문제에 컴팩트 qvCompact SVG를 생성한다', () => {
  const host = { innerHTML: '', hidden: true };
  for (const problem of [
    { type: 'shapes', operands: [4, 1], grade: 2 },
    { type: 'angle', operands: [50, 60], grade: 4 },
    { type: 'area', operands: [6, 4], grade: 5 },
    { type: 'volume', operands: [3, 4, 5], grade: 6 },
    { type: 'fraction', operands: [2, 3, 7], grade: 3 }
  ]) {
    renderQuestionVisual(problem, host);
    assert.equal(host.hidden, false, `${problem.type} visual hidden`);
    assert(host.innerHTML.includes('class="qvCompact"'), `${problem.type} missing qvCompact`);
    assert(host.innerHTML.includes('viewBox="0 0 360 64"'), `${problem.type} missing compact viewBox`);
  }
});

test('studentCSV는 UTF-8 BOM, 헤더, 정답률, 수식 인젝션 방지를 적용한다', () => {
  const csv = studentCSV({
    students: {
      '3번': { games: 1, total: 2, correct: 1 },
      '=bad': { games: 1, total: 1, correct: 0 }
    }
  });
  assert(csv.startsWith('\uFEFF'));
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines[0], '"번호","게임 수","응답 수","정답 수","오답 수","정답률(%)"');
  assert.equal(lines[1], '"3번","1","2","1","1","50"');
  assert.equal(lines[2], '"\'=bad","1","1","0","1","0"');
});

test('월드별 6곡 BGM 트랙과 모험 정산 내역 lastSettlement를 제공한다', () => {
  assert.deepEqual(Object.keys(TRACKS), ['forest', 'desert', 'library', 'ocean', 'clockwork', 'sky']);
  assert.equal(typeof createWorldSynth, 'function');

  const store = new Map();
  const progress = createProgress({
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); }
  });
  progress.settle({ id: 'r1', mode: 'survival', outcome: 'complete', seconds: 45, kills: 10, gold: 25, correct: 3, weapons: ['storm'], character: 'explorer', pet: 'fairy', seen: {} });
  assert.equal(progress.lastSettlement.runId, 'r1');
  assert.equal(progress.lastSettlement.runGold, 25);
  assert(progress.lastSettlement.totalGold >= 25);
});

test('speakableMath는 각도와 빈칸 뺄셈 기호를 자연스러운 한국어로 변환한다', () => {
  assert.equal(speakableMath('60° + 70° = ?°'), '60도 더하기 70도 는 ?도');
  assert.equal(speakableMath('10 − □ = 4'), '10 빼기 빈칸 은 4');
});

test('추가 시각 자료(fractionSubtract·decimalPlace·length·time·probability)도 qvCompact SVG를 생성한다', () => {
  const host = { innerHTML: '', hidden: true };
  for (const problem of [
    { type: 'fractionSubtract', operands: [5, 2, 7], grade: 4 },
    { type: 'decimalPlace', operands: [6], grade: 3 },
    { type: 'length', operands: [4], grade: 2 },
    { type: 'time', operands: [3], grade: 3 },
    { type: 'probability', operands: [1, 2], grade: 6 }
  ]) {
    renderQuestionVisual(problem, host);
    assert.equal(host.hidden, false, `${problem.type} visual hidden`);
    assert(host.innerHTML.includes('class="qvCompact"'), `${problem.type} missing qvCompact`);
    assert(host.innerHTML.includes('viewBox="0 0 360 64"'), `${problem.type} missing compact viewBox`);
  }
});

test('sw.js APP_SHELL은 icon-maskable-512.png를 포함하며 중복이 없다', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const shellMatch = sw.match(/APP_SHELL\s*=\s*\[([\s\S]*?)\]/);
  const shellEntries = [...shellMatch[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert(shellEntries.includes('./icons/icon-maskable-512.png'));
  assert(shellEntries.includes('./src/diagnostics.js'));
  assert.equal(new Set(shellEntries).size, shellEntries.length);

  for (const cssName of ['tokens.css', 'play-ui.css', 'cozy-ui.css', 'home.css']) {
    const cssText = fs.readFileSync(new URL('../src/' + cssName, import.meta.url), 'utf8');
    const opens = (cssText.match(/\{/g) || []).length;
    const closes = (cssText.match(/\}/g) || []).length;
    assert.equal(opens, closes, `${cssName} unbalanced braces: {=${opens}, }=${closes}`);
  }
});

test('mergeResults는 학생별 오답 상세 wrongByStudent를 집계하고 createWorldSynth는 음소거 시 오실레이터를 생성하지 않는다', () => {
  const rec = {
    schemaVersion: 2,
    sessionId: 'wrong-list-check',
    date: '2026-11-24T00:00:00.000Z',
    studentNo: 12,
    config: { grade: 3, mode: 'explore' },
    outcome: 'complete',
    answers: [
      { unit: 'g3-div', type: 'divide', level: 1, text: '8 ÷ 2 = ?', selected: '3', answer: '4', correct: false },
      { unit: 'g3-div', type: 'divide', level: 1, text: '6 ÷ 2 = ?', selected: '3', answer: '3', correct: true }
    ]
  };
  const merged = mergeResults([{ name: '12.json', text: JSON.stringify(rec) }]);
  assert.equal(merged.students['12번'].total, 2);
  assert.equal(merged.students['12번'].correct, 1);
  assert.equal(merged.wrongByStudent['12번'].length, 1);
  assert.equal(merged.wrongByStudent['12번'][0].text, '8 ÷ 2 = ?');

  let oscCalls = 0;
  const ctx = {
    state: 'running',
    currentTime: 0,
    createOscillator() { oscCalls++; return { type: 'sine', frequency: { value: 0 }, connect() {}, start() {}, stop() {} }; },
    createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
  };
  const synth = createWorldSynth(ctx, {}, () => 'forest', () => true);
  synth.start();
  assert.equal(oscCalls, 0);
  synth.stop();
});

test('오개념 진단·연속 학습 스트릭·추이 그래프가 정확히 계산된다', () => {
  const wrongA = { correct: false, text: '6 + 7 = ?', selected: '3', misconception: 'miss-carry' };
  const wrongB = {
    correct: false,
    text: '가로 4, 세로 3 직사각형 넓이는?',
    selected: '14cm²',
    problem: { options: ['12cm²', '14cm²', '7cm²', '10cm²'], optionMisconceptions: ['correct', 'perimeter-instead', 'add-instead', 'near-value'] }
  };
  assert.equal(extractMisconception(wrongA), 'miss-carry');
  assert.equal(extractMisconception(wrongB), 'perimeter-instead');

  const top = analyzeMisconceptions([wrongA, wrongA, wrongB], 3);
  assert.equal(top[0].code, 'miss-carry');
  assert.equal(top[0].count, 2);
  assert.equal(top[1].code, 'perimeter-instead');

  const now = new Date('2026-11-29T12:00:00+09:00');
  const records = [
    { date: '2026-11-26T10:00:00+09:00', accuracy: 60, answers: [{ responseMs: 3000 }] },
    { date: '2026-11-27T10:00:00+09:00', accuracy: 70, answers: [{ responseMs: 2500 }] },
    { date: '2026-11-28T10:00:00+09:00', accuracy: 80, answers: [{ responseMs: 2000 }] },
    { date: '2026-11-29T10:00:00+09:00', accuracy: 90, answers: [{ responseMs: 1500 }] }
  ];
  const streak = computeStreak(records, now);
  assert.equal(streak.currentStreak, 4);
  assert.equal(streak.bestStreak, 4);
  assert.equal(streak.last7.length, 7);
  assert.equal(streak.last7[6].active, true);

  const svg = renderTrendSVG(records);
  assert(svg.includes('class="trendChart"') && svg.includes('최근 4회 정답률 (최근 90%'));
});
