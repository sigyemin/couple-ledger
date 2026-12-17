// =====================================================================
// 달 바로 고르기 (CL-079, 사용자 요청 12-17 "월 양옆 클릭으로만 움직여 과거 달로 가기 어려움")
// - 화면 머리의 달 제목을 버튼으로 바꾼다. 누르면 대화상자: 연도 바꾸기(‹ 2026 ›) + 12개월 칸(3×4)
// - 칸은 그 달 주소로 가는 링크(#/…?month=) → 주소·뒤로가기가 '이전 달'·'다음 달' 버튼과 같다
// - 데이터가 있는 달은 점으로 표시: v_monthly_summary(테스트 결제수단 제외, 거래가 있는 달만 행)의 period_month만 읽는다.
//   못 읽으면 표시 없이 그대로(고르기는 된다)
// - Esc·바깥 누르기·닫기 → 닫고 제목 버튼으로 초점 복귀. 글자는 textContent만(dom.js h)
// - 기존 ‹ › 링크와 좌우 밀기(CL-074, .month-nav a[aria-label])는 그대로
// 의존: ui/dom.js, router.js(currentMonth), screens/month-picker-model.js
// =====================================================================
import { h } from '../ui/dom.js';
import { currentMonth } from '../router.js';
import { yearOf, yearRange, clampYear, yearCells, cellLabel, monthsWithData } from './month-picker-model.js';

let seq = 0;

/** 그 해에 거래가 있는 달(모르면 null). 값은 귀속월만 읽는다 */
async function readYear(db, year) {
  if (!db?.select) return null;
  try {
    const r = await db.select('v_monthly_summary', {
      columns: 'period_month',
      filters: [{ col: 'period_month', op: 'gte', value: `${year}-01-01` }, { col: 'period_month', op: 'lte', value: `${year}-12-01` }],
    });
    return r?.error ? null : monthsWithData(r?.data);
  } catch {
    return null;
  }
}

/**
 * 달 제목(h1.title) — 누르면 달 고르기
 * @param {{ text: string, monthStart: string, hrefFor: (monthStart: string) => string, db?: object, today?: string }} o
 */
export function monthTitle({ text, monthStart, hrefFor, db = null, today = currentMonth() }, doc = globalThis.document) {
  const id = `mp-${++seq}`;
  const btn = h('button', {
    class: 'title-btn',
    attrs: { type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `${text} — 다른 달 고르기` },
  }, [h('span', { text }, [], doc), h('span', { class: 'title-caret', text: '▾', attrs: { 'aria-hidden': 'true' } }, [], doc)], doc);
  btn.addEventListener('click', () => openMonthPicker({ monthStart, hrefFor, db, today, focusBack: btn, id }, doc));
  return h('h1', { class: 'title' }, [btn], doc);
}

/** 대화상자를 연다. 반환: 닫기 함수(시험용) */
export function openMonthPicker({ monthStart, hrefFor, db = null, today = currentMonth(), focusBack = null, id = `mp-${++seq}` }, doc = globalThis.document) {
  const range = yearRange(today);
  let year = clampYear(yearOf(monthStart), today);
  const cache = new Map();

  const dialog = h('dialog', { class: 'cat-dialog month-dialog', attrs: { 'aria-labelledby': `${id}-t` } }, [], doc);
  const title = h('h2', { class: 'confirm-title', text: '달 고르기', attrs: { id: `${id}-t` } }, [], doc);
  const prev = h('button', { class: 'icon-btn', text: '‹', attrs: { type: 'button', 'aria-label': '이전 해' } }, [], doc);
  const next = h('button', { class: 'icon-btn', text: '›', attrs: { type: 'button', 'aria-label': '다음 해' } }, [], doc);
  const yearText = h('strong', { class: 'month-year', attrs: { 'aria-live': 'polite' } }, [], doc);
  const grid = h('ul', { class: 'month-grid', attrs: { 'aria-labelledby': `${id}-t` } }, [], doc);
  const legend = h('p', { class: 'muted month-legend' }, [h('span', { class: 'month-dot', attrs: { 'aria-hidden': 'true' } }, [], doc), ' 거래가 있는 달'], doc);
  const close = h('button', { class: 'btn secondary', text: '닫기', attrs: { type: 'button' } }, [], doc);
  dialog.append(
    title,
    h('div', { class: 'month-year-row' }, [prev, yearText, next], doc),
    grid, legend,
    h('div', { class: 'confirm-actions' }, [close], doc),
  );

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (dialog.open) dialog.close();
    dialog.remove();
    focusBack?.focus?.();
  };

  const draw = (focusSel = null) => {
    // 다시 그려도 초점이 칸 안에 있었으면 같은 달 칸으로 되돌린다(거래 표시를 늦게 읽어 다시 그릴 때)
    const active = doc.activeElement;
    const keepHref = active && grid.contains?.(active) ? active.getAttribute?.('href') : null;
    const has = cache.get(year) ?? null;
    yearText.textContent = `${year}년`;
    prev.disabled = year <= range.min;
    next.disabled = year >= range.max;
    grid.replaceChildren(...yearCells(year, monthStart, today, has).map((c) => {
      const cls = ['month-cell', c.selected && 'on', c.today && 'today', c.future && 'future', c.has === true && 'has'].filter(Boolean).join(' ');
      const a = h('a', {
        class: cls,
        attrs: { href: hrefFor(c.monthStart), 'aria-label': cellLabel(year, c), 'aria-current': c.selected ? 'page' : null },
        on: { click: () => finish() }, // 주소 이동은 링크 기본 동작
      }, [h('span', { text: c.label }, [], doc), h('span', { class: 'month-dot', attrs: { 'aria-hidden': 'true' } }, [], doc)], doc);
      return h('li', {}, [a], doc);
    }));
    if (focusSel) (focusSel.disabled ? grid.querySelector('a') : focusSel)?.focus();
    else if (keepHref) [...grid.querySelectorAll('a')].find((a) => a.getAttribute('href') === keepHref)?.focus();
  };

  const load = async (y) => {
    if (cache.has(y)) return;
    cache.set(y, null);
    const set = await readYear(db, y);
    cache.set(y, set);
    if (!done && year === y) draw();
  };

  const move = (n, btnEl) => {
    const y = clampYear(year + n, today);
    if (y === year) return;
    year = y;
    draw(btnEl);
    load(y);
  };
  prev.addEventListener('click', () => move(-1, prev));
  next.addEventListener('click', () => move(1, next));
  close.addEventListener('click', finish);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(); });
  dialog.addEventListener('close', finish);
  // 바깥(배경) 누르기: 대화상자 상자 밖 좌표면 닫는다(안쪽 여백 누르기는 무시)
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect?.();
    if (!r) return;
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) finish();
  });

  draw();
  doc.body.append(dialog);
  dialog.showModal?.();
  (grid.querySelector('a[aria-current]') ?? grid.querySelector('a'))?.focus();
  load(year);
  return finish;
}
