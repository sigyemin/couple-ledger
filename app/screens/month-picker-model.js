// =====================================================================
// 달 바로 고르기 — 화면 없이 계산하는 부분 (CL-079, 사용자 요청 12-17)
// - 연도 하나의 12개월 칸: 지금 보는 달·이번 달·미래 달·데이터 있는 달 표시
// - 미래 달도 고를 수 있다(기존 '다음 달' 화살표에 제한이 없음). 연도 이동만 MIN_YEAR ~ 올해+1로 막는다
// 의존 없음
// =====================================================================

export const MIN_YEAR = 2000;

/** 'YYYY-MM-01' → 연도 숫자 */
export const yearOf = (monthStart) => Number(String(monthStart).slice(0, 4));

/** 고를 수 있는 연도 범위 */
export function yearRange(todayStart) {
  return { min: MIN_YEAR, max: yearOf(todayStart) + 1 };
}

/** 범위 안으로 */
export function clampYear(year, todayStart) {
  const { min, max } = yearRange(todayStart);
  return Math.min(max, Math.max(min, Math.trunc(Number(year)) || min));
}

/**
 * 연도 하나의 12칸
 * @param {number} year
 * @param {string} selectedStart 지금 보는 달 'YYYY-MM-01'
 * @param {string} todayStart 이번 달 'YYYY-MM-01'
 * @param {Set<string>|null} hasData 데이터가 있는 달 'YYYY-MM-01' 모음(모르면 null)
 * @returns {{ monthStart: string, label: string, selected: boolean, today: boolean, future: boolean, has: boolean|null }[]}
 */
export function yearCells(year, selectedStart, todayStart, hasData = null) {
  return Array.from({ length: 12 }, (_, i) => {
    const monthStart = `${year}-${String(i + 1).padStart(2, '0')}-01`;
    return {
      monthStart,
      label: `${i + 1}월`,
      selected: monthStart === selectedStart,
      today: monthStart === todayStart,
      future: monthStart > todayStart,
      has: hasData ? hasData.has(monthStart) : null,
    };
  });
}

/** 칸의 읽어 주는 이름: '2026년 9월, 지금 보는 달, 거래 있음' */
export function cellLabel(year, c) {
  const parts = [`${year}년 ${c.label}`];
  if (c.selected) parts.push('지금 보는 달');
  if (c.today) parts.push('이번 달');
  if (c.has === true) parts.push('거래 있음');
  return parts.join(', ');
}

/** v_monthly_summary 행(period_month) → 데이터 있는 달 모음 */
export function monthsWithData(rows) {
  return new Set((rows ?? []).map((r) => String(r.period_month ?? '').slice(0, 10)).filter((v) => /^[0-9]{4}-[0-9]{2}-01$/.test(v)));
}
