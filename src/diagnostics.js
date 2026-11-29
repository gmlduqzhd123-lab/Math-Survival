const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const MISCONCEPTION_LABELS = {
  'miss-carry': { label: '받아올림 누락', tip: '일의 자리 합이 10을 넘을 때 십의 자리에 1을 올려 더해 보세요.' },
  'borrow-error': { label: '받아내림 착오', tip: '큰 자리에서 10을 빌려왔을 때 남은 수를 1 줄여 계산해요.' },
  'subtract-instead': { label: '덧셈·뺄셈 혼동', tip: '기호(+, −)를 먼저 확인하고 구하는 값이 커지는지 작아지는지 살펴보세요.' },
  'add-instead': { label: '연산 기호 착오 (더셈으로 계산)', tip: '묻는 연산 기호(−, ×, ÷)에 맞게 계산했는지 확인해 보세요.' },
  'one-group-missing': { label: '묶음 수 1개 빠뜨림', tip: '곱하는 수만큼 모두 빠짐없이 더했는지 확인해 보세요.' },
  'multiply-instead': { label: '나눗셈·합계 대신 곱셈 적용', tip: '문제에서 묶음을 나누거나 합계를 묻는지 다시 읽어 보세요.' },
  'add-denominators': { label: '분모끼리 더하는 실수', tip: '분수의 덧셈·뺄셈에서는 통분 후 분자만 계산하고 분모는 그대로 둡니다.' },
  'multiply-numerators': { label: '분자끼리 곱하는 실수', tip: '분수의 덧셈에서는 분자를 곱하지 않고 더합니다.' },
  'miss-common-numerators': { label: '통분 시 분자 배수 누락', tip: '분모에 곱한 같은 수를 분자에도 꼭 곱해 통분하세요.' },
  'miss-denominator-product': { label: '분수 곱셈에서 분모 곱 누락', tip: '분수의 곱셈은 분자는 분자끼리, 분모는 분모끼리 모두 곱합니다.' },
  'no-reciprocal': { label: '나누는 분수를 뒤집지 않음', tip: '분수의 나눗셈은 나누는 분수의 분모와 분자를 바꾸어 곱합니다.' },
  'miss-denominator': { label: '나눗셈 역수 계산 시 분모 누락', tip: '역수를 취한 뒤 두 분모의 곱을 잊지 말고 계산해 보세요.' },
  'decimal-place': { label: '소수점 자릿값 위치 오류', tip: '소수점 아래 자릿수를 먼저 세고 소수점을 찍는 위치를 맞춰 보세요.' },
  'one-sided-scale': { label: '나누는 수·나뉘는 수 소수점 한쪽만 이동', tip: '두 수의 소수점을 똑같은 칸 수만큼 옮겨 자연수 나눗셈으로 바꿔요.' },
  'no-conversion': { label: '단위 변환 없이 숫자만 옮김', tip: '1m = 100cm, 1분 = 60초 같은 단위 관계를 먼저 곱해 주세요.' },
  'ten-instead-hundred': { label: '1m = 10cm로 잘못 변환', tip: '1미터(m)는 10센티미터가 아니라 100센티미터(cm)입니다.' },
  'hundred-instead-sixty': { label: '1분 = 100초로 잘못 변환', tip: '시간 단위는 100진법이 아니라 1분 = 60초입니다.' },
  'perimeter-instead': { label: '넓이 대신 둘레를 계산함', tip: '직사각형의 넓이는 (가로 + 세로)×2가 아니라 가로 × 세로입니다.' },
  'miss-height': { label: '부피 계산 시 높이 누락', tip: '직육면체의 부피는 가로 × 세로 × 높이를 모두 곱해야 합니다.' },
  'sum-known-angles': { label: '알려진 두 각만 더하고 180°에서 안 뺌', tip: '세 각의 합 180도에서 두 각을 뺀 값이 나머지 한 각입니다.' },
  'full-turn-instead': { label: '삼각형 각의 합을 360°로 착각', tip: '사각형은 360도, 삼각형의 세 각의 합은 180도입니다.' },
  'repeat-last': { label: '규칙에서 바로 앞 수 그대로 선택', tip: '숫자가 일정하게 얼마씩 커지거나 작아지는지 차이를 구해 더하세요.' },
  'skip-one': { label: '규칙에서 한 칸 건너뛴 값 선택', tip: '바로 이전 수에 규칙 간격을 한 번만 더해 보세요.' },
  'no-division': { label: '평균 계산 시 합계만 구하고 나누지 않음', tip: '모두 더한 값에 자료의 개수(3)를 나누어야 평균이 됩니다.' },
  'wrong-count': { label: '평균 계산 시 자료 개수(÷) 착오', tip: '더한 자료가 모두 몇 개인지 세어 그 수로 나누어 보세요.' },
  'no-hundred-division': { label: '백분율 계산 시 ÷100 누락', tip: '전체에 비율(%)을 곱한 뒤 반드시 100으로 나누세요.' },
  'add-factor': { label: '비의 배율 대신 더하기 적용', tip: '비에서는 같은 수를 더하는 것이 아니라 같은 배를 곱해야 합니다.' },
  'no-scale': { label: '비의 뒤항 변환 없이 그대로 사용', tip: '전항이 몇 배 되었는지 구해 후항에도 똑같이 곱해 보세요.' },
  'miss-one-edge': { label: '도형 변의 수 1개 적게 셈', tip: '시작 꼭짓점을 정해 한 바퀴 돌며 변을 하나씩 짚어 세어 보세요.' },
  'extra-edge': { label: '도형 변의 수 1개 많게 셈', tip: '처음 센 변을 중복해서 세지 않았는지 확인해 보세요.' },
  'ten-scale': { label: '0.1의 개수를 10배로 착각', tip: '0.1이 몇 번 모여 그 소수가 되는지 한 칸씩 세어 보세요.' },
  'complement-ten': { label: '1에서의 나머지(10 − n)로 착각', tip: '비어 있는 칸이 아니라 색칠된 0.1 조각의 개수를 읽어 보세요.' },
  'wrong-denominator': { label: '분수 뺄셈에서 분모 변형', tip: '분모가 같은 분수 뺄셈은 분모는 그대로 두고 분자만 뺍니다.' },
  'subtract-denominators': { label: '이분모 뺄셈에서 분모끼리 뺌', tip: '두 분모의 최소공배수로 통분한 뒤 분자만 빼세요.' },
  'read-morning-instead': { label: '그래프에서 묻지 않은 시점 값 읽음', tip: '문제가 오전과 오후 중 어느 시점을 묻는지 다시 확인하세요.' },
  'read-diff-instead': { label: '전체 값 대신 두 시점의 차이만 읽음', tip: '오후 점의 눈금 위치에 적힌 실제 값을 그대로 읽어 보세요.' },
  'repeat-given': { label: '전체 100%에서 빼지 않고 주어진 % 선택', tip: '띠·원그래프의 전체 합은 100%이므로 100에서 주어진 비율을 빼세요.' },
  'half-instead': { label: '기준을 100% 대신 50%로 계산', tip: '두 항목 비율의 합은 반(50%)이 아니라 전체(100%)입니다.' },
  'lcm-instead': { label: '최대공약수 대신 최소공배수 구함', tip: '공약수는 두 수를 나누어떨어지게 하는 작은 수 중 가장 큰 수입니다.' },
  'smaller-number': { label: '두 수 중 작은 수를 그대로 공약수로 선택', tip: '작은 수가 큰 수를 나누어떨어지게 할 때만 최대공약수가 됩니다.' },
  'gcd-instead': { label: '최소공배수 대신 최대공약수 구함', tip: '공배수는 두 수의 배수 가운데 공통인 가장 작은 수입니다.' },
  'product-instead': { label: '공통 약수로 나누지 않고 두 수를 그대로 곱함', tip: '최소공배수는 (두 수의 곱) ÷ 최대공약수로 구할 수 있어요.' },
  impossible: { label: '가능성을 0(절대 안 일어남)으로 혼동', tip: '원하는 구슬이 하나도 없을 때만 가능성이 0입니다.' },
  'quarter-confusion': { label: '가능성 비율(1/4) 착오', tip: '전체 경우의 수 분의 원하는 경우의 수를 분수로 적어 보세요.' },
  'half-confusion': { label: '가능성을 무조건 반반(1/2)으로 선택', tip: '원하는 구슬의 수와 전체 구슬의 수가 정말 반인지 확인하세요.' },
  'three-quarter-confusion': { label: '가능성 비율(3/4) 착오', tip: '전체 구슬 수에서 빨간 구슬 수의 비율을 구해 보세요.' },
  certain: { label: '가능성을 1(반드시 일어남)으로 혼동', tip: '모든 구슬이 원하는 색일 때만 가능성이 1입니다.' },
  'near-value': { label: '정답 근처 어림·계산 실수', tip: '마지막 받아올림·단위·약분 검산을 한 번 더 해 보세요.' }
};

export function extractMisconception(answer) {
  if (!answer || answer.correct) return null;
  if (answer.misconception && answer.misconception !== 'correct') return answer.misconception;
  const opts = answer.problem?.options;
  const tags = answer.problem?.optionMisconceptions;
  if (Array.isArray(opts) && Array.isArray(tags) && answer.selected != null) {
    const idx = opts.findIndex(v => String(v) === String(answer.selected));
    if (idx >= 0 && tags[idx] && tags[idx] !== 'correct') return tags[idx];
  }
  return null;
}

export function analyzeMisconceptions(answers, limit = 3) {
  const counts = new Map();
  for (const ans of answers || []) {
    const code = extractMisconception(ans);
    if (!code) continue;
    const item = counts.get(code) || {
      code,
      ...(MISCONCEPTION_LABELS[code] || { label: code, tip: '계산 과정을 한 단계씩 검산해 보세요.' }),
      count: 0,
      examples: []
    };
    item.count++;
    if (ans.text && item.examples.length < 2 && !item.examples.includes(ans.text)) item.examples.push(ans.text);
    counts.set(code, item);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

export function seoulDay(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

function shiftDay(dayStr, deltaDays) {
  const [y, m, d] = dayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function computeStreak(records, now = new Date()) {
  const days = new Set();
  for (const r of records || []) {
    if (!r?.date) continue;
    const day = seoulDay(r.date);
    if (day) days.add(day);
  }
  const today = seoulDay(now);
  const yesterday = shiftDay(today, -1);
  let currentStreak = 0;
  let cursor = days.has(today) ? today : days.has(yesterday) ? yesterday : '';
  while (cursor && days.has(cursor)) {
    currentStreak++;
    cursor = shiftDay(cursor, -1);
  }
  const sorted = [...days].sort();
  let bestStreak = 0, run = 0, prev = '';
  for (const d of sorted) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    prev = d;
  }
  const last7 = [];
  for (let i = 6; i >= 0; i--) {
    const day = shiftDay(today, -i);
    last7.push({ day, label: Number(day.slice(8)) + '일', active: days.has(day) });
  }
  return { currentStreak, bestStreak, totalDays: days.size, last7 };
}

export function renderTrendSVG(records) {
  const scored = (records || []).filter(r => typeof r?.accuracy === 'number').slice(-10);
  if (scored.length < 2) return '';
  const w = 360, h = 96, padX = 28, padY = 14, innerW = w - padX * 2, innerH = h - 34;
  const pts = scored.map((r, i) => {
    const x = +(padX + (innerW * i) / (scored.length - 1)).toFixed(1);
    const y = +(padY + innerH - (Math.max(0, Math.min(100, r.accuracy)) / 100) * innerH).toFixed(1);
    return { x, y, acc: r.accuracy };
  });
  const poly = pts.map(p => `${p.x},${p.y}`).join(' ');
  const avgMsList = scored.flatMap(r => (r.answers || []).map(a => a.responseMs).filter(v => typeof v === 'number' && v >= 0));
  const avgSec = avgMsList.length ? (avgMsList.reduce((s, v) => s + v, 0) / avgMsList.length / 1000).toFixed(1) : null;
  const dots = pts.map(p => `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="#2e7d3a" stroke="#fffdf7" stroke-width="1.4"><title>${p.acc}%</title></circle>`).join('');
  const labels = `<text x="6" y="18" font-size="10" fill="#425d53">100%</text><text x="12" y="${padY + innerH + 3}" font-size="10" fill="#425d53">0%</text>` +
    `<text x="${w / 2}" y="90" text-anchor="middle" font-size="11" font-weight="700" fill="#2f4a2e">최근 ${scored.length}회 정답률 (최근 ${scored.at(-1).accuracy}%${avgSec ? ` · 평균 ${avgSec}초/문항` : ''})</text>`;
  return `<svg class="trendChart" viewBox="0 0 ${w} ${h}" role="img" aria-label="최근 학습 정답률 추이"><line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="#dce5d5" stroke-dasharray="3 3"/><line x1="${padX}" y1="${padY + innerH / 2}" x2="${w - padX}" y2="${padY + innerH / 2}" stroke="#dce5d5" stroke-dasharray="3 3"/><line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="#b6cdbd"/><polyline points="${poly}" fill="none" stroke="#2e7d3a" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${dots}${labels}</svg>`;
}

export function renderMisconceptionRows(items) {
  return (items || []).map(it =>
    `<div class="misconceptionRow"><strong>${esc(it.label)} (${it.count}회)</strong><small>${esc(it.tip)}</small></div>`
  ).join('');
}
