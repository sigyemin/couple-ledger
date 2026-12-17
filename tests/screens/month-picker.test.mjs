// 달 바로 고르기 (CL-079) — 합성 값만
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MIN_YEAR, yearRange, clampYear, yearCells, cellLabel, monthsWithData } from '../../app/screens/month-picker-model.js';
import { monthTitle, openMonthPicker } from '../../app/screens/month-picker.js';

// ---------------------------------------------------------------- 계산
test('12칸: 지금 보는 달·이번 달·미래 달·거래 있는 달 표시', () => {
  const has = new Set(['2026-03-01', '2026-09-01']);
  const c = yearCells(2026, '2026-09-01', '2026-12-01', has);
  assert.equal(c.length, 12);
  assert.deepEqual(c.map((x) => x.label), ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월']);
  assert.equal(c[0].monthStart, '2026-01-01');
  assert.equal(c[11].monthStart, '2026-12-01');
  assert.deepEqual(c.filter((x) => x.selected).map((x) => x.label), ['9월']);
  assert.deepEqual(c.filter((x) => x.today).map((x) => x.label), ['12월']);
  assert.deepEqual(c.filter((x) => x.has).map((x) => x.label), ['3월', '9월']);
  assert.ok(c.every((x) => !x.future));
  const next = yearCells(2027, '2026-09-01', '2026-12-01', null);
  assert.ok(next.every((x) => x.future && !x.selected && x.has === null));
  assert.equal(cellLabel(2026, c[8]), '2026년 9월, 지금 보는 달, 거래 있음');
  assert.equal(cellLabel(2026, c[11]), '2026년 12월, 이번 달');
});

test('연도 범위: 2000 ~ 올해+1, 범위 밖은 끝으로', () => {
  assert.deepEqual(yearRange('2026-12-01'), { min: MIN_YEAR, max: 2027 });
  assert.equal(clampYear(1999, '2026-12-01'), MIN_YEAR);
  assert.equal(clampYear(2030, '2026-12-01'), 2027);
  assert.equal(clampYear(2024, '2026-12-01'), 2024);
  assert.equal(clampYear('x', '2026-12-01'), MIN_YEAR);
});

test('거래 있는 달: 귀속월만, 형식이 틀린 값은 버림', () => {
  const s = monthsWithData([{ period_month: '2026-03-01' }, { period_month: '2026-09-01T00:00:00' }, { period_month: null }, { period_month: '2026-03-15' }]);
  assert.deepEqual([...s].sort(), ['2026-03-01', '2026-09-01']);
  assert.equal(monthsWithData(null).size, 0);
});

// ---------------------------------------------------------------- 화면 (최소 DOM 흉내, innerHTML 쓰면 실패)
function fakeDoc() {
  let focused = null;
  const make = (tag) => {
    const listeners = {};
    const n = {
      tagName: tag.toUpperCase(), children: [], attrs: {}, className: '', open: false, removed: false, disabled: false, parent: null, _text: '',
      get textContent() { return this._text + this.children.map((c) => c.textContent ?? '').join(''); },
      set textContent(v) { this._text = String(v); this.children = []; },
      set innerHTML(_) { throw new Error('innerHTML 사용 금지'); },
      append(...c) { for (const x of c) { if (typeof x === 'object') x.parent = n; this.children.push(x); } },
      replaceChildren(...c) { this.children = []; this.append(...c); },
      setAttribute(k, v) { this.attrs[k] = v; },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(t, f) { (listeners[t] ??= []).push(f); },
      dispatch(t, extra = {}) {
        const ev = { target: n, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...extra };
        (listeners[t] ?? []).forEach((f) => f(ev));
        return ev;
      },
      click() { this.dispatch('click'); },
      focus() { focused = n; },
      showModal() { this.open = true; },
      close() { this.open = false; this.dispatch('close'); },
      remove() { this.removed = true; },
      getBoundingClientRect() { return { left: 100, right: 300, top: 100, bottom: 400 }; },
      contains(x) { for (let p = x; p; p = p.parent) if (p === n) return true; return false; },
      querySelectorAll(sel) { return all(n).filter((x) => x !== n && x.tagName === sel.toUpperCase()); },
      querySelector(sel) {
        const want = sel === 'a[aria-current]' ? (x) => x.tagName === 'A' && x.attrs['aria-current'] : (x) => x.tagName === sel.toUpperCase();
        return all(n).find((x) => x !== n && want(x)) ?? null;
      },
    };
    return n;
  };
  const body = make('body');
  return { doc: { createElement: make, createTextNode: (t) => ({ textContent: t }), body, get activeElement() { return focused; } }, body, focused: () => focused };
}
const all = (n) => [n, ...(n.children ?? []).filter((c) => typeof c === 'object' && c.children).flatMap(all)];
const links = (d) => all(d).filter((x) => x.tagName === 'A');
const byLabel = (d, l) => all(d).find((x) => x.attrs?.['aria-label'] === l);
const tick = () => new Promise((r) => setTimeout(r, 0));
const hrefFor = (m) => `#/list?month=${m.slice(0, 7)}`;

function fakeDb(result) {
  const calls = [];
  return { calls, select: async (view, opts) => { calls.push({ view, opts }); return typeof result === 'function' ? result(opts) : result; } };
}

test('제목 버튼 → 대화상자: 12칸 링크(그 달 주소), 지금 보는 달 표시·초점, textContent만', async () => {
  const f = fakeDoc();
  const db = fakeDb({ data: [{ period_month: '2026-03-01' }, { period_month: '2026-09-01' }], error: null });
  const h1 = monthTitle({ text: '9월 내역', monthStart: '2026-09-01', hrefFor, db, today: '2026-12-01' }, f.doc);
  assert.equal(h1.tagName, 'H1');
  assert.equal(h1.className, 'title');
  const btn = h1.children[0];
  assert.equal(btn.tagName, 'BUTTON');
  assert.equal(btn.attrs['aria-haspopup'], 'dialog');
  assert.match(btn.textContent, /^9월 내역/);
  btn.click();
  const dialog = f.body.children[0];
  assert.equal(dialog.tagName, 'DIALOG');
  assert.equal(dialog.open, true);
  const ls = links(dialog);
  assert.equal(ls.length, 12);
  assert.equal(ls[0].attrs.href, '#/list?month=2026-01');
  assert.equal(ls[11].attrs.href, '#/list?month=2026-12');
  assert.equal(ls[8].attrs['aria-current'], 'page');
  assert.equal(f.focused(), ls[8]);
  assert.match(dialog.textContent, /2026년/);
  // 거래 있는 달: 귀속월만 읽고 그 해 범위로
  await tick();
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].view, 'v_monthly_summary');
  assert.equal(db.calls[0].opts.columns, 'period_month');
  assert.deepEqual(db.calls[0].opts.filters.map((x) => [x.col, x.op, x.value]), [['period_month', 'gte', '2026-01-01'], ['period_month', 'lte', '2026-12-01']]);
  const has = links(dialog).filter((a) => /\bhas\b/.test(a.className)).map((a) => a.attrs.href);
  assert.deepEqual(has, ['#/list?month=2026-03', '#/list?month=2026-09']);
  assert.match(links(dialog)[11].className, /\btoday\b/);
  // 거래 표시를 읽은 뒤 다시 그려도 초점은 같은 달 칸(새 요소)
  assert.notEqual(links(dialog)[8], ls[8]);
  assert.equal(f.focused(), links(dialog)[8]);
});

test('연도 바꾸기: 이전 해 → 그 해 주소·다시 읽기, 범위 끝에서는 버튼 꺼짐', async () => {
  const f = fakeDoc();
  const db = fakeDb({ data: [], error: null });
  openMonthPicker({ monthStart: '2001-05-01', hrefFor, db, today: '2026-12-01' }, f.doc);
  const dialog = f.body.children[0];
  const prev = byLabel(dialog, '이전 해');
  const next = byLabel(dialog, '다음 해');
  prev.click();
  assert.equal(links(dialog)[0].attrs.href, '#/list?month=2000-01');
  assert.equal(prev.disabled, true); // 2000년이 끝
  assert.ok(links(dialog).every((a) => !a.attrs['aria-current'])); // 보는 달은 2001년
  await tick();
  assert.deepEqual(db.calls.map((c) => c.opts.filters[0].value), ['2001-01-01', '2000-01-01']);
  prev.click(); // 더 못 감
  assert.equal(links(dialog)[0].attrs.href, '#/list?month=2000-01');
  // 올해+1까지
  const g = fakeDoc();
  openMonthPicker({ monthStart: '2027-01-01', hrefFor, db: null, today: '2026-12-01' }, g.doc);
  const d2 = g.body.children[0];
  assert.equal(byLabel(d2, '다음 해').disabled, true);
  assert.ok(links(d2).every((a) => /\bfuture\b/.test(a.className)));
  assert.equal(next.disabled, false);
});

test('거래 있는 달을 못 읽으면 표시 없이 고르기는 됨', async () => {
  for (const db of [fakeDb({ data: null, error: { code: 'x' } }), fakeDb(() => { throw new Error('net'); }), null]) {
    const f = fakeDoc();
    openMonthPicker({ monthStart: '2026-09-01', hrefFor, db, today: '2026-12-01' }, f.doc);
    await tick();
    const ls = links(f.body.children[0]);
    assert.equal(ls.length, 12);
    assert.ok(ls.every((a) => !/\bhas\b/.test(a.className)));
  }
});

test('닫기: Esc·닫기 버튼·바깥 누르기 → 닫고 제거, 제목 버튼으로 초점. 안쪽 여백 누르기는 그대로', () => {
  const run = (act) => {
    const f = fakeDoc();
    const h1 = monthTitle({ text: '9월', monthStart: '2026-09-01', hrefFor, today: '2026-12-01' }, f.doc);
    const btn = h1.children[0];
    btn.click();
    const dialog = f.body.children[0];
    act(dialog);
    return { dialog, btn, f };
  };
  const esc = run((d) => assert.equal(d.dispatch('cancel').defaultPrevented, true));
  assert.equal(esc.dialog.removed, true);
  assert.equal(esc.f.focused(), esc.btn);
  const closeBtn = run((d) => all(d).find((x) => x.tagName === 'BUTTON' && x.textContent === '닫기').click());
  assert.equal(closeBtn.dialog.removed, true);
  const outside = run((d) => d.dispatch('click', { clientX: 20, clientY: 20 }));
  assert.equal(outside.dialog.removed, true);
  assert.equal(outside.f.focused(), outside.btn);
  const inside = run((d) => d.dispatch('click', { clientX: 150, clientY: 150 }));
  assert.equal(inside.dialog.removed, false);
  assert.equal(inside.dialog.open, true);
  const pick = run((d) => links(d)[2].click()); // 링크 기본 동작이 주소를 바꾼다 — 대화상자는 닫힘
  assert.equal(pick.dialog.removed, true);
});

// ---------------------------------------------------------------- 적용 범위·출력 규칙
test('달을 쓰는 화면(홈·내역·정산·월 검토·리포트)이 같은 부품을 쓰고, 이전·다음 달 링크는 그대로', () => {
  for (const f of ['home', 'list', 'settle', 'review', 'report']) {
    const src = readFileSync(new URL(`../../app/screens/${f}.js`, import.meta.url), 'utf8');
    assert.match(src, /import \{ monthTitle \} from '\.\/month-picker\.js';/, f);
    assert.match(src, /monthTitle\(\{ text: /, f);
    assert.match(src, /'aria-label': label|'이전 달'/, f);
  }
  const src = ['month-picker.js', 'month-picker-model.js'].map((f) => readFileSync(new URL(`../../app/screens/${f}`, import.meta.url), 'utf8')).join('\n');
  assert.ok(!/innerHTML|insertAdjacentHTML|outerHTML|\.style\b|eval\(|new Function|console\.|localStorage/.test(src));
});
