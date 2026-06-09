// ============================================================
// 서울 자운고등학교 급식 정보 서비스 - 메인 컨트롤러
// NEIS Open API 기반 | version 2.0
// ============================================================

// API 설정
const API_URL = 'https://open.neis.go.kr/hub/mealServiceDietInfo';
const OFFICE_CODE = 'B10';    // 서울특별시교육청
const SCHOOL_CODE = '7010703'; // 서울 자운고등학교

// 19가지 알레르기 유발물질 매핑 (교육부 기준)
const ALLERGENS = {
  1:  '난류',
  2:  '우유',
  3:  '메밀',
  4:  '땅콩',
  5:  '대두',
  6:  '밀',
  7:  '고등어',
  8:  '게',
  9:  '새우',
  10: '돼지고기',
  11: '복숭아',
  12: '토마토',
  13: '아황산류',
  14: '호두',
  15: '닭고기',
  16: '쇠고기',
  17: '오징어',
  18: '조개류',
  19: '잣'
};

// 급식종류 코드 → 한글 매핑
const MEAL_TYPE_NAMES = {
  '1': '조식',
  '2': '중식',
  '3': '석식'
};

// 영양성분 진행바 기준값 (1식 기준, 학교급식 표준 참고)
const NUTRITION_REFERENCES = {
  '탄수화물': 130,
  '단백질':   45,
  '지방':     40,
  '비타민A':  250,
  '티아민':   0.9,
  '리보플라빈': 1.0,
  '비타민C':  45,
  '칼슘':     300,
  '철분':     5
};

// 앱 상태
let currentDate = todayKST();
let isLoadingMonth = false;

// 오늘 급식 정보 사전 캐시 (오프라인 / file:// 직접 실행 대비)
const mealCache = {
  '202606': {
    '20260609': [
      {
        ATPT_OFCDC_SC_CODE: 'B10',
        ATPT_OFCDC_SC_NM: '서울특별시교육청',
        SD_SCHUL_CODE: '7010703',
        SCHUL_NM: '자운고등학교',
        MMEAL_SC_CODE: '2',
        MMEAL_SC_NM: '중식',
        MLSV_YMD: '20260609',
        MLSV_FGR: 814,
        DDISH_NM: '함박스테이크*오므라이스 (1.2.5.6.10.12.13.15.16)<br/>콩나물국 (5)<br/>슈스트링 (5.6)<br/>닭봉데리야끼구이 (5.6.13.15)<br/>배추김치 (9)<br/>황도야채샐러드 (1.2.5.6.11.12)',
        ORPLC_INFO: '쇠고기(종류) : 국내산(한우)<br/>쇠고기 식육가공품 : 국내산<br/>돼지고기 : 국내산<br/>돼지고기 식육가공품 : 국내산<br/>닭고기 : 국내산<br/>닭고기 식육가공품 : 국내산<br/>오리고기 : 국내산<br/>오리고기 가공품 : 국내산<br/>쌀 : 국내산<br/>배추 : 국내산<br/>고춧가루 : 국내산<br/>콩 : 국내산<br/>낙지 : 국내산<br/>고등어 : 국내산<br/>갈치 : 국내산<br/>오징어 : 국내산<br/>꽃게 : 국내산<br/>참조기 : 국내산<br/>비고 : ',
        CAL_INFO: '1695.6 Kcal',
        NTR_INFO: '탄수화물(g) : 140.6<br/>단백질(g) : 39.8<br/>지방(g) : 105.8<br/>비타민A(R.E) : 125.6<br/>티아민(mg) : 0.4<br/>리보플라빈(mg) : 0.4<br/>비타민C(mg) : 16.7<br/>칼슘(mg) : 184.7<br/>철분(mg) : 3.6',
        MLSV_FROM_YMD: '20260609',
        MLSV_TO_YMD: '20260609',
        LOAD_DTM: '20260609'
      }
    ]
  }
};

// 사용자가 선택한 알레르기 목록
const selectedAllergens = new Set();

// ─────────────────────────────────────────────
// 날짜 유틸리티
// ─────────────────────────────────────────────

/** 한국 시간(KST) 기준 오늘 날짜를 Date로 반환 */
function todayKST() {
  const now = new Date();
  // KST = UTC+9
  const kstOffset = 9 * 60;
  const localOffset = now.getTimezoneOffset(); // 분 단위, UTC 기준
  const kstNow = new Date(now.getTime() + (kstOffset + localOffset) * 60 * 1000);
  // 년/월/일만 사용 (시간 초기화)
  return new Date(kstNow.getFullYear(), kstNow.getMonth(), kstNow.getDate());
}

/** "YYYY-MM-DD" 문자열 → Date (타임존 버그 없이 로컬 날짜로 파싱) */
function parseLocalDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Date → "YYYYMMDD" */
function toApiDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/** Date → "YYYY-MM-DD" (input[type=date] 값) */
function toInputDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Date → "YYYY년 MM월 DD일 (요일)" */
function toDisplayDateStr(date) {
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}년 ${m}월 ${d}일 (${days[date.getDay()]})`;
}

/** Date → "YYYYMM" (월 캐시 키) */
function toMonthStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}${m}`;
}

/** 오늘인지 여부 */
function isToday(date) {
  const t = todayKST();
  return date.getFullYear() === t.getFullYear()
    && date.getMonth() === t.getMonth()
    && date.getDate() === t.getDate();
}

// ─────────────────────────────────────────────
// DOM 요소 참조
// ─────────────────────────────────────────────
const elDateText         = document.getElementById('date-text');
const elDatePicker       = document.getElementById('date-picker');
const elBtnPrev          = document.getElementById('btn-prev');
const elBtnNext          = document.getElementById('btn-next');
const elBtnToday         = document.getElementById('btn-today');
const elBtnTomorrow      = document.getElementById('btn-tomorrow');
const elBtnMonday        = document.getElementById('btn-monday');

const elAllergenToggle   = document.getElementById('allergen-toggle');
const elAllergenBody     = document.getElementById('allergen-list-container');
const elAllergenGrid     = document.getElementById('allergen-grid');
const elAllergenCount    = document.getElementById('allergen-count');
const elBtnClear         = document.getElementById('btn-clear-allergens');
const elBtnClosePanel    = document.getElementById('btn-close-allergens');

const elMealCard         = document.getElementById('meal-card-lunch');
const elMealBadge        = elMealCard.querySelector('.meal-badge');
const elMealCalories     = document.getElementById('meal-calories');
const elMenuTitle        = elMealCard.querySelector('.section-title');
const elDishList         = document.getElementById('dish-list');
const elNutritionGrid    = document.getElementById('nutrition-grid');
const elOriginList       = document.getElementById('origin-list');
const elPortionInfo      = document.getElementById('portion-info');

const elEmptyState       = document.getElementById('meal-empty-state');
const elLoadingState     = document.getElementById('meal-loading-state');
const elErrorState       = document.getElementById('meal-error-state');
const elErrorMessage     = document.getElementById('error-message');
const elBtnRetry         = document.getElementById('btn-retry');
const elBtnNextWeekday   = document.getElementById('btn-next-weekday');
const elThemeToggle      = document.getElementById('theme-toggle');

// ─────────────────────────────────────────────
// 초기화
// ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadAllergens();
  buildAllergenGrid();
  updateAllergenBadge();
  bindEvents();
  fetchAndRender();
});

// ─────────────────────────────────────────────
// 테마 (다크/라이트 모드)
// ─────────────────────────────────────────────
function initTheme() {
  const saved = localStorage.getItem('theme');
  if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.body.classList.add('dark-mode');
  }
}

elThemeToggle.addEventListener('click', () => {
  const dark = document.body.classList.toggle('dark-mode');
  localStorage.setItem('theme', dark ? 'dark' : 'light');
});

// ─────────────────────────────────────────────
// 알레르기 설정
// ─────────────────────────────────────────────
function loadAllergens() {
  try {
    const saved = JSON.parse(localStorage.getItem('selectedAllergens') || '[]');
    saved.forEach(id => selectedAllergens.add(Number(id)));
  } catch (e) { /* 무시 */ }
}

function saveAllergens() {
  localStorage.setItem('selectedAllergens', JSON.stringify([...selectedAllergens]));
  updateAllergenBadge();
  renderCurrentMeal(); // 경고 즉시 반영
}

function buildAllergenGrid() {
  elAllergenGrid.innerHTML = '';
  Object.entries(ALLERGENS).forEach(([id, name]) => {
    const num = Number(id);
    const wrap = document.createElement('div');
    wrap.className = 'allergen-item';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = `al-${num}`;
    cb.checked = selectedAllergens.has(num);
    cb.addEventListener('change', e => {
      e.target.checked ? selectedAllergens.add(num) : selectedAllergens.delete(num);
      saveAllergens();
    });

    const lbl = document.createElement('label');
    lbl.htmlFor = `al-${num}`;
    lbl.className = 'allergen-label';
    lbl.innerHTML = `<span class="al-num">${num}</span>${name}`;

    wrap.appendChild(cb);
    wrap.appendChild(lbl);
    elAllergenGrid.appendChild(wrap);
  });
}

function updateAllergenBadge() {
  const n = selectedAllergens.size;
  elAllergenCount.textContent = n > 0 ? `${n}개 선택됨` : '설정 안 됨';
  elAllergenCount.style.background = n > 0
    ? 'var(--accent-alert-light)'
    : 'var(--primary-light)';
  elAllergenCount.style.color = n > 0
    ? 'var(--accent-alert)'
    : 'var(--primary)';
}

function toggleAllergenPanel() {
  const open = elAllergenBody.classList.toggle('open');
  elAllergenToggle.setAttribute('aria-expanded', String(open));
  elAllergenToggle.querySelector('.toggle-text').textContent = open ? '접기' : '펼치기';
}

function closeAllergenPanel() {
  elAllergenBody.classList.remove('open');
  elAllergenToggle.setAttribute('aria-expanded', 'false');
  elAllergenToggle.querySelector('.toggle-text').textContent = '펼치기';
}

// ─────────────────────────────────────────────
// 이벤트 바인딩
// ─────────────────────────────────────────────
function bindEvents() {
  // 알레르기 패널 헤더 클릭 (버블링으로 내부 버튼도 트리거되는 것 방지)
  elAllergenToggle.addEventListener('click', e => {
    // btn-text-toggle 자체나 그 자식 요소를 클릭했을 때만 토글
    if (!e.target.closest('.btn-text-toggle') && e.target !== elAllergenToggle
        && !e.target.closest('.panel-title-wrapper')) return;
    toggleAllergenPanel();
  });
  elAllergenToggle.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleAllergenPanel(); }
  });
  elBtnClear.addEventListener('click', () => {
    selectedAllergens.clear();
    elAllergenGrid.querySelectorAll('input[type=checkbox]').forEach(cb => cb.checked = false);
    saveAllergens();
  });
  elBtnClosePanel.addEventListener('click', closeAllergenPanel);

  // 날짜 이동
  elBtnPrev.addEventListener('click', () => { currentDate.setDate(currentDate.getDate() - 1); fetchAndRender(); });
  elBtnNext.addEventListener('click', () => { currentDate.setDate(currentDate.getDate() + 1); fetchAndRender(); });

  elDatePicker.addEventListener('change', e => {
    if (e.target.value) { currentDate = parseLocalDate(e.target.value); fetchAndRender(); }
  });

  elBtnToday.addEventListener('click', () => { currentDate = todayKST(); fetchAndRender(); });

  elBtnTomorrow.addEventListener('click', () => {
    currentDate = todayKST();
    currentDate.setDate(currentDate.getDate() + 1);
    fetchAndRender();
  });

  elBtnMonday.addEventListener('click', () => {
    const d = todayKST();
    const dow = d.getDay(); // 0=일, 1=월 ...
    d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
    currentDate = d;
    fetchAndRender();
  });

  elBtnNextWeekday.addEventListener('click', () => {
    do { currentDate.setDate(currentDate.getDate() + 1); }
    while (currentDate.getDay() === 0 || currentDate.getDay() === 6);
    fetchAndRender();
  });

  elBtnRetry.addEventListener('click', () => {
    // 해당 월 캐시를 지우고 재시도
    const ms = toMonthStr(currentDate);
    if (Object.keys(mealCache[ms] || {}).length <= 1) delete mealCache[ms];
    fetchAndRender();
  });

  // 상세 탭 전환
  document.querySelectorAll('.detail-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.detail-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.detail-pane').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.target).classList.add('active');
    });
  });
}

// ─────────────────────────────────────────────
// 날짜 UI 업데이트
// ─────────────────────────────────────────────
function updateDateUI() {
  const displayStr = toDisplayDateStr(currentDate);
  elDateText.textContent = isToday(currentDate) ? `오늘 · ${displayStr}` : displayStr;
  elDatePicker.value = toInputDateStr(currentDate);

  // 오늘 버튼 active 표시
  document.getElementById('btn-today').classList.toggle('btn-today-active', isToday(currentDate));
}

// ─────────────────────────────────────────────
// 메인 페치 및 렌더 함수
// ─────────────────────────────────────────────
async function fetchAndRender() {
  updateDateUI();
  const dateStr  = toApiDateStr(currentDate);
  const monthStr = toMonthStr(currentDate);

  showState('loading');

  try {
    // 1단계: 월 단위 API 캐싱
    await ensureMonthCached(monthStr);

    // 2단계: 월 단위 캐시에 해당 날짜의 데이터가 존재하지 않으면,
    // 최신 업데이트 반영 및 NEIS API CDN 캐시 지연 대응을 위해 일 단위 추가 조회
    if (!mealCache[monthStr]?.[dateStr]) {
      await ensureDateCached(dateStr);
    }

    renderCurrentMeal();
  } catch (err) {
    console.warn('API 호출 실패, 로컬 캐시 확인:', err.message);
    // 로컬 캐시에 해당 날짜 데이터가 있으면 그것으로 렌더
    if (mealCache[monthStr]?.[dateStr]) {
      renderCurrentMeal();
    } else {
      elErrorMessage.textContent = err.message || '데이터를 불러오는 중 오류가 발생했습니다.';
      showState('error');
    }
  }
}

// ─────────────────────────────────────────────
// API 월 단위 캐싱
// ─────────────────────────────────────────────
async function ensureMonthCached(monthStr) {
  // 이미 충분한 데이터가 있으면 스킵
  const cached = mealCache[monthStr];
  if (cached && Object.keys(cached).length > 1) return;

  if (isLoadingMonth) return;
  isLoadingMonth = true;

  try {
    const year    = monthStr.slice(0, 4);
    const month   = monthStr.slice(4, 6);
    const lastDay = new Date(Number(year), Number(month), 0).getDate();
    const from    = `${monthStr}01`;
    const to      = `${monthStr}${String(lastDay).padStart(2, '0')}`;

    const params = new URLSearchParams({
      Type: 'json', pIndex: 1, pSize: 100,
      ATPT_OFCDC_SC_CODE: OFFICE_CODE,
      SD_SCHUL_CODE: SCHOOL_CODE,
      MLSV_FROM_YMD: from,
      MLSV_TO_YMD: to
    });

    const res = await fetch(`${API_URL}?${params}`);
    if (!res.ok) throw new Error(`서버 오류 (${res.status})`);

    const json = await res.json();

    if (json.mealServiceDietInfo) {
      const rows = json.mealServiceDietInfo[1].row;
      const fresh = {};
      rows.forEach(row => {
        if (!fresh[row.MLSV_YMD]) fresh[row.MLSV_YMD] = [];
        fresh[row.MLSV_YMD].push(row);
      });
      // 기존 데이터(오늘의 급식 하드코딩 등)가 유실되지 않도록 덮어쓰는 대신 병합
      mealCache[monthStr] = { ...mealCache[monthStr], ...fresh };
    } else {
      const code = json.RESULT?.CODE;
      if (code && code !== 'INFO-200') throw new Error(json.RESULT.MESSAGE);
      // INFO-200 = 데이터 없음 (방학 등) → 캐시에 빈 객체로 메타데이터 확보
      if (!mealCache[monthStr]) mealCache[monthStr] = {};
    }
  } finally {
    isLoadingMonth = false;
  }
}

// ─────────────────────────────────────────────
// API 일 단위 캐싱 (월 캐시의 캐시 지연 보완)
// ─────────────────────────────────────────────
async function ensureDateCached(dateStr) {
  const monthStr = dateStr.slice(0, 6);
  if (!mealCache[monthStr]) mealCache[monthStr] = {};

  // 이미 캐시 내에 해당 일자의 조회 기록이 있다면 건너뜀
  if (mealCache[monthStr][dateStr] !== undefined) return;

  try {
    const params = new URLSearchParams({
      Type: 'json',
      ATPT_OFCDC_SC_CODE: OFFICE_CODE,
      SD_SCHUL_CODE: SCHOOL_CODE,
      MLSV_FROM_YMD: dateStr,
      MLSV_TO_YMD: dateStr
    });

    const res = await fetch(`${API_URL}?${params}`);
    if (!res.ok) return; // 오류 시 조용히 넘어감 (캐시되지 않아 다음 기회에 재요청)

    const json = await res.json();
    if (json.mealServiceDietInfo) {
      const rows = json.mealServiceDietInfo[1].row;
      mealCache[monthStr][dateStr] = rows;
    } else {
      // 데이터 없음(주말 등)인 경우 빈 배열로 캐싱하여 중복 요청 차단
      mealCache[monthStr][dateStr] = [];
    }
  } catch (err) {
    console.warn('일별 API 호출 실패:', err.message);
  }
}

// ─────────────────────────────────────────────
// 현재 날짜 급식 렌더링
// ─────────────────────────────────────────────
function renderCurrentMeal() {
  const dateStr  = toApiDateStr(currentDate);
  const monthStr = toMonthStr(currentDate);
  const meals    = mealCache[monthStr]?.[dateStr];

  if (!meals || meals.length === 0) { showState('empty'); return; }

  // 중식(2) 우선, 없으면 첫 번째
  const meal = meals.find(m => m.MMEAL_SC_CODE === '2') || meals[0];

  // 카드 슬라이드 애니메이션
  elMealCard.classList.remove('slide-in-animation');
  void elMealCard.offsetWidth;
  elMealCard.classList.add('slide-in-animation');

  // 급식 종류 뱃지 & 메뉴 제목 업데이트
  const mealTypeName = MEAL_TYPE_NAMES[meal.MMEAL_SC_CODE] || meal.MMEAL_SC_NM || '급식';
  elMealBadge.textContent = mealTypeName;

  // 날짜에 맞는 메뉴 제목
  const menuTitleDate = isToday(currentDate) ? '오늘의 메뉴' : `${toDisplayDateStr(currentDate).slice(8)} 메뉴`;
  elMenuTitle.textContent = menuTitleDate;

  // 칼로리
  elMealCalories.textContent = meal.CAL_INFO || '-';

  // 급식인원
  if (elPortionInfo) {
    elPortionInfo.textContent = meal.MLSV_FGR ? `${Math.floor(meal.MLSV_FGR).toLocaleString()}명` : '';
  }

  renderDishes(meal.DDISH_NM);
  renderNutrition(meal.NTR_INFO);
  renderOrigins(meal.ORPLC_INFO);
  showState('card');
}

// ─────────────────────────────────────────────
// 메뉴 파싱 & 렌더링
// ─────────────────────────────────────────────
function parseDish(raw) {
  // 패턴: "메뉴명 (알레르기.번호)" 또는 "메뉴명"
  const match = raw.match(/^(.*?)\s*\(([\d.]+)\)\s*$/);
  if (match) {
    return {
      name: match[1].trim(),
      codes: match[2].split('.').map(Number).filter(Boolean)
    };
  }
  return { name: raw.trim(), codes: [] };
}

function renderDishes(html) {
  elDishList.innerHTML = '';
  if (!html) return;

  const items = html.split(/<br\s*\/?>/i).map(s => s.trim()).filter(Boolean);
  items.forEach((raw, i) => {
    const { name, codes } = parseDish(raw);
    if (!name) return;

    const myAllergens = codes.filter(c => selectedAllergens.has(c));
    const hasWarning  = myAllergens.length > 0;

    const li = document.createElement('li');
    li.className = 'dish-item' + (hasWarning ? ' allergen-warning' : '');
    li.style.animationDelay = `${i * 40}ms`;

    // 왼쪽: 이름 + 알레르기 태그
    const info = document.createElement('div');
    info.className = 'dish-info';

    const nameSp = document.createElement('span');
    nameSp.className = 'dish-name';
    nameSp.textContent = name;
    info.appendChild(nameSp);

    if (codes.length > 0) {
      const tags = document.createElement('div');
      tags.className = 'dish-allergens-tags';
      codes.forEach(c => {
        if (!ALLERGENS[c]) return;
        const tag = document.createElement('span');
        tag.className = 'allergen-tag' + (selectedAllergens.has(c) ? ' allergen-tag-active' : '');
        tag.textContent = ALLERGENS[c];
        tags.appendChild(tag);
      });
      info.appendChild(tags);
    }

    li.appendChild(info);

    // 오른쪽: 경고 뱃지
    if (hasWarning) {
      const badge = document.createElement('div');
      badge.className = 'dish-warning-badge';
      badge.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg><span>주의: ${myAllergens.map(c => ALLERGENS[c]).join(', ')}</span>`;
      li.appendChild(badge);
    }

    elDishList.appendChild(li);
  });
}

// ─────────────────────────────────────────────
// 영양성분 렌더링
// ─────────────────────────────────────────────
function renderNutrition(html) {
  elNutritionGrid.innerHTML = '';
  if (!html) return;

  html.split(/<br\s*\/?>/i).map(s => s.trim()).filter(Boolean).forEach(item => {
    const colonIdx = item.indexOf(':');
    if (colonIdx < 0) return;
    const rawLabel  = item.slice(0, colonIdx).trim();
    const valueText = item.slice(colonIdx + 1).trim();
    const valueNum  = parseFloat(valueText);
    const cleanLbl  = rawLabel.split('(')[0].trim();
    const ref       = NUTRITION_REFERENCES[cleanLbl] || 100;
    const pct       = Math.min(100, Math.round((valueNum / ref) * 100));

    const wrap = document.createElement('div');
    wrap.className = 'nutrition-item';
    wrap.innerHTML = `
      <div class="nut-label-row">
        <span class="nut-label">${rawLabel}</span>
        <span class="nut-val">${valueText}</span>
      </div>
      <div class="progress-bar-wrapper">
        <div class="progress-bar" style="width:0%" data-pct="${pct}"></div>
      </div>`;
    elNutritionGrid.appendChild(wrap);
  });

  // 애니메이션 (DOM paint 후)
  requestAnimationFrame(() => {
    elNutritionGrid.querySelectorAll('.progress-bar').forEach(bar => {
      bar.style.width = bar.dataset.pct + '%';
    });
  });
}

// ─────────────────────────────────────────────
// 원산지 렌더링
// ─────────────────────────────────────────────
function renderOrigins(html) {
  elOriginList.innerHTML = '';
  if (!html) return;

  html.split(/<br\s*\/?>/i).map(s => s.trim()).filter(Boolean).forEach(item => {
    const colonIdx = item.indexOf(':');
    if (colonIdx < 0) return;
    const name    = item.slice(0, colonIdx).trim();
    const country = item.slice(colonIdx + 1).trim();
    if (!name || name === '비고') return;

    const div = document.createElement('div');
    div.className = 'origin-item';
    div.innerHTML = `<span class="orig-name">${name}</span><span class="orig-country">${country || '-'}</span>`;
    elOriginList.appendChild(div);
  });
}

// ─────────────────────────────────────────────
// UI 상태 전환
// ─────────────────────────────────────────────
function showState(state) {
  elLoadingState.style.display = state === 'loading' ? 'flex' : 'none';
  elEmptyState.style.display   = state === 'empty'   ? 'flex' : 'none';
  elErrorState.style.display   = state === 'error'   ? 'flex' : 'none';
  elMealCard.style.display     = state === 'card'    ? 'flex' : 'none';
}
