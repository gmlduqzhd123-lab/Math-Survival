import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { qrMatrix, qrSVG } from '../src/v3/qr-gen.js';
import { strategyHint } from '../src/v3/math-combat.js';
import { renderQuestionVisual } from '../src/question-visual.js';
import { generateProblem } from '../src/math-engine.js';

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
});
