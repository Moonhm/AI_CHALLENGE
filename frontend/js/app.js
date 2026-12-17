// 선배 어디가 — 화면 동작
// 구성: 1 설정 · 2 공통 도구 · 3 데이터 불러오기 · 4 즐겨찾기 · 5 화면별 그리기 · 6 이동(라우팅) · 7 시작
// 숫자·목록은 data/*.json 에서 읽는다. 내용을 바꾸려면 저장소의 data/ 원본을 고치고 backend/build_data.py 를 실행한다.
'use strict';

/* ── 1. 설정 ─────────────────────────────────────────────── */
// 외부 연동: API 키를 이 파일에 넣지 말 것 (누구나 볼 수 있음). 서버 쪽 중계 주소만 적는다.
// work24: 고용24 중계 서버 함수 (저장소 맨 위 api/work24.py). 키는 Vercel 환경변수·.env 에 있다.
// career: 수원대 진로취업 포털 채용공고 목록 (api/career.py, 키 없음)
const API_ENDPOINTS = { work24: 'api/work24', career: 'api/career' };
const DATA_FILES = { stats: 'data/stats.json', groups: 'data/job_groups.json', graduates: 'data/graduates.json', work24: 'data/work24.json', work24Areas: 'data/work24_areas.json', career: 'data/career.json', campus: 'data/career_programs.json', deptIntro: 'data/dept_intro.json' };
// 학과 취업 형태 막대의 표시 순서와 색 (이름은 stats.json deptColumns 와 같아야 함)
const TYPES = [['4대보험 취업', '--s1'], ['프리랜서', '--s2'], ['1인 창업', '--s3'], ['개인 창작', '--s4'], ['해외 취업', '--s5']];
const FAV_KEY = 'sunbae-eodiga.saved-jobs.v1';
const DEPT_KEY = 'sunbae-eodiga.dept', GROUP_KEY = 'sunbae-eodiga.group';   // 고른 학과·직무 분야 (열쇠에 앱 이름: 같은 주소를 쓰는 다른 앱과 섞이지 않게)
const DEFAULT_DEPT = '컴퓨터SW';
const DEPT_ALIAS = { '데이터과학부(수학과+응용통계학과)': 'AI데이터과학부', '바이오싸이언스': '바이오사이언스', '행정학과(야간)': '행정학과' };   // 이름이 바뀐 학과 (backend/build_data.py DEPT_RENAME 과 같게). 예전 이름으로 저장한 선택도 새 이름으로
const DEFAULT_GROUP = 'it';

/* ── 2. 공통 도구 ────────────────────────────────────────── */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (x, d = 1) => x == null || !isFinite(x) ? '—' : (x * 100).toFixed(d) + '%';
const fmt = n => n.toLocaleString('ko-KR');
// 낱말이 글에 있는지. 띄어쓰기는 무시하고 (인공 지능 = 인공지능), 영어 낱말(AI, CAD …)은 다른 영어 낱말 속(예: mAIl)에 든 것은 세지 않는다
const squash = s => String(s).toLowerCase().replace(/\s+/g, '');
const hasWord = (hay, w) => /^[a-z0-9+#.\-]+$/i.test(w)
  ? new RegExp(`(^|[^a-z0-9])${w.replace(/[.+#\-]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(hay)
  : squash(hay).includes(squash(w));
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// 조사 고르기: josa('건설환경공학', '은', '는') → '은'. 끝 글자에 받침이 있으면 a, 없으면 b (끝의 괄호 글과 기호는 빼고 본다. 한글이 아니면 b)
const josa = (w, a, b) => { const m = String(w).replace(/\([^)]*\)$|[^가-힣A-Za-z0-9]/g, '').slice(-1), c = m.charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 ? ((c - 0xAC00) % 28 ? a : b) : b };
/* 아이콘: Lucide(lucide.dev, ISC 라이선스) 모양을 SVG 로 직접 넣는다 (라이브러리 없이). <span data-icon="이름"> 자리에 채운다 */
const ICONS = {
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  checklist: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  school: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  'arrow-down': '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="M10 16h4"/><path d="M12 14v4"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
};
const icon = (name, cls = '') => `<svg class="icon${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
const fillIcons = (root = document) => root.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); el.removeAttribute('data-icon') });
// 안내 문구 상자 (불러오는 중·결과 없음·오류). retry 를 주면 '다시 시도' 버튼 (bindEvents 의 data-retry)
const loadingBox = text => `<p class="loading" role="status">${text}</p>`;
const errorBox = (text, retry) => `<div class="status-box" role="alert">${icon('alert')} ${text}${retry ? `<br><button type="button" class="btn" data-retry="${retry}">${icon('reset')}다시 시도</button>` : ''}</div>`;
// 그래프 상세 수치: 막대·칸에 data-tip='{"t":이름,"v":값,"l":[설명…]}' 을 달면 마우스를 올리거나 키보드로 갔을 때 보인다
const tipAttr = (t, v, lines = []) => `data-tip="${esc(JSON.stringify({ t, v, l: lines }))}"`;
let tipEl;
function showTip(el, x, y) {
  let t; try { t = JSON.parse(el.dataset.tip) } catch (e) { return }
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tooltip'; tipEl.setAttribute('role', 'tooltip'); document.body.append(tipEl) }
  const line = (tag, text) => { const n = document.createElement(tag); n.textContent = text; return n };   // 자료 글자는 textContent 로만 넣는다
  tipEl.replaceChildren(line('strong', t.v), line('span', t.t), ...(t.l || []).map(l => line('span', l)));
  tipEl.hidden = false;
  const r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let left = x != null ? x + 14 : r.left + Math.min(r.width / 2, 120), top = y != null ? y + 16 : r.bottom + 6;
  if (left + w > innerWidth - 8) left = Math.max(8, (x ?? r.right) - w - 14);
  if (top + h > innerHeight - 8) top = Math.max(8, (y ?? r.top) - h - 10);
  tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px';
}
const hideTip = () => { if (tipEl) tipEl.hidden = true };
// 저장·해제 같은 짧은 알림. action: [버튼 글자, 화면, 이동할 칸]
let toastTimer;
function toast(text, action) {
  let el = $('#toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el) }
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button" class="text-button" data-go-view="${action[1]}" data-go-target="${action[2] || ''}">${esc(action[0])}</button>` : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, 4000);
}
const store = {
  get(k) { try { return localStorage.getItem(k) } catch (e) { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } },
};

/* ── 3. 데이터 (init 에서 채움) ──────────────────────────── */
let D, GROUPS, SIM, CASE_GROUP;           // 통계, 직무 분야, 가상 졸업생, 가상 졸업생 직무 → 분야 id (job_groups.json caseJobs)
let COL, EMP_COLS, schoolY, schoolRate, schoolPool, certMap, jobMap, jobTotal, PATH_TOTAL, TOEIC;
let state;

const emp = y => EMP_COLS.reduce((a, i) => a + y[i], 0);      // 취업자 = 취업 형태 칸 합
const rate = y => y[COL['취업대상자']] ? emp(y) / y[COL['취업대상자']] : null;
const pool = d => {
  let t = 0, e = 0, g = 0;
  d.y.forEach(y => { t += y[COL['취업대상자']]; e += emp(y); g += y[COL['졸업자']] });
  return { t, e, g, r: t ? e / t : null };
};
const deptOf = n => D.depts.find(d => d.dept === n);

// 자료 파일 받기: 20초 안에 본문까지 다 오지 않으면 그만둔다 (응답이 멈춰도 '불러오는 중'에 머물지 않고 오류 안내·다시 시도로 가게)
async function getJSON(url) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`${url} (HTTP ${r.status})`);
    return await r.json();
  } finally { clearTimeout(timer) }
}
async function loadData() {
  const [stats, groups, grads] = await Promise.all([getJSON(DATA_FILES.stats), getJSON(DATA_FILES.groups), getJSON(DATA_FILES.graduates)]);
  D = stats;
  GROUPS = groups.groups;
  SIM = grads.rows.map(r => Object.fromEntries(grads.columns.map((c, i) => [c, r[i]])));
  CASE_GROUP = Object.fromEntries(GROUPS.flatMap(g => (g.caseJobs || []).map(j => [j, g.id])));

  COL = Object.fromEntries(D.deptColumns.map((n, i) => [n, i]));
  EMP_COLS = D.deptColumns.filter(n => n !== '졸업자' && n !== '취업대상자').map(n => COL[n]);
  // 학교 전체: build_data.py 가 합치기 전 원본으로 계산한 schoolY (행정학과처럼 합친 학과는 학과 화면만 평균). 없으면 학과 합
  schoolY = D.schoolY || D.deptYears.map((_, k) => {
    const s = D.deptColumns.map(() => 0);
    D.depts.forEach(d => d.y[k].forEach((v, i) => s[i] += v));
    return s;
  });
  schoolRate = schoolY.map(rate);
  schoolPool = (() => { let t = 0, e = 0; schoolY.forEach(y => { t += y[COL['취업대상자']]; e += emp(y) }); return e / t })();
  certMap = Object.fromEntries(D.certs);
  jobMap = Object.fromEntries(D.jobS);
  jobTotal = D.jobS.reduce((a, b) => a + b[1], 0);
  PATH_TOTAL = D.industry.reduce((a, b) => a + b[1], 0);
  TOEIC = Object.fromEntries(D.toeic.map(r => [r[0], r]));
}

/* ── 4. 즐겨찾기 (이 브라우저 localStorage 에 저장) ─────────── */
// 같은 직무 이름(띄어쓰기 무시)이면 진출 지도·직무 가이드·사례 카드 어디서 저장해도 같은 즐겨찾기 하나로 본다
const favKey = n => String(n).replace(/\s+/g, '');
let canPersist = true;
let saved = [];
const isStr = v => typeof v === 'string';
// 저장값 읽기: 시작할 때와, 다른 탭이 저장값을 바꿨을 때 (init 의 storage 이벤트). 모양이 틀린 항목(손으로 고친 값 등)은 버린다
function readSaved() {
  saved = [];
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    const seen = new Set();
    if (Array.isArray(raw)) saved = raw.filter(x => x && isStr(x.id) && isStr(x.name) && (x.kind === 'job' || (x.kind === 'recommend' && isStr(x.group)) || (x.kind === 'case' && isStr(x.dept))))
      .map(x => x.kind === 'case' && own(DEPT_ALIAS, x.dept) ? { ...x, dept: DEPT_ALIAS[x.dept], id: 'case:' + DEPT_ALIAS[x.dept] + ':' + x.name } : x)
      .filter(x => !seen.has(favKey(x.name)) && seen.add(favKey(x.name)));   // 같은 직무가 두 번 저장돼 있던 것(예전 버전)은 하나만
  } catch (e) { canPersist = false; }
}
readSaved();
const actualFav = (name, level = 'jobS') => ({ id: level + ':' + name, name, kind: 'job', level });
const recFav = (name, group) => ({ id: 'rec:' + group + ':' + name, name, kind: 'recommend', group });
const caseFav = r => ({ id: 'case:' + r.dept + ':' + r.job, name: r.job, kind: 'case', dept: r.dept });
const isSaved = item => saved.some(x => x.id === item.id || favKey(x.name) === favKey(item.name));

function star(item) {
  const active = isSaved(item);
  return `<button type="button" class="fav-star" data-favorite="${esc(JSON.stringify(item))}" aria-pressed="${active}" aria-label="${esc(item.name)} ${active ? '즐겨찾기 해제' : '관심 직무로 저장'}" title="${active ? '즐겨찾기 해제' : '관심 직무로 저장'}">${icon('star')}</button>`;
}
function savedLabel(item) {
  if (item.kind === 'case') return item.dept + ' · 가상 취업 사례';
  if (item.kind === 'recommend') return '추천 직무 · ' + (GROUPS.find(g => g.id === item.group)?.name || '직무 가이드');
  return '진출 지도 · ' + (own(JOB_LEVEL, item.level) ? JOB_LEVEL[item.level] : '직무');
}
// 관심 직무 저장 버튼(글자 있는 것): 직무 가이드의 '이 분야 대표 직무'
function saveBtn(item) {
  const on = isSaved(item);
  return `<button type="button" class="save-btn" data-favorite="${esc(JSON.stringify(item))}" aria-pressed="${on}" aria-label="${esc(item.name)} ${on ? '즐겨찾기 해제' : '관심 직무로 저장'}">${icon('star')}<span class="save-name">${esc(item.name)}</span><span class="save-state">${on ? '저장됨' : '관심 직무로 저장'}</span></button>`;
}
const updateHeaderCount = () => {
  const n = saved.length + savedPosts.length;
  $('#savedCount').textContent = n;
  $('#savedNav').setAttribute('aria-label', `나의 취업 준비 (저장한 관심 직무·공고 ${n}개)`);
};
function renderSaved() {
  const list = items => items.length
    ? items.map(x => `<div class="saved-row"><div class="saved-title"><strong>${esc(x.name)}</strong><small>${esc(savedLabel(x))}</small></div><button type="button" class="text-button" data-open-favorite="${esc(x.id)}">상세 보기</button>${star(x)}</div>`).join('')
    : '<div class="saved-empty">아직 저장한 관심 직무가 없습니다. 진출 지도·직무 가이드에서 직무 옆 별 버튼을 눌러 보세요.</div>';
  updateHeaderCount();
  $('#savedGuideCount').textContent = saved.length ? `${saved.length}개 저장 · 채용·취업지원의 맞춤 추천에 쓰입니다.` : '';
  const recLink = saved.length ? `<button type="button" class="text-button rec-go" data-go-recs>관심 직무 맞춤 추천 보기${icon('arrow')}</button>` : '';
  $('#savedList').innerHTML = list(saved) + recLink;
  $('#myJobs').innerHTML = list(saved) + (saved.length ? recLink : `<button type="button" class="btn solid" data-go-view="guide" data-go-target="#groupPanel">관심 직무 찾기${icon('arrow')}</button>`);
  $('#myJobsCount').textContent = saved.length ? saved.length + '개' : '';
  $('#savedStorageNote').textContent = canPersist ? '이 브라우저에 저장되며 로그인은 필요하지 않습니다. 다른 기기와는 동기화되지 않습니다.' : '브라우저 저장소를 사용할 수 없어 현재 페이지에서만 유지됩니다.';
  const myNote = $('#myStorageNote');   // 나의 취업 준비 화면 맨 위 안내 (index.html)
  if (myNote) myNote.textContent = canPersist ? '로그인 없이 이 브라우저에만 저장됩니다. 새로고침해도 남지만, 다른 기기나 다른 브라우저와는 자동으로 동기화되지 않습니다.' : '브라우저 저장소를 사용할 수 없어 이 페이지를 닫거나 새로고침하면 사라집니다.';
  document.querySelectorAll('[data-favorite]').forEach(b => {
    let x; try { x = JSON.parse(b.dataset.favorite) } catch { return }
    const active = isSaved(x);
    b.setAttribute('aria-pressed', active);
    b.setAttribute('aria-label', x.name + (active ? ' 즐겨찾기 해제' : ' 관심 직무로 저장'));
    if (b.classList.contains('save-btn')) b.querySelector('.save-state').textContent = active ? '저장됨' : '관심 직무로 저장';
    else b.title = active ? '즐겨찾기 해제' : '관심 직무로 저장';
  });
  renderHomeMy();
}
function toggleSaved(item) {
  const active = isSaved(item);
  saved = active ? saved.filter(x => x.id !== item.id && favKey(x.name) !== favKey(item.name)) : [item, ...saved];
  try { localStorage.setItem(FAV_KEY, JSON.stringify(saved)); canPersist = true } catch (e) { canPersist = false; }
  renderSaved();
  if (recState.seq) renderRecs();   // 맞춤 추천을 한 번이라도 계산했으면 (채용·취업지원·나의 취업 준비) 다시 계산
  if (jobBoard.items) drawJobs();      // 수원대 채용정보의 '내 관심 직무'도
  $('#savedStatus').textContent = item.name + (active ? ' 즐겨찾기 해제' : ' 즐겨찾기 추가');
  toast(active ? `'${item.name}' 즐겨찾기를 해제했습니다` : `'${item.name}'을(를) 관심 직무에 저장했습니다`, active ? null : ['나의 취업 준비 보기', 'my', '#myJobsPanel']);
}
function openSaved(item) {
  if (!item) return;
  if (item.kind === 'job') {
    state.jobKey = ['jobL', 'jobM', 'jobS'].includes(item.level) ? item.level : 'jobS';
    state.jobAll = false; $('#jobSearch').value = item.name; renderJobs(); navigateTo('paths', '#jobBars');
  } else if (item.kind === 'recommend') {
    const g = GROUPS.find(g => g.id === item.group);
    if (g) {   // 저장한 직무가 '더 보기' 안쪽에 있으면 펼쳐서 보이게
      state.group = g.id; store.set(GROUP_KEY, g.id);
      state.hintsAll = groupJobs(g).indexOf(item.name) >= GUIDE_JOBS ? g.id : ''; renderGuide();
    }
    navigateTo('guide', '#groupPanel');
  } else if (item.kind === 'case') {
    if (!deptOf(item.dept)) { toast('이 예시의 학과를 지금 자료에서 찾을 수 없습니다.'); return }
    setDept(item.dept); $('#caseCompany').value = ''; $('#caseYear').value = '';
    $('#caseQuery').value = SIM.some(r => r.dept === item.dept && r.job === item.name) ? item.name : '';   // 자료가 바뀌어 그 직무 예시가 없으면 학과 예시 전체
    renderCases(); navigateTo('dept', '#caseCards');
  }
}

/* ── 5. 화면별 그리기 ────────────────────────────────────── */
// 가로 막대그래프. rows = [[이름, 값, 표시문구?], ...]
// tip(row) → [값, [설명…]] 을 주면 막대에 마우스를 올리거나 키보드로 갔을 때 상세 수치를 보여준다
function bars(el, rows, { max, fmtV, me, avg, click, favorite, tip, empty } = {}) {
  const m = max || Math.max(...rows.map(r => r[1]), 1);
  el.classList.toggle('has-fav', !!favorite);   // 줄마다 칸 너비가 같도록 .bars 가 칸을 정한다 (style.css subgrid)
  el.innerHTML = rows.map((row, i) => {
    const [n, v, lab] = row, w = v == null ? 0 : Math.max(0, v / m * 100), label = lab ?? (fmtV ? fmtV(v) : fmt(v));
    const name = click ? `<button type="button" class="n" data-n="${esc(n)}">${esc(n)}</button>` : `<span class="n">${esc(n)}</span>`;
    const t = tip ? tip(row, i) : [label, []];
    const focusable = !click && !favorite ? ` tabindex="0" role="img" aria-label="${esc(n)} ${esc(t[0])}${t[1].length ? ', ' + esc(t[1].join(', ')) : ''}"` : '';
    return `<div class="bar${me === n ? ' me' : ''}${favorite ? ' fav-bar' : ''}" ${tipAttr(n, t[0], t[1])}${focusable}>${name}<div class="t"><div class="f" style="width:${w}%"></div>${avg != null ? `<div class="avg" style="left:${avg / m * 100}%"></div>` : ''}</div><span class="v">${label}</span>${favorite ? star(favorite(n)) : ''}</div>`
  }).join('') || `<p class="status-box">${empty || '검색 결과가 없습니다. 검색어를 바꾸거나 초기화해 보세요.'}</p>`;
  if (click) el.querySelectorAll('button.n').forEach(b => b.onclick = () => click(b.dataset.n));
}
// 카드 큰 값이 숫자로 시작하면 단위까지 통째로 강조색(.hl)으로 칠한다. 예: 56개 → <span class="hl">56개</span>
const hlNum = v => /^\d/.test(v) ? `<span class="hl">${v}</span>` : v;
function kpis(el, items) { el.innerHTML = items.map(([k, v, d]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${hlNum(v)}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`).join('') }
const SAME = 0.05;   // %p 차이가 이보다 작으면 화면에는 0.0 으로 보이므로 '같다'고 적는다
function diff(a, b) { if (a == null) return ''; const p = (a - b) * 100; if (Math.abs(p) < SAME) return `학교 평균 ${pct(b)}와 같은 수준`; const c = p >= 0 ? 'up' : 'down'; return `학교 평균 ${pct(b)} 대비 <span class="${c}">${p >= 0 ? '+' : ''}${p.toFixed(1)}%p</span>` }
// 3년 취업대상자가 FEW 명 미만인 학과(예: 1명 중 1명 = 100%)는 취업률을 학교 평균과 견주지 않고 인원을 적는다
const FEW = 10, isFew = p => p.t > 0 && p.t < FEW;
const poolDiff = p => isFew(p) ? `취업대상 ${fmt(p.t)}명 중 ${fmt(p.e)}명 취업` : diff(p.r, schoolPool);

function fillDeptSelect(sel) {
  const cols = [...new Set(D.depts.map(d => d.college))];
  sel.innerHTML = cols.map(c => `<optgroup label="${esc(c)}">${D.depts.filter(d => d.college === c).map(d => `<option${d.dept === state.dept ? ' selected' : ''}>${esc(d.dept)}</option>`).join('')}</optgroup>`).join('');
}
function setDept(n) { state.dept = n; store.set(DEPT_KEY, n); ['#deptSel', '#guideDept', '#homeDept', '#aboutDept'].forEach(s => $(s).value = n); renderDept(); renderGuide(); if (!$('#v-about').hidden) renderAbout() }

/* 학과 소개 (#about, 메뉴에서는 '학과 현황' 탭 안): 수원대학교 홈페이지의 학과 소개를 보여주고 이 학과 취업 현황으로 잇는다.
   자료는 data/dept_intro.json (backend/build_dept_intro.py 가 data/dept_pages.json 의 페이지에서 받음). 화면을 처음 열 때 불러온다.
   학교 페이지 글은 그대로 옮기되 모두 esc() 로 넣는다 */
let deptIntro = null, deptIntroP = null;
// 학과 소개 자료는 처음 필요할 때 한 번만 받는다 (학과 소개·취업 현황 두 화면이 같이 쓴다). 실패하면 다음에 다시 시도
const loadDeptIntro = () => deptIntroP ||= getJSON(DATA_FILES.deptIntro).then(j => deptIntro = j).catch(e => { deptIntroP = null; throw e });
// 졸업 후 진로: 학교 홈페이지 글의 '분야: 직업들' 줄을 칸으로 나눠 보여준다 (분야 이름이 없는 줄은 글만)
function careersHTML(s) {
  const cell = t => { const m = /^([^:：]{2,20}?)\s*[:：]\s*(.+)$/.exec(t); return `<li class="career-item">${m ? `<b>${esc(m[1])}</b><span>${esc(m[2])}</span>` : `<span>${esc(t)}</span>`}</li>` };
  return s.paras.map(t => `<p class="career-para">${esc(t)}</p>`).join('') + (s.items.length ? `<ul class="career-grid">${s.items.map(cell).join('')}</ul>` : '');
}
const SCHOOL_PAGE = n => 'https://www.suwon.ac.kr/index.html?menuno=' + encodeURIComponent(n);
const ABOUT_CARDS = ['관련 자격·시험', '특별 프로그램', '동아리'];   // 카드로 보여줄 칸. '졸업 후 진로'는 맨 위에 따로, 나머지는 '더 알아보기'에 접어 둔다
const ABOUT_MORE = ['전공의 미래', '자랑거리', '해외 교류'];
async function renderAbout() {
  const el = $('#aboutBody');
  if (!deptIntro) {
    el.innerHTML = loadingBox('학과 소개를 불러오는 중…');
    try { await loadDeptIntro() }
    catch (e) { el.innerHTML = errorBox('학과 소개를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'about'); return }
  }
  const dept = state.dept, d = deptOf(dept), x = deptIntro.items[dept], p = d && pool(d);
  const ext = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}${icon('external')}</a>`;
  const body = s => s.paras.map(t => `<p>${esc(t)}</p>`).join('') + (s.items.length ? `<ul>${s.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
  const stat = p && p.r != null
    ? `<div class="about-stat">${icon('chart')}<span>${esc(dept)} 3년 합산 취업률 <b>${pct(p.r)}</b>${isFew(p) ? ` (취업대상 ${fmt(p.t)}명)` : ''} · 학교 평균 ${pct(schoolPool)} · 최근 3년 졸업생 ${fmt(p.g)}명</span><a class="text-button" href="#dept">취업 현황 자세히${icon('arrow')}</a></div>` : '';
  const when = deptIntro.updated ? `${+deptIntro.updated.slice(5, 7)}월 ${+deptIntro.updated.slice(8, 10)}일` : '';
  const head = name => `<div class="about-head"><div><p class="about-college">${esc(d ? d.college : '')}</p><h2>${esc(dept)}</h2>${name && name !== dept ? `<p class="about-sub">학교 홈페이지 이름: ${esc(name)}</p>` : ''}</div>`
    + (x && (x.location || x.tel) ? `<p class="about-contact">학과 사무실 ${esc([x.location, x.tel].filter(Boolean).join(' · '))}</p>` : '') + '</div>';
  if (!x) {
    el.innerHTML = `<div class="panel about">${head('')}<p class="status-box">${icon('info')} 수원대학교 홈페이지에서 이 학과의 소개 페이지를 찾지 못했습니다 (학과 개편 등). ${ext(deptIntro.source, '홈페이지 대학·학과 안내')}에서 확인해 보세요.</p>${stat}</div>`;
    return;
  }
  const sec = t => x.sections.find(s => s.title === t);
  const intro = sec('소개') || { paras: [], items: [] };
  const okVideo = v => /^[A-Za-z0-9_-]{11}$/.test(v) && v !== 'videoseries', video = x.videos.find(okVideo);   // 유튜브 영상 번호는 11글자
  const first = intro.paras.slice(0, 2), rest = { paras: intro.paras.slice(2), items: intro.items };
  const cards = ABOUT_CARDS.map(sec).filter(Boolean), more = ABOUT_MORE.map(sec).filter(Boolean), careers = sec('졸업 후 진로');
  // 순서: 학과 이름 → 졸업 후 진로(어디로 취업하나) → 소개·홍보영상 → 자격·프로그램 카드 → 취업률 숫자 → 출처
  el.innerHTML = `<div class="panel about">${head(x.name)}`
    + (careers ? `<section class="careers"><h3>${icon('briefcase')}졸업 후 이런 곳으로 진출해요</h3>${careersHTML(careers)}</section>` : '')
    + `<div class="about-top${video ? '' : ' no-video'}"><div class="about-intro">${first.map(t => `<p>${esc(t)}</p>`).join('')}`
    + (rest.paras.length || rest.items.length ? `<details class="about-more"><summary>소개 더 보기</summary>${body(rest)}</details>` : '') + '</div>'
    + (video ? `<div class="about-video"><iframe src="https://www.youtube-nocookie.com/embed/${video}" title="${esc(x.name)} 홍보영상" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>` : '')
    + '</div>'
    + (cards.length ? `<div class="about-cards">${cards.map(s => `<section class="about-card"><h3>${esc(s.title)}</h3>${body(s)}</section>`).join('')}</div>` : '')
    + (more.length ? `<details class="about-more"><summary>더 알아보기: ${more.map(s => esc(s.title)).join(' · ')}</summary>${more.map(s => `<h3>${esc(s.title)}</h3>${body(s)}`).join('')}</details>` : '')
    + stat
    + `<p class="about-src">출처: 수원대학교 홈페이지 학과 소개${when ? ` · ${when} 기준` : ''} · ${ext(SCHOOL_PAGE(x.menuno), '학교 홈페이지에서 보기')}`
    + (x.more.length ? ` · 함께 보기: ${x.more.map(m => ext(SCHOOL_PAGE(m.menuno), m.name)).join(', ')}` : '')
    + (x.videos.length > 1 ? ` · 다른 홍보영상: ${x.videos.slice(1).filter(okVideo).map((v, i) => ext('https://www.youtube.com/watch?v=' + v, `영상 ${i + 2}`)).join(', ')}` : '')
    + '</p></div>';
}

// 화면 문구 속 숫자 (<span data-stat="...">) 를 데이터로 채운다
function fillStats() {
  const perDept = Object.values(SIM.reduce((a, r) => (a[r.dept] = (a[r.dept] || 0) + 1, a), {}));
  const lo = Math.min(...perDept), hi = Math.max(...perDept);
  const text = {
    pathTotal: fmt(PATH_TOTAL),
    jobTotal: fmt(jobTotal),
    deptEmpTotal: fmt(schoolY.reduce((a, y) => a + emp(y), 0)),
    casesTotal: fmt(SIM.length),
    casesPerDept: lo === hi ? String(lo) : `${lo}~${hi}`,
    pathChip: '수원대 전체 · ' + D.meta.pathPeriod,
    deptPeriod: D.meta.deptPeriod,
    pathPeriod: D.meta.pathPeriod,
  };
  document.querySelectorAll('[data-stat]').forEach(el => { if (el.dataset.stat in text) el.textContent = text[el.dataset.stat] });
}

// 홈 '이 서비스가 쓰는 데이터': 실제 자료(stats.json)에서 계산한 숫자만. 가상 사례는 화면에서 따로 표시한다
function renderHome() {
  const t = COL['취업대상자'], target = schoolY.reduce((a, y) => a + y[t], 0), employed = schoolY.reduce((a, y) => a + emp(y), 0);
  const notes = D.deptYears.map(y => y.note.replace(/\s*졸업$/, ''));   // 예: '21.8·22.2'
  const span = `${notes[0].split('·')[0]}~${notes[notes.length - 1].split('·').pop()} 졸업생`;
  $('#trustStats').innerHTML = [
    ['수원대 취업 통계 (대학 공시)', `${D.depts.length}개 학과·전공`, `3개년 합산 취업률 <b>${pct(schoolPool)}</b>`, `출처: 대학 공시 취업현황 · ${D.meta.deptPeriod}`],
    ['3개년 취업 데이터', `취업자 ${fmt(employed)}명`, `취업대상자 ${fmt(target)}명 · ${span}`, '건강보험·국세 DB 연계, 각 공시연도 전년 12월 31일 기준'],
    ['학교 전체 분석 대상자', `${fmt(PATH_TOTAL)}명`, '기업 유형·산업·직무·근무 지역·급여', `출처: 취업현황자료 · ${D.meta.pathPeriod} · <a href="#paths">진출 지도 보기</a>`],
    ['외부 데이터 연계', '고용24 Open API', '고용센터 프로그램·국민내일배움카드 훈련과정 + 수원대 진로취업 포털 채용공고·교내 프로그램', '실시간 연결, 연결이 안 되면 미리 받아 둔 자료 (받은 날 표시)'],
  ].map(([k, v, d, src]) => `<div class="trust-item"><span class="k">${k}</span><span class="v">${v}</span><span class="d">${d}</span><span class="src">${src}</span></div>`).join('');
}

// 취업 현황 맨 위 '졸업 후 진로' (학교 홈페이지 학과 소개). 숫자보다 먼저 어디로 취업하는지 보여준다. 자료가 없는 학과는 칸을 숨긴다
async function renderDeptCareers() {
  const el = $('#deptCareers'), dept = state.dept;
  if ($('#v-dept').hidden) return;   // 취업 현황 화면을 열 때 그린다 (자료는 init 이 한가할 때 미리 받아 둔다)
  try { await loadDeptIntro() } catch (e) { el.hidden = true; return }
  if (dept !== state.dept) return;   // 불러오는 사이 학과가 바뀌었으면 새 학과의 호출이 그린다
  const x = deptIntro.items[dept], s = x && x.sections.find(t => t.title === '졸업 후 진로');
  el.hidden = !s;
  if (!s) return;
  el.innerHTML = `<div class="headrow"><h2>${icon('briefcase')}${esc(dept)} 졸업 후 이런 곳으로 진출해요</h2><a class="text-button" href="#about">학과 소개 자세히${icon('arrow')}</a></div>`
    + careersHTML(s) + `<p class="chart-source">출처: 수원대학교 홈페이지 학과 소개 '졸업 후 진로'</p>`;
}
function renderDept() {
  renderCases();
  renderDeptCareers();
  const d = deptOf(state.dept), p = pool(d), last = d.y[d.y.length - 1], lastYear = D.deptYears[D.deptYears.length - 1];
  const target = COL['취업대상자'];
  kpis($('#deptKpis'), [
    ['3년 합산 취업률', pct(p.r), poolDiff(p)],
    [`최근 취업률 (${lastYear.label})`, pct(rate(last)), `취업대상 ${fmt(last[target])}명 중 ${fmt(emp(last))}명`],
    ['최근 졸업생', fmt(p.g) + '명', `3개년 합산 · 취업대상 ${fmt(p.t)}명`],
    ['최근 취업자', fmt(p.e) + '명', `3개년 합산 · 4대보험 취업 ${fmt(d.y.reduce((a, y) => a + y[COL['4대보험 취업']], 0))}명`]]);
  const small = d.y.some(y => y[target] < 10) || p.t < 30;
  $('#sampleChip').innerHTML = (small ? '<span class="chip warn">인원이 적어 연도별 취업률 변동이 큽니다</span>' : '')
    + (d.merged ? `<span class="chip info">${d.merged.map(esc).join('·')} 두 학과의 평균 (반올림)</span>` : '');
  document.querySelectorAll('[data-dept-name]').forEach(el => el.textContent = d.dept);
  // 핵심 인사이트: 학교 평균과의 차이, 최근 공시의 취업자/대상자와 전년 대비 변화 (모두 stats.json 에서 계산)
  const lastR = rate(last), prev = d.y[d.y.length - 2], prevR = prev ? rate(prev) : null;
  const gap = p.r == null ? null : (p.r - schoolPool) * 100;
  const eunNeun = josa(d.dept, '은', '는'), yoy = prevR == null ? null : (lastR - prevR) * 100;
  $('#deptInsight').innerHTML = p.r == null
    ? `${icon('info')}<span>${esc(d.dept)}${eunNeun} 3년 동안 취업대상자가 없어 취업률을 계산할 수 없습니다.</span>`
    : `${icon('info')}<span>` + (isFew(p)
        ? `<b>${esc(d.dept)}</b>${eunNeun} 3년 동안 취업대상자가 ${fmt(p.t)}명(취업 ${fmt(p.e)}명)뿐이라 취업률을 학교 평균과 비교하지 않습니다. `
        : `<b>${esc(d.dept)}</b>의 3년 합산 취업률은 <b>${pct(p.r)}</b>로, 학교 전체(${pct(schoolPool)})${Math.abs(gap) < SAME ? '와 거의 같습니다' : `보다 ${Math.abs(gap).toFixed(1)}%p ${gap > 0 ? '높습니다' : '낮습니다'}`}. `)
      + (lastR == null ? '' : `최근 ${lastYear.label}에서는 취업대상자 ${fmt(last[target])}명 중 ${fmt(emp(last))}명이 취업해 ${pct(lastR)}${yoy == null ? '입니다' : Math.abs(yoy) < SAME ? '로 전년과 같습니다' : `로 전년보다 ${Math.abs(yoy).toFixed(1)}%p ${yoy > 0 ? '올랐습니다' : '내렸습니다'}`}.`) + '</span>';
  // 막대는 높이의 82%를 100%로 쓰고, 학교 평균선도 같은 비율로 그린다. 막대마다 상세 수치(tip)
  $('#yearCols').innerHTML = d.y.map((y, k) => {
    const r = rate(y), yl = D.deptYears[k];
    const lines = [`취업대상자 ${fmt(y[target])}명 중 취업자 ${fmt(emp(y))}명`, `학교 전체 ${pct(schoolRate[k])}`, `${yl.note}생`];
    return `<div class="ycol" tabindex="0" ${tipAttr(`${d.dept} ${yl.label}`, `취업률 ${pct(r)}`, lines)} aria-label="${esc(yl.label)} 취업률 ${pct(r)}, ${esc(lines.join(', '))}"><div class="avg" style="bottom:${schoolRate[k] * 82}%"></div><span class="val">${pct(r)}</span><div class="col" style="height:${r == null ? 0 : r * 82}%"></div></div>`
  }).join('');
  $('#yearLabs').innerHTML = d.y.map((y, k) => `<div>${D.deptYears[k].label}<small>${D.deptYears[k].note}</small><small>대상 ${fmt(y[target])}명 · 취업 ${fmt(emp(y))}명</small><small>학교 ${pct(schoolRate[k])}</small></div>`).join('');
  const tot = TYPES.map(([n]) => d.y.reduce((a, y) => a + y[COL[n]], 0)); const all = tot.reduce((a, b) => a + b, 0);
  const topN = Math.max(...tot), topTypes = TYPES.filter((_, j) => tot[j] === topN).map(([n]) => n);   // 같은 수면 함께 적는다
  $('#typeDesc').textContent = all ? `3년 동안 취업한 ${fmt(all)}명의 취업 형태입니다. 가장 많은 형태는 ${topTypes.join('·')}(${topTypes.length > 1 ? '각 ' : ''}${fmt(topN)}명, ${pct(topN / all)})입니다.` : '3년 동안 취업자가 없습니다.';
  $('#typeStack').innerHTML = all ? TYPES.map(([n, c], j) => tot[j] ? `<div tabindex="0" ${tipAttr(n, `${fmt(tot[j])}명`, [`취업자 ${fmt(all)}명 중 ${pct(tot[j] / all)}`])} role="img" aria-label="${n} ${tot[j]}명" style="width:${tot[j] / all * 100}%;background:var(${c})"></div>` : '').join('') : '';
  $('#typeLegend').innerHTML = TYPES.map(([n, c], j) => `<span><i style="background:var(${c})"></i>${n} <b class="num">${fmt(tot[j])}</b>명${all ? ` (${pct(tot[j] / all)})` : ''}</span>`).join('');
  $('#peerTitle').textContent = `${d.college} 학과 비교 (3년 합산 취업률)`;
  const peers = D.depts.filter(x => x.college === d.college).map(x => { const q = pool(x); return [x.dept, q.r == null ? null : q.r * 100, q.r == null ? '—' : `${pct(q.r)} · ${fmt(q.e)}/${fmt(q.t)}명`, q] }).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
  const ranked = peers.filter(r => r[1] != null), rank = ranked.findIndex(r => r[0] === d.dept) + 1;
  $('#peerInsight').innerHTML = ranked.length > 1 && rank
    ? `${icon('info')}<span><b>${esc(d.dept)}</b>${eunNeun} ${esc(d.college)} ${ranked.length}개 학과 중 <b>${rank}위</b>입니다. ${rank === 1 ? '단과대학에서 취업률이 가장 높습니다.' : `가장 높은 학과는 ${esc(ranked[0][0])}(${pct(ranked[0][1] / 100)})입니다.`}</span>`
    : `${icon('info')}<span>${ranked.length > 1 ? `${esc(d.dept)}${eunNeun} 3년 동안 취업대상자가 없어 순위를 매기지 않았습니다.` : '같은 단과대학에서 비교할 학과가 없습니다.'}</span>`;
  $('#peerInsight').hidden = false;
  bars($('#peerBars'), peers, { max: 100, me: d.dept, avg: schoolPool * 100, click: setDept,
    tip: r => [r[3].r == null ? '취업대상자 없음' : `취업률 ${pct(r[3].r)}`, r[3].r == null ? [] : [`취업대상자 ${fmt(r[3].t)}명 중 취업자 ${fmt(r[3].e)}명`, Math.abs(r[3].r - schoolPool) * 100 < SAME ? '학교 평균과 같은 수준' : `학교 평균 대비 ${((r[3].r - schoolPool) * 100 >= 0 ? '+' : '')}${((r[3].r - schoolPool) * 100).toFixed(1)}%p`, '이름을 누르면 이 학과로 바뀝니다']] });
}

let caseDept = null, caseAll = false;
const CASE_SHOW = 6;   // 처음엔 6건만, 나머지는 '전체 보기'
const CASE_SEARCH = ['job', 'orgType', 'certs', 'lang', 'activity', 'detail', 'result'];   // 검색 칸 (직무·기관 유형·자격증·어학·활동·성과)
function renderCases() {
  const all = SIM.filter(r => r.dept === state.dept), query = $('#caseQuery'), company = $('#caseCompany'), year = $('#caseYear');
  if (caseDept !== state.dept) {   // 학과가 바뀌면 필터 목록을 새로 만든다
    caseDept = state.dept; query.value = ''; caseAll = false;
    company.innerHTML = '<option value="">전체</option>' + [...new Set(all.map(r => r.orgType).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')).map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    year.innerHTML = '<option value="">전체</option>' + [...new Set(all.map(r => r.year))].sort((a, b) => b - a).map(v => `<option value="${esc(v)}">${esc(v)}년</option>`).join('');
  }
  const terms = query.value.split(/[\s,，、]+/).map(squash).filter(Boolean);   // 띄어쓰기·쉼표로 나눈 낱말이 모두 있어야 한다 (칸 안의 띄어쓰기는 무시)
  const rows = all.filter(r => { if ((company.value && r.orgType !== company.value) || (year.value && String(r.year) !== year.value)) return false; const hay = CASE_SEARCH.map(k => squash(r[k] ?? '')).join('\n'); return terms.every(t => hay.includes(t)) });
  const filtered = query.value.trim() || company.value || year.value;
  const shown = caseAll ? rows : rows.slice(0, CASE_SHOW);
  $('#caseCount').innerHTML = `전체 <strong>${all.length}건</strong> 중 <strong>${rows.length}건</strong>${filtered ? ' · 검색·필터 적용 중' : ''}`;
  $('#caseReset').disabled = !filtered;
  const value = v => v == null || v === '' ? '미기재' : esc(v);
  $('#caseCards').innerHTML = shown.map(r => `<article class="case"><div class="case-meta"><span>${esc(r.year)}년 졸업</span><span>·</span><span>가상 사례</span></div><div class="case-head"><h3>${value(r.job)}</h3>${star(caseFav(r))}</div><div class="case-meta"><span class="chip info">${value(r.orgType)}</span><span>${value(r.status)}</span></div><div class="case-specs"><div><span>학점 (4.5 만점)</span><b>${r.gpa == null ? '미기재' : esc(Number(r.gpa).toFixed(2))}</b></div><div><span>TOEIC</span><b>${value(r.toeic)}${typeof r.toeic === 'number' ? '점' : ''}</b></div></div><dl class="case-creds"><dt>자격증·면허</dt><dd>${value(r.certs)}</dd><dt>기타 어학</dt><dd>${value(r.lang)}</dd></dl><div class="case-activity"><h4>주요 활동</h4><strong>${value(r.activity)}</strong><p>${value(r.detail)}</p></div><div class="case-result"><span>성과·수상</span>${value(r.result)}</div></article>`).join('')
    || '<p class="case-empty">조건에 맞는 가상 예시가 없습니다. 검색어를 바꾸거나 [초기화]를 눌러 보세요.</p>';
  const more = $('#caseMore');
  more.hidden = rows.length <= CASE_SHOW;
  more.textContent = caseAll ? '접기' : `전체 ${rows.length}건 보기`;
}

function renderPaths() {
  const count = (list, name) => (list.find(r => r[0] === name) || [, NaN])[1];
  const topGg = [...D.gyeonggi].sort((a, b) => b[1] - a[1])[0];
  const topSal = D.salary.reduce((a, b) => b[1] > a[1] ? b : a);
  kpis($('#pathKpis'), [
    ['분석 대상', fmt(PATH_TOTAL) + '명', D.meta.pathPeriod + ' 합계'],
    ['중소기업 취업', pct(count(D.ctype, '중소기업') / PATH_TOTAL), `대기업 ${pct(count(D.ctype, '대기업') / PATH_TOTAL)}`],
    ['서울·경기 근무', pct((count(D.region, '서울') + count(D.region, '경기')) / PATH_TOTAL), `${topGg[0]} ${fmt(topGg[1])}명 최다`],
    ['월 ' + topSal[0], pct(topSal[1] / PATH_TOTAL), '급여 구간 중 가장 많음']]);
  renderJobs();
  // 인사이트 문장은 모두 stats.json 의 실제 숫자로 계산한다
  const say = (id, html) => $(id).innerHTML = `${icon('info')}<span>${html}</span>`;
  const share = (r, total = PATH_TOTAL) => pct(r[1] / total);
  const tip = (total = PATH_TOTAL, unit = '분석 대상', list = null) => r => [`${fmt(r[1])}명`, [`${unit} ${fmt(total)}명 중 ${pct(r[1] / total)}`, ...(list ? rankIn(list, r) : [])]];
  const withPct = r => [r[0], r[1], `${fmt(r[1])}명 · ${pct(r[1] / PATH_TOTAL)}`];
  const ind = D.industry.map(withPct), indTop3 = D.industry.slice(0, 3).reduce((a, r) => a + r[1], 0);
  say('#indInsight', `가장 많은 산업은 <b>${esc(D.industry[0][0])}</b>(${share(D.industry[0])})이고, 상위 3개 산업이 분석 대상의 ${pct(indTop3 / PATH_TOTAL)}입니다.`);
  bars($('#indBars'), state.indAll ? ind : ind.slice(0, 8), { tip: tip(PATH_TOTAL, '분석 대상', D.industry) });
  $('#indMore').textContent = state.indAll ? '접기' : `전체 ${ind.length}개 산업 보기`;
  const big = D.ctype.find(r => r[0] === '대기업');
  say('#ctypeInsight', `<b>${esc(D.ctype[0][0])}</b> 취업이 ${share(D.ctype[0])}로 가장 많습니다.${big ? ` 대기업은 ${share(big)}입니다.` : ''}`);
  bars($('#ctypeBars'), D.ctype.map(withPct), { tip: tip(PATH_TOTAL, '분석 대상', D.ctype) });
  const top = D.region.slice(0, 4), rest = D.region.slice(4).reduce((a, b) => a + b[1], 0);
  say('#regionInsight', `${esc(D.region[0][0])}(${share(D.region[0])})과 ${esc(D.region[1][0])}(${share(D.region[1])})에서 일하는 사람이 분석 대상의 ${pct((D.region[0][1] + D.region[1][1]) / PATH_TOTAL)}입니다.`);
  bars($('#regionBars'), [...top, ['그 외 지역', rest]].map(withPct), { tip: tip(PATH_TOTAL, '분석 대상', D.region) });
  const ggTotal = D.gyeonggi.reduce((a, r) => a + r[1], 0), gg = [...D.gyeonggi].sort((a, b) => b[1] - a[1]);
  say('#ggInsight', `경기도 근무자 ${fmt(ggTotal)}명 중 <b>${esc(gg[0][0])}</b>(${fmt(gg[0][1])}명)이 가장 많고, 상위 3곳이 ${pct(gg.slice(0, 3).reduce((a, r) => a + r[1], 0) / ggTotal)}입니다.`);
  bars($('#ggBars'), D.gyeonggi.slice(0, 10).map(r => [r[0], r[1], `${fmt(r[1])}명`]), { tip: tip(ggTotal, '경기도 근무자', D.gyeonggi) });
  const over300 = D.salary.filter(r => +(r[0].match(/\d+/) || [0])[0] >= 300 && !/미만/.test(r[0])).reduce((a, r) => a + r[1], 0);
  say('#salInsight', `가장 많은 급여 구간은 월 <b>${esc(topSal[0])}</b>(${share(topSal)})이고, 월 300만원 이상은 ${pct(over300 / PATH_TOTAL)}입니다.`);
  bars($('#salBars'), D.salary.map(withPct), { tip: tip() });
}
const JOB_LEVEL = { jobL: '직군', jobM: '세부 직군', jobS: '직무' };   // 고용 직업분류의 대·중·소분류 (이름이 '…직'으로 끝나는 큰 묶음 = 직군)
// 툴팁의 'N위': 그래프에 그린 순서(검색·구간 순서)가 아니라 원래 목록 전체에서 값이 큰 순서. 목록에 없는 행(합계 '그 외')은 순위 없음
const rankIn = (list, r) => list.some(x => x[0] === r[0]) ? [`${1 + list.filter(x => x[1] > r[1]).length}위`] : [];
function renderJobs() {
  const q = $('#jobSearch').value.trim(), sq = squash(q), level = JOB_LEVEL[state.jobKey];
  const all = D[state.jobKey].filter(r => !sq || squash(r[0]).includes(sq));   // 띄어쓰기·대소문자 무시
  let rows = all.map(r => [r[0], r[1], `${fmt(r[1])}명 · ${pct(r[1] / jobTotal)}`]);
  const n = rows.length, lim = 12;
  if (!state.jobAll && !q) rows = rows.slice(0, lim);
  bars($('#jobBars'), rows, { favorite: n => actualFav(n, state.jobKey), tip: r => [`${fmt(r[1])}명`, [`직무 분류 인원 ${fmt(jobTotal)}명 중 ${pct(r[1] / jobTotal)}`, ...rankIn(D[state.jobKey], r).map(t => `${JOB_LEVEL[state.jobKey]} ${t}`)]],
    empty: `'${esc(q)}'${josa(q, '이', '가')} 들어간 ${level}${josa(level, '이', '가')} 없습니다. 다른 낱말로 검색하거나 초기화해 보세요.` });
  const mb = $('#jobMore'); mb.hidden = q || n <= lim; mb.textContent = state.jobAll ? '접기' : `전체 ${n}개 ${level} 보기`;
  // 필터 상태와 초기화 (기본: 직무(소분류), 검색 없음, 상위 12개)
  const changed = state.jobKey !== 'jobS' || q || state.jobAll;
  $('#jobFilterState').innerHTML = `<span>보기: <strong>${JOB_LEVEL[state.jobKey]}</strong>${q ? ` · 검색어 <strong>'${esc(q)}'</strong>` : ''} · <strong>${fmt(Math.min(rows.length, n))}</strong>개 표시 (전체 ${fmt(n)}개)</span>`
    + (changed ? `<button type="button" class="text-button" id="jobReset">${icon('reset')}초기화</button>` : '');
  const sum = all.reduce((a, r) => a + r[1], 0);
  $('#jobInsight').innerHTML = all.length ? `${icon('info')}<span>${q ? `'${esc(q)}'${josa(q, '이', '가')} 들어간 ${level} ${fmt(all.length)}개에 ${fmt(sum)}명(${pct(sum / jobTotal)})이 취업했습니다. ` : ''}가장 많은 ${level}${josa(level, '은', '는')} <b>${esc(all[0][0])}</b>(${fmt(all[0][1])}명, ${pct(all[0][1] / jobTotal)})입니다.</span>` : '';
  $('#jobInsight').hidden = !all.length;
  $('#jobTotal').textContent = fmt(jobTotal);
  document.querySelectorAll('#jobSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.jobKey));
}

function renderGuide() {
  const g = GROUPS.find(x => x.id === state.group) || GROUPS[0];
  $('#groupChips').innerHTML = GROUPS.map(x => `<button data-g="${x.id}" aria-pressed="${x.id === g.id}">${esc(x.name)}</button>`).join('');
  $('#groupChips').querySelectorAll('button').forEach(b => b.onclick = () => { state.group = b.dataset.g; store.set(GROUP_KEY, b.dataset.g); renderGuide() });
  $('#groupPicked').innerHTML = `선택한 분야: <b>${esc(g.name)}</b>`;
  // 이 분야 대표 직무: 처음 GUIDE_JOBS 개, 나머지는 '더 보기' (펼친 상태는 분야를 바꾸면 접힌다)
  const names = groupJobs(g), all = state.hintsAll === g.id;
  $('#groupHints').innerHTML = `<p class="lbl">이 분야 대표 직무 · 관심 직무로 저장하면 채용·취업지원의 맞춤 추천에 쓰입니다</p><div class="hint-list">${(all ? names : names.slice(0, GUIDE_JOBS)).map(n => saveBtn(recFav(n, g.id))).join('')}`
    + `${names.length > GUIDE_JOBS ? `<button type="button" class="text-button hint-more" id="hintMore" aria-expanded="${all}">${all ? '접기' : `+${names.length - GUIDE_JOBS}개 더 보기`}</button>` : ''}</div>`;
  if ($('#hintMore')) $('#hintMore').onclick = () => { state.hintsAll = all ? '' : g.id; renderGuide(); $('#hintMore').focus() };
  $('#fieldTitle').textContent = `${g.name} 분야 살펴보기`;
  document.querySelectorAll('[data-group-name]').forEach(el => el.textContent = g.name);
  const jobs = g.jobs.filter(j => jobMap[j]).map(j => [j, jobMap[j]]).sort((a, b) => b[1] - a[1]);
  const gsum = jobs.reduce((a, b) => a + b[1], 0);
  const d = deptOf(state.dept), p = pool(d);
  kpis($('#guideKpis'), [
    [`${esc(g.name)} 분야 취업자`, fmt(gsum) + '명', `수원대 전체 직무 분류 인원의 ${pct(gsum / jobTotal)}`],
    ['가장 많은 직무', esc(jobs[0] ? jobs[0][0] : '—').replace(/ 및 /, ' 및<br>'), jobs[0] ? `${fmt(jobs[0][1])}명` : ''],
    [`${esc(d.dept)} 취업률`, pct(p.r), poolDiff(p)]]);
  bars($('#gJobs'), jobs.map(r => [r[0], r[1], `${fmt(r[1])}명`]), { favorite: n => actualFav(n), tip: r => [`${fmt(r[1])}명`, [`${g.name} 분야 취업자 ${fmt(gsum)}명 중 ${pct(r[1] / gsum)}`]] });
  const certs = g.certs.filter(c => certMap[c]).map(c => [c, certMap[c]]).sort((a, b) => b[1] - a[1]);
  bars($('#gCerts'), certs.map(r => [r[0], r[1], `${fmt(r[1])}명`]), { tip: r => [`${fmt(r[1])}명 보유`, [`분석 대상 ${fmt(PATH_TOTAL)}명 기준`]], empty: '이 분야에 연결된 자격증 자료가 없습니다.' });
  $('#gCertNote').textContent = '분석 대상자 전체의 자격증 보유 인원입니다. 이 분야 취업자만 따로 센 수치는 아닙니다.' + (g.certNote ? ' ' + g.certNote : '');
  renderRoadmap(g, d);
}
/* 준비 로드맵: 가상 졸업생 사례(graduates.json) 중 이 분야 직무로 간 사례를 모아 단계별로 보여준다.
   어느 직무가 어느 분야인지는 data/job_groups.json 의 caseJobs (빌드할 때 빠진 직무가 있으면 경고).
   탐색: 간 직무·기업 유형·학과 / 준비: 자격증·토익·학점·활동 / 지원: 수상·본선 비율, 활동 예시, 채용정보·상담 */
const countTop = (vals, k = 3) => Object.entries(vals.reduce((a, v) => (v && (a[v] = (a[v] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).slice(0, k);
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null };
function renderRoadmap(g, d) {
  const R = SIM.filter(r => CASE_GROUP[r.job] === g.id), n = R.length;
  $('#roadmapChip').textContent = `가상 예시 ${n}건 기반 · 실제 졸업생 아님`;
  $('#roadmapNote').textContent = `시연용 가상 졸업생 예시 ${SIM.length}건 중 ${g.name} 분야 직무 ${n}건을 모은 숫자입니다. 실제 졸업생 통계가 아니며 취업 가능성을 뜻하지 않습니다.`;
  if (!n) { $('#steps').innerHTML = '<p class="status-box">이 분야로 연결된 가상 예시가 없습니다. 다른 분야를 골라 보세요.</p>'; renderSpecCheck(); return }
  const share = c => Math.round(c / n * 100) + '%';
  const named = pairs => pairs.map(([v, c]) => `${esc(v)} <b class="num">${c}</b>건`).join(' · ');
  const mine = R.filter(r => r.dept === d.dept).length;
  const noCert = R.filter(r => !r.certs || r.certs === '없음').length;
  const certs = countTop(R.flatMap(r => !r.certs || r.certs === '없음' ? [] : String(r.certs).split(',').map(c => c.trim())));
  const toeic = R.map(r => r.toeic).filter(v => typeof v === 'number');
  const gpas = R.map(r => r.gpa).filter(v => typeof v === 'number');
  const award = R.filter(r => /상|본선/.test(r.result || ''));   // 우수상·장려상·본선 진출
  const seen = new Set(), examples = [...award, ...R].filter(r => r.detail && !seen.has(r.job) && seen.add(r.job)).slice(0, 2);
  const steps = [
    ['탐색', '1~2학년', [
      `이 분야 가상 예시 <b class="num">${n}</b>건의 직무: ${named(countTop(R.map(r => r.job)))}`,
      `예시의 취업 기관 유형: ${countTop(R.map(r => r.orgType)).map(([v, c]) => `${esc(v)} ${share(c)}`).join(' · ')}`,
      `예시가 많은 학과: ${countTop(R.map(r => r.dept)).map(([v]) => esc(v)).join(' · ')}`,
      mine ? `내 학과(${esc(d.dept)}) 가상 예시 <b class="num">${mine}</b>건 → <a href="#dept" data-go-view="dept" data-go-target="#casePanel">학과 현황에서 학과 예시 전체 보기</a>`
        : `내 학과(${esc(d.dept)})에는 이 분야 가상 예시가 없습니다. 다른 학과 예시를 참고하세요.`]],
    ['준비', '3학년', [
      `자격증: ${named(certs)}${noCert ? ` (자격증 없는 예시 ${share(noCert)})` : ''}`,
      toeic.length ? `어학: 토익 중앙값 <b class="num">${Math.round(median(toeic))}</b>점 (점수가 있는 예시 ${share(toeic.length)} 기준)` : '어학: 토익 점수가 있는 예시가 없습니다.',
      gpas.length ? `학점: 평균 <b class="num">${(gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2)}</b> (4.5 만점)` : '학점: 학점이 적힌 예시가 없습니다.',
      `많이 한 활동: ${countTop(R.map(r => r.activity)).map(([v]) => esc(v)).join(' · ')}`]],
    ['지원', '4학년', [
      award.length ? `공모전·경진대회 수상·본선 진출 예시 ${share(award.length)}. 활동 결과물을 포트폴리오로 정리` : '활동 결과물(보고서·발표 자료)을 포트폴리오로 정리',
      ...examples.map(r => `예시 활동: ‘${esc(String(r.detail).split(':')[0])}’ (${esc(r.activity)}) → ${esc(r.job)}`),
      `<a href="https://career.suwon.ac.kr/Career/Alumni/Alumni.aspx" target="_blank" rel="noopener">진로취업 포털 선배 멘토링</a>으로 실제 선배에게 직접 물어보기 (학생 로그인 필요)`,
      `<button type="button" class="text-button" data-go-links-group>이 분야 채용공고·교육과정 보기${icon('arrow')}</button>`,
      '<a href="https://www.suwon.ac.kr/index.html?menuno=816" target="_blank" rel="noopener">취업지원과 상담 안내</a>']],
  ];
  $('#steps').innerHTML = steps.map(([t, w, items]) => `<div class="step"><div class="when">${w}</div><h3>${t}</h3><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`).join('');
  renderSpecCheck();
}
function renderSpec() {
  const t = TOEIC, s = D.spec;
  kpis($('#specKpis'), [
    ['토익 평균', Math.round(+t['평균'][1]) + '점', `중앙값 ${t['중앙값'][1]}점 · 보유 ${t['보유(%)'][1]}%`],
    ['학점 (백분율)', (+t['평균'][2]).toFixed(1), `중앙값 ${t['중앙값'][2]}`],
    ['자격증 보유', s.certHolderPct + '%', `1인 평균 ${s.certAvgCount}개`],
    ['현장실습 경험', s.internPct + '%', `해외연수 ${s.abroadPct}%`]]);
}

// 관심사 추천에서 분야마다 보여줄 직무 (최대 REC_JOBS 개). 순서: 입력 낱말(또는 아래 이어 주는 말)이 이름에 든 직무
// → 대표 직무(hints) → 이 분야 가상 예시에 나온 직무(caseJobs, 많이 나온 순, 끝 낱말이 겹치지 않게 골고루). 순서만 정할 뿐 적합성 판단은 아니다
const REC_JOBS = 6;
const GUIDE_JOBS = 8;   // 직무 가이드 '이 분야 대표 직무'에서 처음 보여줄 개수 (나머지는 '더 보기')
const NAME_STEMS = {   // 관심사 낱말이 직무 이름에 그대로 없을 때 이어 주는 말 (예: 그림 → 디자이너)
  그림: ['디자인', '디자이너', '일러스트'], 미술: ['미술', '디자인', '디자이너', '일러스트'], 요리: ['식음료', '조리', '급식', '영양'], 음식: ['식음료', '급식', '영양'],
  외국어: ['해외', '글로벌', '번역', '현지화', '국제'], 영어: ['영어', '해외', '글로벌'], 일본어: ['일본'], 중국어: ['중국'], 여행: ['여행', '관광'],
  숫자: ['분석', '회계', '재무', '통계'], 수학: ['분석', '통계', '데이터'], 코딩: ['개발'], 프로그래밍: ['개발'], 컴퓨터: ['개발', '시스템'],
  운동: ['운동', '체육', '트레이너'], 스포츠: ['스포츠', '운동', '체육', '트레이너'], 상담: ['상담', '복지'], 사람: ['복지', '고객', '상담', '교육'], 음악: ['음악', '국악', '반주', '보컬'],
};
// 분야의 직무 후보 전체: 대표 직무(hints) → 가상 예시 직무(caseJobs, 위 순서). 직무 가이드 '이 분야 대표 직무'와 관심사 추천이 함께 쓴다
function groupJobs(g) {
  const freq = SIM.reduce((a, r) => (CASE_GROUP[r.job] === g.id && (a[r.job] = (a[r.job] || 0) + 1), a), {});
  const cases = [...(g.caseJobs || [])].sort((a, b) => (freq[b] || 0) - (freq[a] || 0));
  const tail = n => n.split(/[\s·]+/).pop(), seen = new Set(g.hints.map(tail));
  const spread = [...cases.filter(n => !seen.has(tail(n)) && seen.add(tail(n))), ...cases];   // 끝 낱말(디자이너·콘텐츠 …)이 다른 것부터
  // '영상편집'·'영상 편집', '데이터 분석가'·'데이터 분석', '사회복지'·'사회복지사'처럼 띄어쓰기나 끝 글자(가·사·자)만 다른 것은 앞의 것 하나만
  const key = n => n.replace(/\s+/g, '').replace(/[가사자]$/, ''), names = new Set();
  return [...g.hints, ...spread].filter(n => !names.has(key(n)) && names.add(key(n)));
}
function recJobs(g, words) {
  const pool = groupJobs(g);
  const related = n => words.filter(w => w.length > 1 && [w, ...(NAME_STEMS[w] || [])].some(t => hasWord(n, t)));
  return [...new Set([...pool.filter(n => related(n).length), ...pool])].slice(0, REC_JOBS).map(n => ({ n, w: related(n) }));
}
function recommend() {
  const typed = $('#interest').value.trim(); const el = $('#recommendations');
  const err = $('#interestError');
  // 다른 낱말 속에 든 짧은 낱말에 걸리지 않게 먼저 가린다 ('맞춤'의 춤, '도시락'의 도시, '전기자동차'의 기자 …). squash 가 띄어쓰기를 지우므로 '·'로 바꾼다
  const q = typed.replace(/맞춤|멈춤|낮춤|갖춤|도시락|지구력|인사이트|기자재|연기(?=되|됐|된|돼)/g, '·').replace(/전기\s*자/g, '전기·자');
  if (!typed) {
    err.textContent = '관심 있는 활동이나 분야를 한 가지 이상 적어 주세요. 예: 게임, 그림, 여행, 숫자 분석';
    err.hidden = false; $('#interest').setAttribute('aria-invalid', 'true'); $('#interest').focus(); el.innerHTML = ''; return;
  }
  err.hidden = true; $('#interest').removeAttribute('aria-invalid');
  // 분야마다 keywords(data/job_groups.json) 중 입력에 든 낱말을 세어 많은 순으로 3개.
  // 더 긴 낱말에 들어 있는 낱말은 세지 않는다 ('돈 관리'가 있으면 '관리'는 빼서 경영·사무가 따라 나오지 않게)
  const hits = GROUPS.map(g => ({ g, hit: [...new Set(g.keywords.filter(k => hasWord(q, k)))] }));
  const all = hits.flatMap(x => x.hit);
  const ranked = hits.map(({ g, hit }) => ({ g, hit: hit.filter(k => !all.some(o => o !== k && squash(o).includes(squash(k)))) }))
    .filter(x => x.hit.length).sort((a, b) => b.hit.length - a.hit.length).slice(0, 3);
  const raw = Object.fromEntries(hits.map(({ g, hit }) => [g.id, hit]));
  if (!ranked.length) { el.innerHTML = '<p class="note">관련 키워드를 찾지 못했습니다. 좋아하는 활동이나 과목, 해 보고 싶은 일을 적어 주세요. 예: 게임, 그림, 여행, 요리, 숫자, 운동, 외국어, 남을 돕는 일.</p>'; return }
  el.innerHTML = ranked.map(({ g, hit }) => `<div class="rec"><h3>${esc(g.name)}</h3><div class="rec-jobs">${recJobs(g, raw[g.id]).map(({ n, w }) => `<div class="recommend-job">${star(recFav(n, g.id))}<span>${esc(n)}${w.length ? ` <small class="job-hit">'${esc(w.join("', '"))}' 관련</small>` : ''}</span></div>`).join('')}</div><p class="note">입력에서 발견한 관심사: ${esc(hit.join(', '))} · 직무 이름은 이 분야 대표 직무와 가상 예시에 나온 직무이며, 직무 적합성을 검증한 결과는 아닙니다.</p><button type="button" class="btn solid" data-rec="${g.id}">이 분야 준비 로드맵 보기${icon('arrow-down')}</button></div>`).join('');
  el.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { state.group = b.dataset.rec; store.set(GROUP_KEY, state.group); renderGuide(); scrollToTarget('#roadmapPanel') });
}

// 고용24 목록 (고용센터 프로그램 programs, 내일배움카드 훈련과정 training). 채용·취업지원 화면을 처음 열 때 불러온다.
// 먼저 실시간 서버 함수(api/work24.py)를 부르고, 안 되면 (배포 사이트에 인증키 환경변수가 없을 때 등)
// 미리 받아 둔 data/work24.json 을 쓴다. 그 파일은 python3 backend/build_work24.py 로 새로 만든다.
const LIVE_SHOW = 6;                                  // 처음 보여줄 개수, 나머지는 '더 보기'
const live = { programs: { type: '', view: 'list', month: '', day: '' }, training: {} };
let liveStarted = false, work24Snap = null;
// 지역 기준은 고용24 와 같다: 훈련과정은 시·도 → 시·군·구, 고용센터 프로그램은 지방고용노동청 → 고용센터
let work24Areas = { programs: [], training: [] };  // data/work24_areas.json (backend/build_work24.py 가 만듦)
const DEFAULT_OFFICE = '18000', DEFAULT_AREA1 = '41', DEFAULT_AREA2 = '41110';  // 경기청, 경기 수원시
const opts = (list, sel) => list.map(([v, label, off]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(label)}</option>`).join('');
const officeOf = code => work24Areas.programs.find(o => o.code === code);
const sidoOf = code => work24Areas.training.find(a => a.code === code);
function fillArea2(sel = '') {   // 시·도를 고르면 그 아래 시·군·구 목록
  const a = sidoOf($('#trainingArea1').value), s = $('#trainingArea2');
  s.innerHTML = opts([['', a ? `${a.name} 전체` : '전체'], ...(a ? a.subs : [])], sel);
  s.disabled = !a;
}
function fillCenters(counts) {   // 청을 고르면 그 아래 고용센터 목록 (곧 열리는 프로그램 수, 없으면 고를 수 없음)
  const o = officeOf($('#programsOffice').value), s = $('#programsCenter'), sel = s.value;
  s.innerHTML = opts([['', o ? '전체 고용센터' : '전국 고용센터'], ...(o ? o.centers.map(([, n]) => [n, `${n} (${counts[n] || 0})`, !counts[n] && n !== sel]) : [])], sel);
  s.disabled = !o;
}
async function initLive() {
  try {
    const r = await fetch(DATA_FILES.work24Areas);
    if (r.ok) work24Areas = await r.json();
  } catch (e) { /* 목록이 없으면 '전국' 만 고를 수 있다 */ }
  $('#programsOffice').innerHTML = opts([['', '전국'], ...work24Areas.programs.map(o => [o.code, `${o.area} (${o.name.replace('지방고용노동청', '청')})`])], officeOf(DEFAULT_OFFICE) ? DEFAULT_OFFICE : '');
  fillCenters({});
  $('#trainingArea1').innerHTML = opts([['', '전국'], ...work24Areas.training.map(a => [a.code, a.name])], sidoOf(DEFAULT_AREA1) ? DEFAULT_AREA1 : '');
  fillArea2(DEFAULT_AREA2);
  loadPrograms(); loadTraining();
}
const wd = s => { const [y, m, d] = s.split('-').map(Number); return '일월화수목금토'[new Date(y, m - 1, d).getDay()] };
const md = s => s ? `${+s.slice(5, 7)}.${+s.slice(8, 10)} (${wd(s)})` : '';
const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const nowHM = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16);   // 한국 시각 'HH:MM'
// 마감이 가까운 순으로 줄 세우는 열쇠: 날짜가 같으면 마감 시각이 이른 것부터 (시각이 없으면 그날 끝, 마감일이 없으면 맨 뒤)
const dkey = (d, t) => (d || '9999') + ' ' + (/^\d\d:\d\d$/.test(t || '') ? t : '24:00');
// 마감이 지났는지: 마감일이 오늘 전이거나, 오늘인데 마감 시각(공고의 '12:00' 등)이 지났으면. 마감일이 없으면 지나지 않은 것으로 본다
const isPast = (deadline, time) => !!deadline && (deadline < todayKST() || (deadline === todayKST() && /^\d\d:\d\d$/.test(time || '') && time <= nowHM()));
// 고용센터 프로그램 주제: 제목·과정명에 아래 낱말이 있으면 그 주제 (위에서부터 먼저 맞는 것). 없으면 진로·취업전략.
// 목록 세부 정보 줄과 위쪽 거르기 버튼에 쓴다.
const PGM_TOPICS = [
  ['doc', '서류·면접', ['이력서', '자기소개서', '자소서', '서류', '지원서', '면접', '이미지', '스피치', '취업계획서']],
  ['mind', '마음건강', ['스트레스', '마음', '정신', '건강관리', '불안', '우울', '생명', '자살', '자존감', '웃음', '긍정', '마인드']],
  ['money', '금융·신용', ['금융', '신용', '연금', '월급', '재무', '사기', '피싱', '자산', '소비', '채무', '부채', '경제', '서민', '지출', '상속', '복지']],
  ['work', '직장생활·노동법', ['근로', '노동', '최저임금', '비즈니스', '매너', '에티켓', '직장', '소통', '대인관계', '대화', '안전']],
  ['career', '진로·취업전략', []],
];
const PGM_LABEL = Object.fromEntries(PGM_TOPICS.map(([k, label]) => [k, label]));
PGM_LABEL.youth = '청년 대상';   // 거르기 버튼에만 쓰는 특별 항목
const pgmTopic = x => { const s = (x.title + ' ' + x.category).replace(/국민연금(관리)?공단/g, ''); return (PGM_TOPICS.find(([, , words]) => words.some(w => s.includes(w))) || PGM_TOPICS[PGM_TOPICS.length - 1])[0] };
const pgmIs = (x, key) => key === 'youth' ? x.youth : pgmTopic(x) === key;
// 프로그램 이름을 누르면 고용24 '구직자취업역량 강화프로그램' 목록을 그 고용센터·시작일로 걸러 새 창에 연다.
// Open API 에는 프로그램마다의 주소가 없고, 상세·신청 화면은 로그인해야 열려서 목록으로 보낸다 (보통 1~3건, 그중 '참가신청').
// openClose=ALL: 고용24 기본값은 '접수중'만이라, 접수가 끝난 프로그램은 빠진 빈 목록이 된다
const pgmLink = x => {
  const o = work24Areas.programs.find(o => o.centers.some(([, n]) => n === x.center));
  const q = { searchYn: 'Y', openClose: 'ALL', eventStdtFrom: x.start, eventStdtTo: x.start };
  if (o) Object.assign(q, { topOrgCd: o.code, orgCd: o.centers.find(([, n]) => n === x.center)[0] });
  return 'https://www.work24.go.kr/wk/b/a/1120/empSchdInviteCtrList.do?' + new URLSearchParams(q);
};
const LIVE_ROW = {
  programs: x => {   // 훈련과정(training)과 같은 모양: 시작일 · 이름(고용24 링크) · 고용센터·장소 · 주제·종류·시간 · 대상
    const multi = x.end && x.end !== x.start;
    const days = multi ? Math.round((new Date(x.end) - new Date(x.start)) / 864e5) + 1 : 1;
    return `<article class="live-item"><div class="live-when"><b>${md(x.start)}</b><span>${x.time ? esc(x.time) + ' ' : ''}시작</span><span>${multi ? '~ ' + md(x.end) : ''}</span></div>`
      + `<div><h3><a href="${esc(pgmLink(x))}" target="_blank" rel="noopener">${esc(x.title)}</a></h3><p>${esc(x.center)}${x.place ? ' · ' + esc(x.place) : ''}</p>`
      + `<p>${[PGM_LABEL[pgmTopic(x)], x.category !== '취업특강' && x.category !== x.title ? x.category : '', multi ? `${days}일 과정` : x.hours].filter(Boolean).map(esc).join(' · ')}</p>`
      + `${x.target ? `<p>대상: ${esc(x.target)}</p>` : ''}</div></article>`;
  },
  training: x => `<article class="live-item"><div class="live-when"><b>${md(x.start)}</b><span>시작</span><span>${x.end ? '~ ' + md(x.end) : ''}</span></div>`
    + `<div><h3>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</h3><p>${esc(x.institution)}${x.address ? ' · ' + esc(x.address) : ''}</p>`
    + `<p>${[x.type, x.capacity ? `정원 ${x.capacity}명` : '', x.score ? `만족도 ${x.score}점` : ''].filter(Boolean).map(esc).join(' · ')}</p></div></article>`,
};
const LIVE_EMPTY = { programs: '곧 열리는 프로그램이 없습니다. 다른 지역이나 고용센터를 골라 보세요.', training: '조건에 맞는 과정이 없습니다. 검색어나 지역을 바꿔 보세요.' };
// 제목 옆 출처 표시. 실시간이면 '… 실시간 반영 중'(깜박이는 점), 미리 받아 둔 자료면 '… · 12월 12일 기준'
const sourceChip = (sel, name, mode, updated) => document.querySelectorAll(sel).forEach(c => {
  const live = mode === 'live';
  c.classList.toggle('on', live);
  const when = updated ? `${+updated.slice(5, 7)}월 ${+updated.slice(8, 10)}일 ${updated.slice(11, 16)}` : '';
  c.textContent = live ? `${name} 실시간 반영 중${when ? ` · ${when} 갱신` : ''}` : `${name} · ${+updated.slice(5, 7)}월 ${+updated.slice(8, 10)}일 기준`;
  c.title = live ? '' : `${name} 자료를 ${+updated.slice(5, 7)}월 ${+updated.slice(8, 10)}일 ${updated.slice(11, 16)}에 받아 둔 것입니다 (실시간 연결이 안 될 때 보여줌)`;
});
// 출처 표시는 목록마다 따로 (훈련과정은 실시간, 고용센터 프로그램은 미리 받은 자료일 수도 있다)
const W24_CHIPS = { programs: '#programsPanel [data-w24-chip]', training: '#trainingPanel [data-w24-chip], #recList [data-w24-chip]' };
const w24Source = { programs: null, training: null };
function setWork24Mode(kind, mode, updated) {
  w24Source[kind] = { mode, updated: updated || '' };
  sourceChip(W24_CHIPS[kind], '고용24', mode, updated);
}
// 실시간이 되는지는 목록 종류(programs·training)마다 따로 기억한다. failAt: 마지막 실패 시각, probe: 지금 가 있는 첫 시도
const w24Live = { programs: { failAt: 0, ok: false, probe: null }, training: { failAt: 0, ok: false, probe: null } };
async function work24Live(kind, params) {   // 실시간 응답 또는 null (10초 안에 본문까지 오지 않으면 그만둔다)
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 10e3);
  try {
    // 빈 값과 화면에서만 쓰는 group 은 보내지 않는다 (서버 함수가 모르는 이름은 거절한다: 캐시 비켜 가기 방지)
    const r = await fetch(API_ENDPOINTS.work24 + '?' + new URLSearchParams(Object.entries({ kind, ...params }).filter(([k, v]) => v && k !== 'group')), { signal: ctl.signal });
    const body = await r.json().catch(() => null);
    return r.ok && body && Array.isArray(body.items) ? body : null;
  } catch (e) { return null } finally { clearTimeout(timer) }
}
async function fetchWork24(kind, params) {
  const lv = w24Live[kind];
  if (lv.probe) await lv.probe;   // 실시간이 되는지 아직 모르면 첫 시도 하나만 보내고 나머지는 그 결과를 기다린다 (키 없는 배포에서 503 이 수십 번 나가던 것)
  if (Date.now() - lv.failAt > 60e3) {   // 실시간이 안 되면 1분 동안은 바로 미리 받은 자료로, 그 뒤엔 다시 실시간을 시도한다
    const p = work24Live(kind, params);
    if (!lv.ok && !lv.probe) lv.probe = p.then(b => { lv.ok = !!b; if (!b) lv.failAt = Date.now(); lv.probe = null });
    const body = await p;
    if (body) { setWork24Mode(kind, 'live', ''); return body }
    lv.ok = false; lv.failAt = Date.now();
  }
  if (!work24Snap) work24Snap = fetch(DATA_FILES.work24).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json() }).catch(e => { work24Snap = null; throw e });
  const snap = await work24Snap;
  setWork24Mode(kind, 'snapshot', snap.updated);
  if (kind === 'programs') {   // 전국은 청 7곳을 합친다
    const parts = params.top ? [snap.programs[params.top]] : Object.values(snap.programs);
    if (!parts[0]) throw Error('미리 받아 둔 자료에 없는 지역');
    return { items: parts.flatMap(p => p.items).sort((a, b) => (a.startAt || a.start).localeCompare(b.startAt || b.start)) };
  }
  // 훈련과정: 그 지역을 통째로 받아 둔 게 있으면 그대로, 없으면 시·도 자료에서 시·군·구로 거른다 (일부만 있음)
  let body = snap.training[params.area2 ? `${params.area1}-${params.area2}` : params.area1];
  if (!body && params.area2) {
    const a = sidoOf(params.area1), name = (a && a.subs.find(s => s[0] === params.area2) || [])[1];
    const codes = new Set([params.area2, ...(a ? a.subs.filter(s => name && s[1].startsWith(name + ' ')).map(s => s[0]) : [])]);
    // '수원시 ○○구'처럼 상위 시를 통째로 받아 둔 게 있으면 거기서 거른다 (전부 있으므로 일부 표시 아님). 없으면 시·도 표본에서
    const parent = a && name && a.subs.find(s => name.startsWith(s[1] + ' ') && snap.training[`${params.area1}-${s[0]}`]);
    const base = parent ? snap.training[`${params.area1}-${parent[0]}`] : snap.training[params.area1];
    if (base) { const items = base.items.filter(x => codes.has(x.areaCd)); body = parent ? { ...base, items, total: items.length } : { ...base, items, partial: true } }
  }
  if (body && !params.area2 && (params.q || params.ncs)) {   // 시·도/전국에서 검색·분야로 거를 때는 통째로 받아 둔 시 목록도 합친다 (넓혔는데 결과가 줄지 않게)
    const key = x => x.title + '|' + x.institution + '|' + x.start, seen = new Set(body.items.map(key));
    const extra = Object.entries(snap.training).filter(([k]) => k.includes('-') && k.startsWith(params.area1)).flatMap(([, v]) => v.items).filter(x => !seen.has(key(x)) && seen.add(key(x)));
    body = { ...body, items: [...body.items, ...extra].sort((a, b) => (a.start || '').localeCompare(b.start || '')) };
  }
  if (!body) throw Error('미리 받아 둔 자료에 없는 지역');
  if (params.ncs) body = { ...body, items: body.items.filter(x => (x.ncs || '').startsWith(params.ncs)), partial: true };
  if (params.q) {   // 미리 받은 자료는 화면에서 바로 검색한다
    const q = params.q.toLowerCase();
    body = { ...body, items: body.items.filter(x => (x.title + ' ' + x.institution).toLowerCase().includes(q)), partial: true };
  }
  return body;
}
async function loadLive(kind, params) {
  const st = live[kind], seq = st.seq = (st.seq || 0) + 1, list = $('#' + kind + 'List');
  st.body = null;   // 이전 조건의 결과 (실패하면 거르기·달력 버튼이 이것을 새 지역 이름 아래 다시 그리던 문제)
  list.innerHTML = loadingBox('고용24에서 불러오는 중…'); list.hidden = false;
  $('#' + kind + 'More').hidden = true; $('#' + kind + 'Count').textContent = '';
  if (kind === 'programs') $('#programsCal').hidden = true;
  try {
    const body = await (kind === 'training' && params.group ? fetchTrainingGroup(params) : fetchWork24(kind, params));
    if (seq !== st.seq) return;                       // 그사이 조건을 바꿔 다시 불렀으면 이 결과는 버린다
    st.body = body; st.all = false; drawLive(kind);
  } catch (e) {
    if (seq !== st.seq) return;
    list.innerHTML = errorBox(`고용24 자료를 불러오지 못했습니다. 잠시 후 다시 시도하거나 <a href="https://www.work24.go.kr/" target="_blank" rel="noopener">고용24</a>에서 직접 확인해 주세요.`, kind);
  }
}
function drawLive(kind) {
  if (!live[kind].body) return;   // 불러오는 중이거나 실패한 상태
  const st = live[kind], more = $('#' + kind + 'More'), today = todayKST();
  // 이미 시작한 것은 뺀다 (미리 받은 자료는 시간이 지나면 지난 일정이 섞이므로)
  let items = kind === 'programs'
    ? st.body.items.filter(x => { const t = x.startAt ? new Date(x.startAt + ':00+09:00') : NaN; return isNaN(t) ? !x.start || x.start >= today : t > Date.now() })   // 시각을 모르면 날짜로만
    : st.body.items.filter(x => !x.start || x.start > today);
  let shown = items;
  if (kind === 'programs') {
    const byCenter = {};
    items.forEach(x => byCenter[x.center] = (byCenter[x.center] || 0) + 1);
    fillCenters(byCenter);
    const center = $('#programsCenter').value;
    if (center) shown = items = items.filter(x => x.center === center);
    const n = { '': items.length };
    items.forEach(x => { const t = pgmTopic(x); n[t] = (n[t] || 0) + 1; if (x.youth) n.youth = (n.youth || 0) + 1 });
    if (!n[st.type]) st.type = '';
    $('#programsFilter').innerHTML = [['', '전체'], ...PGM_TOPICS.map(([k]) => [k, PGM_LABEL[k]]), ['youth', PGM_LABEL.youth]].filter(([k]) => !k || n[k])
      .map(([k, label]) => `<button type="button" data-type="${k}" aria-pressed="${st.type === k}">${label} ${n[k] || 0}</button>`).join('');
    if (st.type) shown = items.filter(x => pgmIs(x, st.type));
  }
  const cal = kind === 'programs' && st.view === 'cal';   // 고용센터 프로그램은 목록/달력 두 가지로 볼 수 있다
  $('#' + kind + 'List').hidden = cal;
  if (kind === 'programs') $('#programsCal').hidden = !cal;
  if (cal) drawCalendar(shown);
  else $('#' + kind + 'List').innerHTML = (st.all ? shown : shown.slice(0, LIVE_SHOW)).map(LIVE_ROW[kind]).join('') || `<p class="note">${LIVE_EMPTY[kind]}</p>`;
  more.hidden = cal || shown.length <= LIVE_SHOW;
  more.textContent = st.all ? '접기' : `전체 ${shown.length}개 보기`;
  const b = st.body;
  $('#' + kind + 'Count').innerHTML = kind === 'programs'
    ? (items.length ? `${md(items[0].start)} ~ ${md(items[items.length - 1].start)} · 프로그램 ${shown.length < items.length ? `${items.length}개 중 <strong>${shown.length}개</strong>` : `<strong>${items.length}개</strong>`}` : '')
    : b.partial ? `미리 받아 둔 과정 중 조건에 맞는 과정 <strong>${fmt(items.length)}개</strong> (전체는 고용24 훈련 통합검색에서)`
    : b.items.length >= b.total ? `조건에 맞는 과정 <strong>${fmt(items.length)}개</strong>`
    : `조건에 맞는 과정 <strong>${fmt(b.total)}개</strong> 중 ${b.spread ? `두 달 동안 주마다 고른 ${items.length}개` : `시작일이 가까운 ${items.length}개`}`;
}
// 달력 보기: 프로그램이 시작하는 날에 프로그램 수만큼 점(4개까지, 넘으면 +숫자)을 찍고, 고른 날의 목록을 달력 아래에 보여준다
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` };
function drawCalendar(items) {
  const st = live.programs, today = todayKST(), byDay = {};
  items.forEach(x => (byDay[x.start] = byDay[x.start] || []).push(x));
  st.days = Object.keys(byDay).sort();
  if (!byDay[st.day]) {   // 고른 날이 거르기로 사라지면 보던 달의 첫 날로, 그 달에 없으면 전체의 첫 날로
    const inMonth = st.month && st.days.find(k => k.startsWith(st.month));
    st.day = inMonth || st.days[0] || ''; if (!inMonth) st.month = (st.day || today).slice(0, 7);
  }
  const first = today.slice(0, 7), last = (st.days[st.days.length - 1] || today).slice(0, 7);
  st.month = !st.month || st.month < first ? first : st.month > last ? last : st.month;
  const [y, m] = st.month.split('-').map(Number), lead = new Date(y, m - 1, 1).getDay(), nDays = new Date(y, m, 0).getDate();
  let cells = [...'일월화수목금토'].map((w, i) => `<div class="cal-wd${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${w}</div>`).join('') + '<div class="cal-day out"></div>'.repeat(lead);
  for (let d = 1; d <= nDays; d++) {
    const k = `${st.month}-${String(d).padStart(2, '0')}`, ev = byDay[k] || [], dow = (lead + d - 1) % 7;
    const cls = `cal-day${dow === 0 ? ' sun' : dow === 6 ? ' sat' : ''}${k === today ? ' today' : ''}${k < today ? ' past' : ''}`;
    cells += ev.length
      ? `<button type="button" class="${cls} has" data-day="${k}" aria-pressed="${k === st.day}" aria-label="${m}월 ${d}일 프로그램 ${ev.length}개"><span class="n">${d}</span><span class="cal-dots">${'<i></i>'.repeat(Math.min(ev.length, 4))}${ev.length > 4 ? `<em>+${ev.length - 4}</em>` : ''}</span></button>`
      : `<div class="${cls}"><span class="n">${d}</span></div>`;
  }
  $('#programsCalTitle').textContent = `${y}년 ${m}월`;
  $('#programsCalPrev').disabled = st.month <= first;
  $('#programsCalNext').disabled = st.month >= last;
  $('#programsCalGrid').innerHTML = cells;
  const sel = st.day.startsWith(st.month) ? byDay[st.day] || [] : [];   // 고른 날이 지금 보는 달에 있을 때만
  $('#programsCalDetail').innerHTML = sel.length
    ? `<h3 class="cal-detail-title">${+st.day.slice(5, 7)}월 ${+st.day.slice(8, 10)}일 (${wd(st.day)}) · 프로그램 ${sel.length}개</h3><div class="live-list">${sel.map(LIVE_ROW.programs).join('')}</div>`
    : `<p class="note">${st.days.some(k => k.startsWith(st.month)) ? '날짜를 누르면 그날 시작하는 프로그램을 볼 수 있습니다.' : `${m}월에 시작하는 프로그램이 없습니다. 다른 달을 보거나 목록으로 보세요.`}</p>`;
}
function setProgramsView(view) {
  const st = live.programs, b = $('#programsView');
  st.view = view; b.setAttribute('aria-pressed', view === 'cal'); b.querySelector('span').textContent = view === 'cal' ? '목록으로 보기' : '달력으로 보기';
  if (st.body) drawLive('programs');
}
const loadPrograms = () => loadLive('programs', { top: $('#programsOffice').value });

/* 관심 직무 맞춤 교육과정 (채용·취업지원 '관심 직무 맞춤 추천'의 교육과정 탭). 즐겨찾기한 직무마다 국민내일배움카드 훈련과정을 골라 준다.
   ① 직무 → 직무 분야 (data/job_groups.json): 추천에서 저장한 것은 그 분야, 직무 이름이 분야의 jobs 에 있으면 그 분야,
      없으면 이름에 분야 낱말(jobKeywords·trainKeywords·hints·분야 이름)이 가장 많이 들어 있는 분야
   ② 분야의 NCS 직무 분류 코드(ncs)로 고용24 훈련과정을 불러온다: 수원시 + 경기, 두 달 안에 시작하는 과정
   ③ 과정 점수 = 관련도 + 가산점
      관련도: NCS 분야 일치 3점 (중분류 이하까지 맞으면 +1), 제목에 직무 이름·분야 낱말이 있으면 1개당 2점 (최대 3개)
      가산점: 수원 2점 · 경기 1점, 30일 안에 시작 1점, 만족도 90점 이상 0.5점
   ④ 직무마다 점수 높은 3개를 근거(왜 추천했는지)와 함께 보여준다 */
const REC_MAX_FAV = 5, REC_PER_FAV = 3;
const REC_STOP = new Set(['및', '기타', '종사자', '전문가', '사무원', '기술자', '시험원', '관리자', '서비스원', '조작원', '설치', '수리원']);
const recCache = {};   // NCS 코드 → 과정 목록 Promise (한 번 불러오면 다시 쓰기)
// 아래 낱말 세기로는 틀리게 묶이는 진출 지도 이름 → 분야 id (null = 맞는 분야 없음: '연결된 직무 분야를 찾지 못했습니다' 안내가 나온다)
const FAV_GROUP = { '건설·채굴 연구개발직 및 공학 기술직': 'build', '돌봄 서비스직(간병·육아)': 'care', '돌봄 서비스 종사자': 'care',
  '경호·보안 종사자': null, '경찰·소방·교도직': null, '경찰관, 소방관 및 교도관': null, '인문·사회과학 연구직': null, '인문·사회과학 연구원': null,
  '미용·예식 서비스직': null, '미용 서비스원': null, '결혼·장례 등 예식 서비스원': null, '청소 및 기타 개인서비스직': null, '청소·방역 및 가사 서비스원': null,
  '운송장비 조립원': null, '운송장비 정비원': null };
function groupForFav(f) {
  if (f.kind === 'recommend') return GROUPS.find(g => g.id === f.group);
  if (f.kind === 'case' && CASE_GROUP[f.name]) return GROUPS.find(g => g.id === CASE_GROUP[f.name]);   // 가상 사례 직무는 분야가 정해져 있다
  const exact = GROUPS.find(g => g.jobs.includes(f.name));
  if (exact) return exact;
  if (own(FAV_GROUP, f.name)) return GROUPS.find(g => g.id === FAV_GROUP[f.name]) || null;
  let best = null, bestN = 0;
  GROUPS.forEach(g => {
    const n = [...(g.jobKeywords || []), ...(g.trainKeywords || []), ...g.hints, ...g.name.split('·')].filter(w => w.length > 1 && f.name.includes(w)).length;
    if (n > bestN) { best = g; bestN = n }
  });
  return best;
}
const nameWords = name => name.split(/[\s·,()/]+/).filter(w => w.length > 1 && !REC_STOP.has(w));
const recPool = ncs => recCache[ncs] = recCache[ncs] || Promise.allSettled(
  [{ area1: '41', area2: '41110' }, { area1: '41', area2: '' }].map(a => fetchWork24('training', { ...a, q: '', ncs }).then(b => b.items))
).then(parts => {
  if (parts.every(p => p.status === 'rejected')) throw parts[0].reason;   // 모두 실패: 오류 표시와 '다시 시도'
  if (parts.some(p => p.status === 'rejected')) delete recCache[ncs];    // 일부만 받음: 이번엔 쓰되 다음에 다시 부른다
  return parts.flatMap(p => p.value || []);
}).catch(e => { delete recCache[ncs]; throw e });
function scoreCourse(x, g, words) {
  const why = [], code = x.ncs || '', title = x.title.toLowerCase();
  const hit = (g.ncs || []).filter(([c]) => code.startsWith(c)).sort((a, b) => b[0].length - a[0].length)[0];
  if (!hit) return null;
  let rel = 3 + (hit[0].length >= 4 ? 1 : 0);
  why.push(`NCS ${hit[1]} 분야`);
  const found = [...new Set([...words, ...(g.trainKeywords || [])])].filter(w => title.includes(w.toLowerCase()));
  const kws = found.filter(w => !found.some(o => o !== w && o.includes(w))).slice(0, 3);   // '개발자'가 있으면 '개발'은 따로 세지 않는다
  rel += kws.length * 2; kws.forEach(w => why.push(`'${w}' 포함`));
  const reason = `${g.name} 분야와 같은 NCS ${hit[1]} 과정입니다.${kws.length ? ` 과정 이름에 ${kws.map(w => `'${w}'`).join(', ')}이(가) 들어 있습니다.` : ''}`;
  let bonus = 0;
  if ((x.areaCd || '').startsWith('4111')) { bonus += 2; why.push('수원') } else if ((x.areaCd || '').startsWith('41')) { bonus += 1; why.push('경기') }
  if (x.start && (new Date(x.start) - Date.now()) / 864e5 <= 30) { bonus += 1; why.push('한 달 안에 시작') }
  if (x.score >= 90) { bonus += .5; why.push(`만족도 ${x.score}점`) }
  return { x, rel, total: rel + bonus, why, reason };
}
/* 관심 직무 맞춤 추천 (채용·취업지원 맨 위). 저장한 관심 직무로 세 가지를 고르고 추천 이유를 붙인다.
   공고: jobMatcher (직무 이름 3점 + 업무 내용 1점) / 교육과정: 위 scoreCourse (직무마다 3개) / 교내 프로그램: programMatcher (이름에 직무·분야 낱말)
   계산 결과(recState)는 요약 지표, '나의 취업 준비' 숫자도 함께 쓴다. 추천 이유에는 실제로 일치한 근거만 적는다 */
const recState = { tab: 'jobs', seq: 0, jobs: null, training: null, programs: null, err: {} };
async function trainingRecs(favs) {
  const plans = favs.map(f => ({ f, g: groupForFav(f) }));
  const codes = [...new Set(plans.flatMap(p => p.g ? (p.g.ncs || []).map(c => c[0]) : []))];
  const pools = Object.fromEntries(await Promise.all(codes.map(async c => [c, await recPool(c)])));
  const today = todayKST();
  return plans.map(({ f, g }) => {
    if (!g) return { f, g, top: [] };
    const words = nameWords(f.name), seen = new Set();
    const top = (g.ncs || []).flatMap(([c]) => pools[c] || [])
      .filter(x => x.start > today).sort((a, b) => a.start.localeCompare(b.start))
      .filter(x => !seen.has(x.title + x.institution) && seen.add(x.title + x.institution))   // 같은 과정의 다른 회차는 가장 빠른 것만
      .map(x => scoreCourse(x, g, words)).filter(Boolean)
      .sort((a, b) => b.total - a.total || a.x.start.localeCompare(b.x.start)).slice(0, REC_PER_FAV);
    return { f, g, top };
  });
}
// 교내 프로그램: 이름에 관심 직무의 이름 낱말·분야 낱말이 있으면 (흔한 낱말 제외)
function programMatcher() {
  const plans = saved.map(f => ({ f, words: [...new Set([...nameWords(f.name), ...groupWords(groupForFav(f))])].filter(w => w.length >= 2 && !PROGRAM_STOP.has(w)) }));
  return x => {
    let best = null;
    plans.forEach(({ f, words }) => {
      let hit = words.filter(w => hasWord(x.title, w));
      hit = hit.filter(w => !hit.some(o => o !== w && o.includes(w)));
      if (hit.length && (!best || hit.length > best.words.length)) best = { fav: f.name, words: hit };
    });
    return best;
  };
}
const quoteList = ws => ws.map(w => `'${esc(w)}'`).join(', ');
const jobReason = m => `관심 직무 '${esc(m.fav)}'와 관련된 공고입니다.${m.inTitle.length ? ` 직무 이름에 ${quoteList(m.inTitle)}` : ''}${m.inTitle.length && m.inBody.length ? ',' : ''}${m.inBody.length ? ` 업무 내용·응시자격에 ${quoteList(m.inBody.slice(0, 4))}` : ''}이(가) 있습니다.`;
function renderRecs() {
  const seq = ++recState.seq, favs = saved.slice(0, REC_MAX_FAV), has = saved.length > 0;
  $('#recTabs').hidden = !has;
  $('#recSaved').innerHTML = has
    ? `<span class="lbl">저장한 관심 직무</span><div class="rec-saved-list">${saved.map(f => `<button type="button" class="chip-btn" data-open-favorite="${esc(f.id)}">${icon('star')}${esc(f.name)}</button>`).join('')}<a class="text-button" href="#my">관리하기${icon('arrow')}</a></div>`
    : `<div class="rec-empty">${icon('info')}<p>관심 있는 직무를 저장하면 나에게 맞는 채용공고와 교육과정을 추천받을 수 있어요.</p><button type="button" class="btn solid" data-go-view="guide" data-go-target="#groupPanel">관심 직무 찾기${icon('arrow')}</button></div>`;
  ['#recJobs', '#recList', '#recPrograms'].forEach(id => $(id).innerHTML = '');
  Object.assign(recState, { jobs: null, training: null, programs: null, err: {} });
  if (!has) { drawRecTabs(); updateSummary(); renderMyRecs(); return }
  $('#recJobs').innerHTML = loadingBox('관심 직무에 맞는 공고를 고르는 중…');
  $('#recList').innerHTML = loadingBox('관심 직무에 맞는 교육과정을 고르는 중…');
  $('#recPrograms').innerHTML = loadingBox('관심 직무에 맞는 교내 프로그램을 고르는 중…');
  drawRecTabs();
  const done = () => { if (seq === recState.seq) { drawRecTabs(); updateSummary(); renderMyRecs() } };
  careerOnce().then(({ items }) => {
    if (seq !== recState.seq) return;
    const matched = matchesFor(items);
    recState.jobs = items.map(x => ({ x, m: matched.get(x) })).filter(r => r.m).sort((a, b) => b.m.score - a.m.score || dkey(a.x.deadline, a.x.deadlineNote).localeCompare(dkey(b.x.deadline, b.x.deadlineNote)));
    const top = recState.jobs.slice(0, 5);
    $('#recJobs').innerHTML = top.length
      ? top.map(r => jobRow(r, jobReason(r.m))).join('') + (recState.jobs.length > top.length ? `<button type="button" class="more" data-jobs-tab="fav">맞춤 공고 ${recState.jobs.length}개 모두 보기</button>` : '')
      : `<p class="status-box">저장한 관심 직무와 관련된 마감 전 공고가 지금은 없습니다. <button type="button" class="text-button" data-jobs-tab="">전체 채용공고 보기${icon('arrow')}</button></p>`;
  }).catch(() => { recState.err.jobs = true; $('#recJobs').innerHTML = errorBox('채용공고를 불러오지 못해 맞춤 공고를 고르지 못했습니다.', 'recs') }).finally(done);
  campusOnce().then(({ items }) => {
    if (seq !== recState.seq) return;
    const match = programMatcher();
    recState.programs = items.map(x => ({ x, m: match(x) })).filter(r => r.m);
    $('#recPrograms').innerHTML = recState.programs.length
      ? recState.programs.map(({ x, m }) => campusRow(x, `관심 직무 '${esc(m.fav)}'와 관련된 낱말 ${quoteList(m.words)}이(가) 프로그램 이름에 있습니다.`)).join('')
      : `<p class="status-box">저장한 관심 직무와 이름이 직접 관련된 교내 프로그램은 지금 없습니다. 서류·면접 등 모든 학생 대상 프로그램은 <button type="button" class="text-button" data-scroll="#campusPanel">교내 취업 프로그램 전체 보기${icon('arrow')}</button></p>`;
  }).catch(() => { recState.err.programs = true; $('#recPrograms').innerHTML = errorBox('교내 프로그램을 불러오지 못했습니다.', 'recs') }).finally(done);
  trainingRecs(favs).then(plans => {
    if (seq !== recState.seq) return;
    const uniq = new Set(); plans.forEach(p => p.top.forEach(t => uniq.add(t.x.title + '|' + t.x.institution)));
    recState.training = [...uniq];
    $('#recList').innerHTML = `<p class="note rec-src">국민내일배움카드 훈련과정 · 수원·경기에서 두 달 안에 시작 · <span class="chip w24" data-w24-chip>고용24</span></p>` + plans.map(({ f, g, top }) => {
      const head = `<h3><span class="rec-star">${icon('star')}</span>${esc(f.name)}${g ? `<small>${esc(g.name)} 분야 · NCS ${(g.ncs || []).map(c => esc(c[1])).join(', ')}</small>` : ''}</h3>`;
      if (!g) return `<section class="rec-fav">${head}<p class="note">이 직무와 연결된 직무 분야를 찾지 못했습니다. 아래 훈련과정 검색에서 직접 찾아보세요.</p></section>`;
      const cards = top.map(({ x, rel, why, reason }) => {
        const level = rel >= 8 ? 3 : rel >= 5 ? 2 : 1;   // 관련도 3~10점 → ● 1~3개
        return `<article class="rec-card"><div class="rec-top"><span class="rec-level" title="관련도 ${rel}점">관련도 <b>${'●'.repeat(level)}${'○'.repeat(3 - level)}</b></span><span>${md(x.start)} 시작</span></div>`
          + `<h4>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</h4>`
          + `<p>${esc(x.institution)}${x.address ? ' · ' + esc(x.address) : ''}</p>`
          + `<p class="rec-reason">${icon('check')}<span>관심 직무 '${esc(f.name)}': ${esc(reason)}</span></p>`
          + `<div class="rec-why">${why.map(w => `<span>${esc(w)}</span>`).join('')}</div></article>`;
      }).join('');
      return `<section class="rec-fav">${head}${cards ? `<div class="rec-grid">${cards}</div>` : '<p class="note">두 달 안에 수원·경기에서 시작하는 관련 과정이 없습니다. 아래 훈련과정 검색에서 다른 지역을 찾아보세요.</p>'}</section>`;
    }).join('') + (saved.length > REC_MAX_FAV ? `<p class="note">관심 직무가 많아 최근 저장한 ${REC_MAX_FAV}개 직무만 교육과정을 골랐습니다.</p>` : '');
    if (w24Source.training) setWork24Mode('training', w24Source.training.mode, w24Source.training.updated);
  }).catch(() => { recState.err.training = true; $('#recList').innerHTML = errorBox('고용24 교육과정을 불러오지 못했습니다.', 'recs') }).finally(done);
}
function drawRecTabs() {
  const n = k => recState.err[k] ? '!' : recState[k] == null ? '…' : recState[k].length;
  $('#recNJobs').textContent = n('jobs'); $('#recNTraining').textContent = n('training'); $('#recNPrograms').textContent = n('programs');
  const map = { jobs: '#recJobs', training: '#recList', programs: '#recPrograms' };
  document.querySelectorAll('#recTabs [data-rectab]').forEach(b => b.setAttribute('aria-selected', b.dataset.rectab === recState.tab));
  Object.entries(map).forEach(([k, id]) => $(id).hidden = !saved.length || k !== recState.tab);
}
const setRecTab = tab => { recState.tab = tab; drawRecTabs() };
// 훈련과정 직무 분야: 분야의 NCS 코드가 여러 개면 코드마다 불러와 합친다 (관심 직무 맞춤 과정과 같은 코드, job_groups.json ncs)
async function fetchTrainingGroup(params) {
  const g = GROUPS.find(x => x.id === params.group), codes = (g && g.ncs || []).map(c => c[0]);
  const parts = await Promise.all(codes.map(ncs => fetchWork24('training', { area1: params.area1, area2: params.area2, q: params.q, ncs })));
  const seen = new Set(), items = parts.flatMap(b => b.items).filter(x => { const k = x.title + '|' + x.institution + '|' + x.start; return !seen.has(k) && seen.add(k) })
    .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  return { items, total: parts.reduce((a, b) => a + (b.total || b.items.length), 0), partial: parts.some(b => b.partial) };
}
function trainingFilterState() {
  const a1 = $('#trainingArea1'), a2 = $('#trainingArea2'), gr = $('#trainingGroup'), q = $('#trainingQuery').value.trim();
  const name = sel => sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
  const d1 = sidoOf(DEFAULT_AREA1) ? DEFAULT_AREA1 : '', d2 = d1 ? DEFAULT_AREA2 : '';   // 지역 목록(work24_areas.json)을 못 받았으면 '전국'이 기본
  const changed = a1.value !== d1 || a2.value !== d2 || gr.value || q;
  $('#trainingFilterState').innerHTML = `<span>조건: <strong>${esc(a2.value ? name(a2) : name(a1))}</strong>${gr.value ? ` · 분야 <strong>${esc(name(gr))}</strong>` : ''}${q ? ` · 검색어 <strong>'${esc(q)}'</strong>` : ''}</span>`
    + (changed ? `<button type="button" class="text-button" id="trainingReset">${icon('reset')}초기화${d1 ? ' (경기 수원시)' : ''}</button>` : '');
}
const loadTraining = () => { trainingFilterState(); linksContext(); return loadLive('training', { area1: $('#trainingArea1').value, area2: $('#trainingArea2').value, q: $('#trainingQuery').value.trim(), group: $('#trainingGroup').value }) };
/* 수원대 채용정보 (채용·취업지원 화면). 수원대 진로취업 포털 '채용정보 > 학교제공채용정보'의 마감 전 공고.
   ① 실시간 목록: 서버 함수 api/career.py 가 학교 포털 목록 화면을 읽는다 (Vercel 3시간 캐시)
   ② 상세(직무·업종·근무형태·지역·급여): data/career.json. backend/build_career.py 가 공고마다 한 번만 받아 둔다
      (상세 화면을 열면 학교 포털 조회수가 오르므로 실시간으로는 열지 않는다)
   ①에 ②를 공고 열쇠(key)로 붙인다. 새 공고는 ②를 다시 만들기 전까지 회사·제목·마감일만 보인다. ①이 안 되면 ②만 쓴다.
   '내 관심 직무': 즐겨찾기 직무 → 직무 분야(groupForFav) → 직무 이름 낱말 + 분야 낱말(jobKeywords·trainKeywords).
   낱말이 공고의 직무 이름에 있으면 3점, 수행업무·응시자격에 있으면 1점, JOB_MATCH_MIN 점 이상을 점수 순으로.
   공고 4개 중 1개 넘게 나오는 흔한 낱말(예: 관리)은 직무 이름에 있을 때만 센다. */
const JOBS_SHOW = 8, JOB_MATCH_MIN = 4;
const JOB_STOP = new Set([...REC_STOP, '운영', '관리', '지원', '업무', '담당', '일반', '사원', '서비스']);   // 직무 이름에서 빼는 흔한 낱말
const PROGRAM_STOP = new Set([...JOB_STOP, '교육', '상담', '과정', '특강', '실무']);   // 교내 프로그램 이름에는 어디에나 붙는 낱말 (programMatcher 만 쓴다)
const CAREER_HOME = 'https://career.suwon.ac.kr/';
const CAREER_DETAIL = ['jobs', 'moreJobs', 'industry', 'size', 'area', 'workType', 'pay', 'deadlineNote', 'text'];   // ②에서 붙이는 칸 (api/career.py DETAIL_KEYS)
const jobBoard = { tab: '', all: false, items: null };   // 거르기 상태 (tab: '' 전체 · rec 추천채용 · fav 내 관심 직무)
const careerUrl = u => typeof u === 'string' && u.startsWith(CAREER_HOME) ? u : CAREER_HOME;
/* 실시간(서버 함수)과 미리 받아 둔 자료를 함께 부른다. 받아 둔 자료가 있으면 실시간은 LIVE_WAIT 만 기다리고 받아 둔 것부터 보여준다
   (서버 캐시가 비었을 때 학교 포털이 10~30초 걸려 홈·목록이 그동안 '불러오는 중'이던 것). 늦게 온 실시간 응답은 later 로 넘겨 화면을 바꾼다.
   돌려주는 값: { live, snap, later }. live·snap 은 { items: [...] } 또는 null, later 는 늦는 실시간 응답(실패하면 null)의 Promise 또는 null */
const LIVE_WAIT = 2500;
async function liveOrSnap(liveUrl, snapUrl, limit) {
  const ok = b => b && Array.isArray(b.items) ? b : null, PENDING = {};
  const waited = new Promise(r => setTimeout(r, LIVE_WAIT, PENDING));
  const snapP = getJSON(snapUrl).then(ok, () => null);
  const liveP = (async () => {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), limit);
    try { const r = await fetch(liveUrl, { signal: ctl.signal }), body = await r.json().catch(() => null); return r.ok ? ok(body) : null }
    catch (e) { return null } finally { clearTimeout(timer) }
  })();
  const snap = await snapP, live = snap ? await Promise.race([liveP, waited]) : await liveP;
  return live === PENDING ? { live: null, snap, later: liveP } : { live, snap, later: null };
}
// ①(없으면 ②) 목록에 ②의 상세를 붙이고 마감이 지난 공고를 뺀다
function mergeCareer(live, s) {
  const snapItems = s ? s.items : [], list = (live || s).items, known = Object.fromEntries(snapItems.map(x => [x.key, x]));
  // 포털에서 공고가 고쳐지면 등록일이 바뀌어 열쇠(등록일|회사|제목)도 바뀐다. 회사|제목이 ①·②에 하나씩뿐이고 ②의 옛 열쇠가 ①에 없으면 같은 공고로 보고 상세를 붙인다
  const ct = x => x.company + '|' + x.title, n = {}, liveKeys = new Set(list.map(x => x.key));
  [...snapItems, ...(live ? live.items : [])].forEach(x => n[ct(x)] = (n[ct(x)] || 0) + 1);
  const byCT = Object.fromEntries(snapItems.map(x => [ct(x), x]));
  const moved = x => { const d = live && n[ct(x)] === 2 ? byCT[ct(x)] : null; return d && !liveKeys.has(d.key) ? d : null };
  const items = list
    .map(x => { const d = known[x.key] || moved(x); return d ? { ...x, ...Object.fromEntries(CAREER_DETAIL.filter(k => k in d && (k !== 'deadlineNote' || d.deadline === x.deadline)).map(k => [k, d[k]])) } : x })
    .filter(x => !isPast(x.deadline, x.deadlineNote));   // 미리 받은 자료는 시간이 지나면 마감된 공고가 섞이고, 학교 목록도 오늘 마감 공고는 마감 시각이 지나도 남아 있으므로
  return { items, mode: live ? 'live' : 'snapshot', updated: (live || s).updated };
}
async function fetchCareer() {
  const { live, snap, later } = await liveOrSnap(API_ENDPOINTS.career, DATA_FILES.career, 30000);   // 학교 서버가 느려 처음 부를 때 10초쯤 걸린다
  if (!live && !snap) throw Error('실시간 목록과 미리 받아 둔 자료를 모두 불러오지 못함');
  const got = mergeCareer(live, snap);
  if (later) got.later = later.then(b => b && mergeCareer(b, snap));
  return got;
}
const setCareerMode = (mode, updated) => sourceChip('[data-career-chip]', '진로취업 포털', mode, updated);
async function loadJobs() {
  $('#jobsList').innerHTML = loadingBox('수원대 진로취업 포털에서 불러오는 중… (학교 서버가 느려 10초쯤 걸릴 수 있습니다)');
  let got;
  try { got = await careerOnce() } catch (e) {
    jobBoard.items = null; jobsErr = true; updateSummary();   // 다시 불러오다 실패하면 예전 목록·개수를 남기지 않는다
    $('#jobsCount').innerHTML = $('#jobsFilter').innerHTML = $('#jobsFilterState').innerHTML = ''; $('#jobsMore').hidden = true;
    $('#jobsList').innerHTML = errorBox(`채용공고를 불러오지 못했습니다. 잠시 후 다시 시도하거나 <a href="${CAREER_HOME}" target="_blank" rel="noopener">수원대 진로취업 포털</a>에서 직접 확인해 주세요.`, 'jobs');
    return;
  }
  showJobs(got);
  if (recState.err.jobs) renderRecs();                 // '다시 시도'로 살아났으면 같은 자료를 쓰는 맞춤 추천·홈도 살린다
  if ($('#homeJobs [data-retry]')) renderHomeNow();
}
// 받은 목록을 화면에: 처음 열 때, 다시 불러올 때, 실시간 목록이 늦게 왔을 때. 고른 고용형태·지역은 새 목록에 있으면 그대로 둔다
function showJobs(got) {
  jobBoard.items = got.items; jobsErr = false;
  careerSrc = got.mode === 'live' ? `실시간 · ${+got.updated.slice(5, 7)}월 ${+got.updated.slice(8, 10)}일 ${got.updated.slice(11, 16)} 갱신` : `${+got.updated.slice(5, 7)}월 ${+got.updated.slice(8, 10)}일 받아 둔 자료`;
  setCareerMode(got.mode, got.updated);
  updateSummary();
  const count = key => { const n = {}; got.items.forEach(x => key(x).forEach(k => n[k] = (n[k] || 0) + 1)); return Object.entries(n).sort((a, b) => b[1] - a[1]) };
  const keepType = $('#jobsType').value, keepArea = $('#jobsArea').value;
  $('#jobsType').innerHTML = opts([['', '전체'], ...count(x => (x.workType || '').split('·').filter(Boolean)).map(([k, n]) => [k, `${k} (${n})`])], keepType);
  $('#jobsArea').innerHTML = opts([['', '전체'], ...count(x => x.area ? [x.area.split(' ')[0]] : []).map(([k, n]) => [k, `${k} (${n})`])], keepArea);
  drawJobs();
}
const groupWords = g => g ? [...(g.jobKeywords || []), ...(g.trainKeywords || [])] : [];
// 관심 직무(즐겨찾기) 맞추기. 같은 방식으로 '직무 분야' 거르기도 한다 (makeMatcher 에 분야 낱말만 넘김)
const jobMatcher = items => makeMatcher(items, saved.map(f => ({ f, words: [...new Set([...nameWords(f.name).filter(w => !JOB_STOP.has(w)), ...groupWords(groupForFav(f))])].filter(w => w.length >= 2) })));
// 공고마다 맞춘 결과는 공고 목록이나 관심 직무가 바뀔 때만 다시 계산한다 (검색 칸 글자·칩·별을 누를 때마다 전체를 다시 세지 않게). saved 는 바뀔 때마다 새 배열이다
let matchMemo = { items: null, saved: null, map: null };
const matchesFor = items => {
  if (matchMemo.items !== items || matchMemo.saved !== saved) { const m = jobMatcher(items); matchMemo = { items, saved, map: new Map(items.map(x => [x, m(x)])) } }
  return matchMemo.map;
};
const groupMatcher = (items, g) => makeMatcher(items, [{ f: { name: g.name }, words: [...new Set(groupWords(g))].filter(w => w.length >= 2) }]);
function makeMatcher(items, plans) {
  if (!plans.length) return () => null;
  const bodies = items.filter(x => x.text || (x.jobs || []).length).map(x => ((x.jobs || []).join(' ') + ' ' + (x.text || '')).toLowerCase());
  const generic = new Set([...new Set(plans.flatMap(p => p.words))].filter(w => bodies.filter(b => hasWord(b, w)).length > bodies.length / 4));
  return x => {
    const title = (x.jobs || []).join(' ').toLowerCase(), body = title + ' ' + (x.text || '').toLowerCase();
    if (!body.trim()) return null;   // 상세를 아직 받지 않은 새 공고
    let best = null;
    plans.forEach(({ f, words }) => {
      let inTitle = words.filter(w => hasWord(title, w));
      inTitle = inTitle.filter(w => !inTitle.some(o => o !== w && o.includes(w)));   // '개발자'가 있으면 '개발'은 따로 세지 않는다
      const inBody = words.filter(w => !generic.has(w) && !inTitle.some(o => o.includes(w) || w.includes(o)) && hasWord(body, w));
      const score = 3 * inTitle.length + inBody.length;
      if (score >= JOB_MATCH_MIN && (!best || score > best.score)) best = { score, fav: f.name, words: [...inTitle, ...inBody], inTitle, inBody };
    });
    return best;
  };
}
const ddays = d => Math.round((new Date(d + 'T00:00:00+09:00') - new Date(todayKST() + 'T00:00:00+09:00')) / 864e5);
const jobTitle = x => (x.jobs || []).length ? x.jobs.join(' · ') + (x.moreJobs ? ` 외 ${x.moreJobs}개` : '') : x.title;
function jobRow({ x, m }, reason) {
  const left = x.deadline ? ddays(x.deadline) : null;
  const when = x.deadline
    ? `${left < 0 ? '<b class="dday past">마감</b>' : `<b class="dday${left <= 3 ? ' soon' : ''}">${left === 0 ? 'D-DAY' : 'D-' + left}</b>`}<span>${md(x.deadline)}${x.deadlineNote ? ' ' + esc(x.deadlineNote) : ''}</span><span>마감</span>`
    : `<b class="dday">상시</b><span>${esc(x.deadlineNote || '채용시까지')}</span>`;
  const title = jobTitle(x);
  const facts = [x.workType, x.area, x.size, x.pay].filter(Boolean).map(esc).join(' · ');
  return `<article class="live-item job-item">${postStar(jobPost(x))}<div class="live-when">${when}</div><div>`
    + `<h3><a href="${esc(careerUrl(x.url))}" target="_blank" rel="noopener">${esc(title)}</a>${x.recommend ? ' <span class="chip job-rec">추천채용</span>' : ''}</h3>`
    + `<p class="job-co">${esc(x.company)}${x.industry ? ' · ' + esc(x.industry) : ''}</p>${facts ? `<p>${facts}</p>` : ''}`
    + (reason ? `<p class="rec-reason">${icon('check')}<span>${reason}</span></p>`
      : m ? `<div class="rec-why job-why"><span class="fav">${icon('star')} ${esc(m.fav)}</span>${m.words.slice(0, 4).map(w => `<span>${esc(w)}</span>`).join('')}</div>` : '')
    + '</div></article>';
}
function drawJobs() {
  if (!jobBoard.items) return;
  const type = $('#jobsType').value, area = $('#jobsArea').value, qRaw = $('#jobsQuery').value.trim(), terms = qRaw.toLowerCase().split(/\s+/).filter(Boolean);
  const gid = $('#jobsGroup').value, grp = GROUPS.find(g => g.id === gid), inGroup = grp ? groupMatcher(jobBoard.items, grp) : null;
  const matched = matchesFor(jobBoard.items);
  const rows = jobBoard.items.filter(x => (!type || (x.workType || '').split('·').includes(type)) && (!area || (x.area || '').startsWith(area)) && (!inGroup || inGroup(x))
    && terms.every(t => [x.company, x.title, ...(x.jobs || []), x.industry, x.area, x.workType, x.size, x.text].join(' ').toLowerCase().includes(t)))
    .map(x => ({ x, m: matched.get(x) }));
  // 적용 중인 조건과 초기화
  const name = sel => sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.replace(/\s*\(\d+\)$/, '') : '';
  const on = [grp && `분야 <strong>${esc(grp.name)}</strong>`, type && `고용형태 <strong>${esc(type)}</strong>`, area && `지역 <strong>${esc(name($('#jobsArea')))}</strong>`, qRaw && `검색어 <strong>'${esc(qRaw)}'</strong>`].filter(Boolean);
  $('#jobsFilterState').innerHTML = on.length ? `<span>적용 중: ${on.join(' · ')}</span><button type="button" class="text-button" id="jobsReset">${icon('reset')}초기화</button>` : '';
  const soon7 = x => x.deadline && ddays(x.deadline) >= 0 && ddays(x.deadline) <= 7;   // 마감일 없는 공고는 빼고 센다
  const n = { '': rows.length, rec: rows.filter(r => r.x.recommend).length, fav: rows.filter(r => r.m).length, soon: rows.filter(r => soon7(r.x)).length, saved: rows.filter(r => isPostSaved(jobPost(r.x).id)).length };
  $('#jobsFilter').innerHTML = [['', '전체'], ['rec', '추천채용'], ['fav', '내 관심 직무'], ['soon', '7일 이내 마감'], ['saved', '저장한 공고']]
    .map(([k, label]) => `<button type="button" data-tab="${k}" aria-pressed="${jobBoard.tab === k}">${label} ${n[k]}</button>`).join('');
  const fav = jobBoard.tab === 'fav', byDeadline = (a, b) => dkey(a.x.deadline, a.x.deadlineNote).localeCompare(dkey(b.x.deadline, b.x.deadlineNote));
  $('#jobsSort').disabled = fav;   // 관심 직무는 관련도 순
  const shown = rows.filter(r => jobBoard.tab === 'rec' ? r.x.recommend : fav ? r.m : jobBoard.tab === 'soon' ? soon7(r.x) : jobBoard.tab === 'saved' ? isPostSaved(jobPost(r.x).id) : true)
    .sort(fav ? (a, b) => b.m.score - a.m.score || byDeadline(a, b) : $('#jobsSort').value === 'new' ? (a, b) => b.x.posted.localeCompare(a.x.posted) : byDeadline);
  const tabName = { rec: '추천채용', fav: '내 관심 직무', soon: '7일 이내 마감', saved: '저장한 공고' }[jobBoard.tab];
  const empty = on.length   // 검색·거르기 때문에 없으면 그 사실을 먼저 알린다
    ? `조건에 맞는 공고가 없습니다${tabName ? ` ('${tabName}' 보기)` : ''}. 조건을 줄이거나 <button type="button" class="text-button" data-jobs-reset>${icon('reset')}초기화</button>해 보세요.${grp ? ' 분야 거르기는 공고의 직무 이름·업무 내용에 분야 낱말이 있는지로 판단합니다.' : ''}`
    : fav && !saved.length
    ? '아직 즐겨찾기한 직무가 없습니다. <a href="#paths">진출 지도</a>나 <a href="#guide">직무 가이드</a>에서 관심 직무 옆 별 버튼을 누르면, 관련된 공고를 골라 드립니다.'
    : fav ? '즐겨찾기한 직무와 관련된 공고가 지금은 없습니다. 전체 공고를 살펴보거나 검색해 보세요.'
    : jobBoard.tab === 'soon' ? '7일 안에 마감되는 공고가 없습니다. 마감일이 적히지 않은 공고(채용시까지 등)는 이 목록에서 빠집니다.'
    : jobBoard.tab === 'saved' ? '저장한 공고가 없습니다. 공고 오른쪽 별 버튼을 누르면 저장되고, 나의 취업 준비에 모입니다.'
    : jobBoard.tab === 'rec' ? '지금은 학교 추천채용 공고가 없습니다. 전체 공고를 살펴보세요.'
    : '마감 전 공고가 없습니다. 수원대 진로취업 포털에서 새 공고를 확인해 주세요.';
  $('#jobsList').innerHTML = (jobBoard.all ? shown : shown.slice(0, JOBS_SHOW)).map(r => jobRow(r)).join('') || (fav && !saved.length ? `<div class="rec-empty">${icon('info')}<p>${empty}</p></div>` : `<p class="status-box">${empty}</p>`);
  const more = $('#jobsMore');
  more.hidden = shown.length <= JOBS_SHOW;
  more.textContent = jobBoard.all ? '접기' : `전체 ${shown.length}개 보기`;
  const fresh = rows.filter(r => !(r.x.jobs || []).length && !r.x.text).length;
  $('#jobsCount').innerHTML = shown.length ? `${fav ? '관심 직무 관련 공고' : jobBoard.tab === 'saved' ? '저장한 공고' : jobBoard.tab === 'soon' ? '7일 이내 마감 공고' : '마감 전 공고'} <strong>${shown.length}개</strong> · ${fav ? '관련도 순' : $('#jobsSort').value === 'new' ? '최근 등록 순' : '마감이 가까운 순'}`
    + (fresh ? ` · 새로 올라온 ${fresh}개는 회사·마감일만 표시` : '') : '';
}
/* 수원대 교내 취업 프로그램: 진로취업 포털 '진로취업 비교과프로그램' 중 신청 중인 것 (신청 마감이 가까운 순).
   ① 실시간 api/career.py?kind=programs ② 안 되면 data/career_programs.json (backend/build_career.py 가 함께 만든다) */
const CAMPUS_SHOW = 6;
const campus = { all: false, items: null };
let careerP = null, campusP = null;   // 홈과 채용·취업지원 화면이 같은 결과를 나눠 쓴다
// 한 번 받은 결과를 나눠 쓴다. 받아 둔 자료를 먼저 돌려준 경우(got.later)에는 실시간 목록이 오면 그것으로 바꾸고 화면을 다시 그린다
const shareOnce = (get, set, fetcher, apply) => () => {
  if (get()) return get();
  const p = fetcher().then(got => {
    const run = (g, late) => { try { apply(g, late) } catch (e) { console.error(e) } };   // 화면 갱신 오류가 불러오기 실패로 번지지 않게
    if (got.later) got.later.then(fresh => { if (fresh && get() === p) { set(Promise.resolve(fresh)); run(fresh, true) } });
    run(got, false);
    return got;
  }).catch(e => { if (get() === p) set(null); throw e });
  set(p);
  return p;
};
const careerOnce = shareOnce(() => careerP, p => careerP = p, fetchCareer, (got, late) => {
  syncSavedPosts(got.items.map(jobPost));   // 저장한 공고의 마감일·주소를 새 목록에 맞춘다
  if (!late) return;
  if (jobBoard.items) showJobs(got);
  renderHomeNow(); if (recState.seq) renderRecs();
});
async function fetchCampus() {
  const { live, snap, later } = await liveOrSnap(API_ENDPOINTS.career + '?kind=programs', DATA_FILES.campus, 20000);
  if (!live && !snap) throw Error('실시간 목록과 미리 받아 둔 자료를 모두 불러오지 못함');
  const pack = (body, mode) => { const today = todayKST(); return { items: body.items.filter(x => !x.applyTo || x.applyTo >= today), mode, updated: body.updated } };
  const got = live ? pack(live, 'live') : pack(snap, 'snapshot');
  if (later) got.later = later.then(b => b && pack(b, 'live'));
  return got;
}
const campusOnce = shareOnce(() => campusP, p => campusP = p, fetchCampus, (got, late) => {
  if (!late) return;
  if (campus.items) showCampus(got);
  renderHomeNow(); if (recState.seq) renderRecs();
});
const ddayLabel = d => { const n = ddays(d); return n < 0 ? '<b class="dday past">마감</b>' : `<b class="dday${n <= 3 ? ' soon' : ''}">${n === 0 ? 'D-DAY' : 'D-' + n}</b>` };
function campusRow(x, reason) {
  const today = todayKST();
  const period = x.from && x.to >= x.from && x.to >= today ? `참여 ${md(x.from)} ~ ${md(x.to)}` : '참여 일정은 안내에서 확인';   // 포털 자료에 참여 기간이 비었거나 지난 날짜로 적힌 경우가 있다
  return `<article class="live-item job-item">${postStar(programPost(x))}<div class="live-when">${x.applyTo ? `${ddayLabel(x.applyTo)}<span>${md(x.applyTo)}</span><span>신청 마감</span>` : '<b class="dday">상시</b>'}</div><div>`
    + `<h3><a href="${esc(careerUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.skill ? ` <span class="chip info">${esc(x.skill)}</span>` : ''}</h3>`
    + `<p class="job-co">${esc(x.dept)}</p><p>대상: ${esc(x.target)}</p><p>${period}</p>`
    + (reason ? `<p class="rec-reason">${icon('check')}<span>${reason}</span></p>` : '') + '</div></article>';
}
async function loadCampus() {
  $('#campusList').innerHTML = loadingBox('수원대 진로취업 포털에서 불러오는 중…');
  let got;
  try { got = await campusOnce() } catch (e) {
    campus.items = null; campusErr = true; updateSummary();
    $('#campusCount').innerHTML = ''; $('#campusMore').hidden = true;
    $('#campusList').innerHTML = errorBox(`프로그램을 불러오지 못했습니다. 잠시 후 다시 시도하거나 <a href="${CAREER_HOME}" target="_blank" rel="noopener">수원대 진로취업 포털</a>에서 직접 확인해 주세요.`, 'campus');
    return;
  }
  showCampus(got);
  if (recState.err.programs) renderRecs();
  if ($('#homePrograms [data-retry]')) renderHomeNow();
}
function showCampus(got) {
  campus.items = got.items; campusErr = false;
  campusSrc = got.mode === 'live' ? '실시간' : `${+got.updated.slice(5, 7)}월 ${+got.updated.slice(8, 10)}일 받아 둔 자료`;
  sourceChip('[data-campus-chip]', '진로취업 포털', got.mode, got.updated);
  updateSummary();
  drawCampus();
}
function drawCampus() {
  if (!campus.items) return;   // 불러오는 중이거나 실패한 상태
  const items = campus.items, more = $('#campusMore');
  $('#campusList').innerHTML = (campus.all ? items : items.slice(0, CAMPUS_SHOW)).map(x => campusRow(x)).join('')
    || '<p class="note">지금 신청할 수 있는 프로그램이 없습니다. 진로취업 포털의 비교과 프로그램 일정을 확인해 주세요.</p>';
  $('#campusCount').innerHTML = items.length ? `신청 중인 프로그램 <strong>${items.length}개</strong> · 신청 마감이 가까운 순` : '';
  more.hidden = items.length <= CAMPUS_SHOW;
  more.textContent = campus.all ? '접기' : `전체 ${items.length}개 보기`;
}
// 홈 '지금 지원·신청할 수 있어요': 마감이 가까운 채용공고·교내 프로그램 4개씩
function renderHomeNow() {
  const row = (url, dday, title, sub) => `<a class="now-item" href="${esc(careerUrl(url))}" target="_blank" rel="noopener"><span class="now-dday">${dday}</span><span class="now-body"><strong>${title}</strong><small>${sub}</small></span></a>`;
  const fail = errorBox('불러오지 못했습니다.', 'home');
  $('#homeJobs').innerHTML = $('#homePrograms').innerHTML = loadingBox('불러오는 중…');
  careerOnce().then(({ items }) => {
    const top = items.filter(x => x.deadline).sort((a, b) => dkey(a.deadline, a.deadlineNote).localeCompare(dkey(b.deadline, b.deadlineNote)) || b.recommend - a.recommend).slice(0, 4);
    $('#homeJobs').innerHTML = top.map(x => row(x.url, ddayLabel(x.deadline),
      esc((x.jobs || []).length ? x.jobs[0] : x.title) + (x.recommend ? ' <span class="chip job-rec">추천채용</span>' : ''),
      `${esc(x.company)} · ${md(x.deadline)}${/^\d\d:\d\d$/.test(x.deadlineNote || '') ? ' ' + x.deadlineNote : ''} 마감`)).join('') || '<p class="note">마감 전 공고가 없습니다.</p>';
  }).catch(() => $('#homeJobs').innerHTML = fail);
  campusOnce().then(({ items }) => {
    $('#homePrograms').innerHTML = items.slice(0, 4).map(x => row(x.url, x.applyTo ? ddayLabel(x.applyTo) : '<b class="dday">상시</b>',
      esc(x.title), `${esc(x.dept)}${x.applyTo ? ` · ${md(x.applyTo)} 신청 마감` : ''}`)).join('') || '<p class="note">지금 신청할 수 있는 프로그램이 없습니다.</p>';
  }).catch(() => $('#homePrograms').innerHTML = fail);
}
/* 저장한 채용공고·프로그램 (나의 취업 준비의 마감 일정): 채용공고·교내 프로그램 옆 ☆로 저장 (이 브라우저 localStorage).
   관심 직무 즐겨찾기(saved)와는 따로 둔다 (그쪽은 맞춤 과정·공고 추천에 쓰이므로).
   항목: { id, kind: 'job'|'program', title, org, deadline: 'YYYY-MM-DD' 또는 '', note: 마감 시각 등, url } */
const POST_KEY = 'sunbae-eodiga.saved-posts.v1';
// 교내 프로그램 저장 열쇠: 포털의 프로그램 ID 는 받을 때마다 바뀌므로 제목·부서·신청 마감일로 만든다 (아래 savedPosts 가 바로 쓰므로 먼저 둔다)
const programId = (title, dept, applyTo) => 'program:' + [title, dept, applyTo || ''].join('|');
const realDay = d => { const t = new Date(d + 'T00:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) === d };   // 달력에 있는 날짜인지 (2026-12-32, 02-30 은 아님)
const readPosts = () => {   // 시작할 때와, 다른 탭이 저장값을 바꿨을 때 (init 의 storage 이벤트)
  try {
    const v = JSON.parse(localStorage.getItem(POST_KEY) || '[]'), seen = new Set();
    return (Array.isArray(v) ? v : []).filter(x => x && isStr(x.id) && isStr(x.title)
        && (!x.deadline || (isStr(x.deadline) && /^\d{4}-\d\d-\d\d$/.test(x.deadline) && realDay(x.deadline))))   // 마감일 형식이 틀리거나 없는 날짜면 버린다 (캘린더 계산이 멈춤)
      .map(x => ({ ...x, deadline: x.deadline || '', org: isStr(x.org) ? x.org : '', note: isStr(x.note) ? x.note : '', url: careerUrl(x.url).replace(/[\r\n]/g, '') }))   // 빠진 칸은 빈 글자로, 주소는 포털 주소만 (.ics 에 그대로 들어간다)
      .map(x => x.kind === 'program' ? { ...x, id: programId(x.title, x.org, x.deadline) } : x)   // 예전(포털 ID) 열쇠 → 바뀌지 않는 열쇠
      .filter(x => !seen.has(x.id) && seen.add(x.id));
  } catch (e) { return [] }
};
let savedPosts = readPosts();
const isPostSaved = id => savedPosts.some(x => x.id === id);
const jobPost = x => ({ id: 'job:' + x.key, kind: 'job', title: jobTitle(x), org: x.company, deadline: x.deadline || '', note: /^\d\d:\d\d$/.test(x.deadlineNote || '') ? x.deadlineNote : '', url: careerUrl(x.url) });
const programPost = x => ({ id: programId(x.title, x.dept, x.applyTo), kind: 'program', title: x.title, org: x.dept, deadline: x.applyTo || '', note: '', url: careerUrl(x.url) });
function postStar(p) {
  const on = isPostSaved(p.id);
  return `<button type="button" class="fav-star post-star" data-save-post="${esc(JSON.stringify(p))}" aria-pressed="${on}" aria-label="${esc(p.title)} ${on ? '저장 해제' : '나의 취업 준비에 저장'}" title="${on ? '저장 해제' : '나의 취업 준비에 저장'}">${icon('star')}</button>`;
}
function setSavedPosts(list, persist = true) {   // persist=false: 다른 탭이 이미 저장한 값을 읽어 온 경우
  savedPosts = list;
  if (persist) store.set(POST_KEY, JSON.stringify(savedPosts));
  document.querySelectorAll('[data-save-post]').forEach(b => {   // 화면에 보이는 ☆ 모두 새로
    let p; try { p = JSON.parse(b.dataset.savePost) } catch { return }
    const on = isPostSaved(p.id);
    b.setAttribute('aria-pressed', on);
    b.title = on ? '저장 해제' : '나의 취업 준비에 저장'; b.setAttribute('aria-label', p.title + (on ? ' 저장 해제' : ' 나의 취업 준비에 저장'));
  });
  renderPostBoard();
  if (jobBoard.items) drawJobs();   // '☆ 저장한 공고' 개수·목록
}
// 저장한 공고는 저장할 때의 마감일·마감 시각·주소 사본을 갖고 있다. 새 목록에 같은 공고가 있으면 그 값으로 맞춘다 (목록에서 빠진 공고는 그대로 둔다)
function syncSavedPosts(fresh) {
  const by = Object.fromEntries(fresh.map(p => [p.id, p])), seen = new Set();
  // 예전 버전이 등록 당일 공고에 붙인 열쇠 'job:TODAY|회사|제목' → 지금 목록의 'job:등록일|회사|제목' (마감일까지 같은 공고일 때만)
  const renamed = p => { if (!p.id.startsWith('job:TODAY|')) return p; const f = fresh.find(f => f.id.slice(14) === p.id.slice(9) && f.deadline === p.deadline); return f ? { ...p, id: f.id } : p };
  const next = savedPosts.map(renamed).filter(p => !seen.has(p.id) && seen.add(p.id)).map(p => { const f = own(by, p.id) ? by[p.id] : null; return f && (f.deadline !== p.deadline || f.note !== p.note || f.url !== p.url) ? { ...p, deadline: f.deadline, note: f.note, url: f.url } : p });
  if (next.length !== savedPosts.length || next.some((p, i) => p !== savedPosts[i])) setSavedPosts(next);
}
function toggleSavedPost(p) {
  const on = isPostSaved(p.id);
  setSavedPosts(on ? savedPosts.filter(x => x.id !== p.id) : [p, ...savedPosts]);
  toast(on ? '저장을 해제했습니다' : `나의 취업 준비에 저장했습니다${p.deadline ? ` (${md(p.deadline)} 마감)` : ' (마감일 미확인)'}`, on ? null : ['마감 일정 보기', 'my', '#myDeadlinePanel']);
}
// 캘린더: 구글 캘린더 일정 만들기 주소, 여러 개를 한 번에 넣는 .ics 파일 (하루짜리 일정 + 하루 전 알림)
const ymd = d => d.replace(/-/g, '');
const nextDay = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) };
const postSummary = p => `[${p.kind === 'program' ? '신청 마감' : '마감'}${p.note ? ' ' + p.note : ''}] ${p.title}`;
const gcalUrl = p => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: postSummary(p), dates: `${ymd(p.deadline)}/${ymd(nextDay(p.deadline))}`, details: `${p.org}\n${p.url}\n(선배 어디가에서 저장)` });
function downloadIcs(list) {
  const icsText = s => String(s).replace(/\\/g, '\\\\').replace(/[;,]/g, m => '\\' + m).replace(/\r?\n/g, '\\n');
  const fold = line => {   // 한 줄이 75바이트를 넘으면 접는다 (RFC 5545). 한글은 3바이트
    const out = []; let cur = '', bytes = 0;
    for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0 } cur += ch; bytes += b }
    out.push(cur); return out.join('\r\n ');
  };
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//sunbae-eodiga//KO', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:선배 어디가 마감일'];
  list.forEach(p => lines.push('BEGIN:VEVENT', `UID:${encodeURIComponent(p.id)}@sunbae-eodiga`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(p.deadline)}`, `DTEND;VALUE=DATE:${ymd(nextDay(p.deadline))}`, `SUMMARY:${icsText(postSummary(p))}`,
    `DESCRIPTION:${icsText(`${p.org}\n${p.url}`)}`, `URL:${p.url}`,
    'BEGIN:VALARM', 'TRIGGER:-PT15H',   /* 종일 일정은 마감일 0시 기준이라 -15시간 = 전날 오전 9시 ('-P1D' 는 전날 0시) */ 'ACTION:DISPLAY', `DESCRIPTION:${icsText('내일 마감: ' + p.title)}`, 'END:VALARM', 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
  a.href = url; a.download = '선배어디가_마감일.ics';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4e4);   // 내려받기 확인 창을 띄우는 브라우저도 있어 넉넉히 둔 뒤 지운다
}
// 저장한 채용공고·프로그램 (나의 취업 준비): 모집 중 / 마감일 미확인 / 마감됨, 그리고 '다가오는 마감 일정'
const byDeadline = (a, b) => dkey(a.deadline, a.note).localeCompare(dkey(b.deadline, b.note));
function postRow(p) {
  const past = isPast(p.deadline, p.note);
  const when = !p.deadline ? '<b class="dday unknown">미확인</b>' : past ? '<b class="dday past">마감</b>' : ddayLabel(p.deadline);
  const dl = !p.deadline ? '마감일 미확인' : `${md(p.deadline)}${p.note ? ' ' + esc(p.note) : ''} ${p.kind === 'program' ? '신청 ' : ''}마감`;
  return `<div class="now-item post-item${past ? ' past' : ''}"><span class="now-dday">${when}</span>`
    + `<span class="now-body"><a href="${esc(careerUrl(p.url))}" target="_blank" rel="noopener"><strong>${esc(p.title)}</strong></a>`
    + `<small>${p.kind === 'program' ? '교내 프로그램' : '채용공고'} · ${esc(p.org)} · ${dl}</small></span>`
    + `<span class="post-acts"><a class="text-button" href="${esc(careerUrl(p.url))}" target="_blank" rel="noopener">원문${icon('external')}</a>`
    + `${p.deadline && !past ? `<a class="text-button" href="${esc(gcalUrl(p))}" target="_blank" rel="noopener">${icon('calendar')}구글 캘린더</a>` : ''}`
    + `<button type="button" class="fav-star" data-unsave-post="${esc(p.id)}" aria-pressed="true" aria-label="${esc(p.title)} 저장 해제" title="저장 해제">${icon('star')}</button></span></div>`;
}
let postBoardPast = 0;   // 마지막으로 그릴 때 '마감됨' 개수 (init 의 dropClosed 가 달라졌는지 본다)
function renderPostBoard() {
  const open = savedPosts.filter(p => p.deadline && !isPast(p.deadline, p.note)).sort(byDeadline);
  const unknown = savedPosts.filter(p => !p.deadline);
  const past = savedPosts.filter(p => isPast(p.deadline, p.note)).sort((a, b) => byDeadline(b, a));
  postBoardPast = past.length;
  const group = (title, list, note) => list.length ? `<h3 class="post-group">${title} <small>${list.length}</small></h3>${note ? `<p class="note">${note}</p>` : ''}<div class="now-list">${list.map(postRow).join('')}</div>` : '';
  $('#postCount').textContent = savedPosts.length ? savedPosts.length + '개' : '';
  $('#postBoard').innerHTML = savedPosts.length
    ? group('모집 중', open) + group('마감일 미확인', unknown, '원문에서 마감일을 확인하세요.') + group('마감됨', past, '마감일이 지난 정보입니다. 필요 없으면 지워 주세요.')
    : `<p class="saved-empty">저장한 공고·프로그램이 없습니다. 채용·취업지원의 수원대 채용공고나 교내 프로그램 오른쪽 별 버튼을 누르면 여기에 모입니다. <button type="button" class="text-button" data-go-view="links" data-go-target="#jobsPanel">채용공고 보러 가기${icon('arrow')}</button></p>`;
  $('#myDeadlines').innerHTML = open.length
    ? `<ol class="deadline-list">${open.slice(0, 6).map(p => `<li>${ddayLabel(p.deadline)}<span class="dl-date">${md(p.deadline)}${p.note ? ' ' + esc(p.note) : ''}</span>`
      + `<span class="dl-title"><a href="${esc(careerUrl(p.url))}" target="_blank" rel="noopener">${esc(p.title)}</a><small>${p.kind === 'program' ? '교내 프로그램' : '채용공고'} · ${esc(p.org)}</small></span>`
      + `<a class="text-button" href="${esc(gcalUrl(p))}" target="_blank" rel="noopener">${icon('calendar')}구글 캘린더</a></li>`).join('')}</ol>`
      + (open.length > 6 ? `<p class="note">외 ${open.length - 6}개는 아래 '저장한 채용공고·프로그램'에서 볼 수 있습니다.</p>` : '')
    : `<p class="saved-empty">다가오는 마감 일정이 없습니다.${unknown.length ? ` 마감일이 확인되지 않은 저장 항목 ${unknown.length}개는 아래 목록에 있습니다.` : ''} <button type="button" class="text-button" data-go-view="links" data-go-target="#jobsPanel">채용공고 보러 가기${icon('arrow')}</button></p>`;
  $('#postIcs').hidden = !open.length;
  $('#postClear').hidden = !past.length;
  updateHeaderCount(); renderHomeMy();
}
// 나의 취업 준비 화면: 맞춤 추천 숫자 (채용·취업지원 맨 위와 같은 계산 recState)
function renderMyRecs() {
  const v = (k, unit) => !saved.length ? '—' : recState.err[k] ? '불러오지 못함' : recState[k] == null ? '…' : recState[k].length + unit;
  $('#myNJobs').textContent = v('jobs', '건'); $('#myNTraining').textContent = v('training', '개'); $('#myNPrograms').textContent = v('programs', '개');
  document.querySelectorAll('[data-myrec]').forEach(b => b.title = saved.length ? '채용·취업지원의 맞춤 추천으로 이동' : '관심 직무를 먼저 저장하세요');
}
function renderMy() { renderSaved(); renderMyRecs(); renderPostBoard() }
// 홈 '나의 취업 준비' 요약: 저장한 수와 가까운 마감 3개
function renderHomeMy() {
  const el = $('#homeMyBody'); if (!el) return;
  const open = savedPosts.filter(p => p.deadline && !isPast(p.deadline, p.note)).sort(byDeadline);
  if (!saved.length && !savedPosts.length) {
    el.innerHTML = `<p class="saved-empty">관심 직무나 공고를 저장하면 여기에서 다가오는 마감과 맞춤 추천을 한눈에 볼 수 있어요. <button type="button" class="text-button" data-go-view="guide" data-go-target="#groupPanel">관심 직무 찾기${icon('arrow')}</button></p>`;
    return;
  }
  el.innerHTML = `<p class="home-my-counts"><span>관심 직무 <b>${saved.length}</b>개</span><span>저장한 공고·프로그램 <b>${savedPosts.length}</b>개</span><span>모집 중 <b>${open.length}</b>개</span></p>`
    + (open.length ? `<div class="now-list">${open.slice(0, 3).map(p => `<a class="now-item" href="#my"><span class="now-dday">${ddayLabel(p.deadline)}</span><span class="now-body"><strong>${esc(p.title)}</strong><small>${esc(p.org)} · ${md(p.deadline)}${p.note ? ' ' + esc(p.note) : ''} ${p.kind === 'program' ? '신청 ' : ''}마감</small></span></a>`).join('')}</div>` : '<p class="note">다가오는 마감 일정이 없습니다.</p>');
}
// 채용·취업지원 요약 지표: 실제로 불러온 자료로만 계산 (못 불러오면 그렇게 표시)
let jobsErr = false, campusErr = false, careerSrc = '', campusSrc = '';
function updateSummary() {
  const set = (id, v, note) => { $(id).textContent = v; $(id + 'Note').textContent = note };
  const items = jobBoard.items;
  if (items) {
    const soon = items.filter(x => x.deadline && ddays(x.deadline) >= 0 && ddays(x.deadline) <= 7).length;
    set('#sumAll', `${items.length}건`, `현재 불러온 공고 기준 · ${careerSrc}`);
    set('#sumSoon', `${soon}건`, '마감일이 있는 공고 중 오늘~7일 뒤 (마감일 없는 공고 제외)');
  } else if (jobsErr) { set('#sumAll', '—', '불러오지 못했습니다'); set('#sumSoon', '—', '불러오지 못했습니다') }
  if (campus.items) set('#sumCampus', `${campus.items.length}개`, `진로취업 포털 '진행중' 기준 · ${campusSrc}`);
  else if (campusErr) set('#sumCampus', '—', '불러오지 못했습니다');
  if (!saved.length) set('#sumFav', '—', '관심 직무를 저장하면 계산돼요 (누르면 직무 찾기)');
  else if (recState.err.jobs) set('#sumFav', '—', '불러오지 못했습니다');
  else if (recState.jobs) set('#sumFav', `${recState.jobs.length}건`, `저장한 관심 직무 ${saved.length}개 기준`);
  else set('#sumFav', '…', '고르는 중');
}
/* 나의 취업 준비 현황 (직무 가이드 ④, 준비 로드맵 아래): 학점·토익·자격증을 고른 분야의 가상 예시(renderRoadmap 과 같은 사례)와 나란히 놓는다.
   '상위 N%' = 선배 중 나보다 높은 사람의 비율 (같은 값은 절반으로 셈). 입력값은 이 브라우저에만 저장 */
const SPEC_KEY = 'sunbae-eodiga.spec.v1';
let spec = (() => {   // 저장값 모양이 틀려도(예전 버전·손으로 고친 값) 화면이 멈추지 않게 칸마다 다시 맞춘다
  try {
    const v = JSON.parse(localStorage.getItem(SPEC_KEY) || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const str = k => typeof v[k] === 'string' || typeof v[k] === 'number' ? String(v[k]) : '';
    return { gpa: str('gpa'), toeic: str('toeic'), other: str('other'), certs: Array.isArray(v.certs) ? v.certs.filter(c => typeof c === 'string') : [] };
  } catch (e) { return {} }
})();
const certList = r => !r.certs || r.certs === '없음' ? [] : String(r.certs).split(',').map(c => c.trim()).filter(Boolean);
// 내가 적은 '그 밖의 자격증': 쉼표(또는 、 /)로 나눈다
const splitCerts = s => String(s || '').split(/[,，、/]/).map(c => c.trim()).filter(Boolean);
// 자격증 이름 비교용 열쇠: 띄어쓰기·대소문자·괄호·가운뎃점 무시, 흔한 줄임말은 가상 예시 자료의 이름으로
// (예: '컴퓨터활용능력 2급' = '컴활2급' = '컴활 2급', '정처기' = '정보처리기사', 'sqld' = 'SQLD')
const CERT_ALIAS = [[/컴퓨터활용능력/g, '컴활'], [/한국사능력검정(시험)?/g, '한국사'], [/^정처기$/, '정보처리기사'], [/^정처산기$/, '정보처리산업기사'], [/^사조사/, '사회조사분석사']];
const certKey = c => CERT_ALIAS.reduce((s, [re, to]) => s.replace(re, to), String(c).toLowerCase().replace(/[\s()·.\-]/g, ''));
// 나의 취업 준비 현황 (직무 가이드 ④, 옛 '내 스펙 진단'): 내 학점·토익·자격증을 고른 분야의 가상 예시와 나란히 놓는다.
// 학점·토익은 이 분야 가상 예시 중 상위 몇 %인지(가상 예시 안의 위치, 실제 경쟁력 아님)와 중앙값, 자격증은 예시에서 많이 보유한 것 중 몇 개인지 보여준다
function renderSpecCheck() {
  const g = GROUPS.find(x => x.id === state.group) || GROUPS[0];
  const R = SIM.filter(r => CASE_GROUP[r.job] === g.id), n = R.length;
  $('#specGroupName').textContent = g.name;
  if (!n) { $('#specCerts').innerHTML = ''; $('#specResult').innerHTML = '<p class="status-box">이 분야로 연결된 가상 예시가 없습니다.</p>'; return }
  const top = countTop(R.flatMap(certList), 6), mineCerts = new Set([...(spec.certs || []), ...splitCerts(spec.other)].map(certKey));
  const has = c => mineCerts.has(certKey(c)), certAvg = R.reduce((a, r) => a + certList(r).length, 0) / n;
  const extra = (spec.certs || []).filter(c => !top.some(([t]) => certKey(t) === certKey(c)));   // 다른 분야에서 체크한 것: 여기서도 보이고 뺄 수 있게 ('내 자격증 N개'에 세어지므로)
  $('#specCerts').innerHTML = [...top.map(([c]) => c), ...extra].map(c => `<button type="button" data-spec-cert="${esc(c)}" aria-pressed="${has(c)}">${icon('check')}${esc(c)}</button>`).join('');
  const gpas = R.map(r => r.gpa).filter(v => typeof v === 'number'), toeics = R.map(r => r.toeic).filter(v => typeof v === 'number');
  const gpa = parseFloat(spec.gpa), toeic = parseInt(spec.toeic, 10);
  const okGpa = isFinite(gpa) && gpa > 0 && gpa <= 4.5, okToeic = isFinite(toeic) && toeic >= 10 && toeic <= 990;
  // 입력했는데 범위를 벗어나면 칸 아래에 안내 (비워 두면 비교만 안 한다)
  const check = (id, bad, msg) => { if (bad) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid'); $(id + 'Error').hidden = !bad; $(id + 'Error').textContent = bad ? msg : '' };
  check('#specGpa', String(spec.gpa || '').trim() !== '' && !okGpa, '학점은 0보다 크고 4.5 이하인 숫자로 적어 주세요 (예: 3.6).');
  check('#specToeic', String(spec.toeic || '').trim() !== '' && !okToeic, '토익은 10~990 사이 점수로 적어 주세요. 점수가 없으면 비워 두세요.');
  const have = top.filter(([c]) => has(c)), miss = top.filter(([c]) => !has(c));
  const mg = median(gpas), mt = toeics.length ? Math.round(median(toeics)) : null;
  // 가상 예시의 토익은 실제보다 높게 만들어져 있어, 실제 통계(진출 지도의 취업자 스펙, stats.json toeic)를 나란히 적는다
  const realT = TOEIC['중앙값'] && TOEIC['3분위값'] ? ` · 실제 통계 중앙값 ${TOEIC['중앙값'][1]}점(상위 25% ${TOEIC['3분위값'][1]}점)` : '';
  // 상위 %: 이 분야 가상 예시 중 내 값보다 높은 예시 비율 (같은 값은 절반만 센다). 가상 예시 안의 위치일 뿐이다
  const topShare = (vals, mine) => { const hi = vals.filter(v => v > mine).length, eq = vals.filter(v => v === mine).length; return Math.max(1, Math.round((hi + eq / 2) / vals.length * 100)) };
  const rank = (vals, mine, label) => `${label} ${vals.length}건 중${mine > Math.max(...vals) ? ' 가장 높음' : mine < Math.min(...vals) ? ' 가장 낮음' : ''}`;
  $('#specResult').innerHTML = '<div class="kpis spec-kpis" id="specCheckKpis"></div>';
  kpis($('#specCheckKpis'), [
    okGpa && gpas.length ? [`내 학점 ${gpa.toFixed(2)}`, `상위 <span class="hl">${topShare(gpas, gpa)}%</span>`, `${rank(gpas, gpa, '이 분야 가상 예시')} · 중앙값 ${mg.toFixed(2)}`]
      : ['내 학점', '—', '학점을 넣으면 이 분야 가상 예시 중 상위 몇 %인지 보여드려요'],
    okToeic && toeics.length ? [`내 토익 ${toeic}점`, `상위 <span class="hl">${topShare(toeics, toeic)}%</span>`, `${rank(toeics, toeic, '점수가 있는 가상 예시')} · 중앙값 ${mt}점${realT}`]
      : ['내 토익', '—', !toeics.length ? '이 분야 예시에는 토익 점수가 없습니다' : `토익을 넣으면 상위 몇 %인지 보여드려요 · 가상 예시 중앙값 ${mt}점${realT}`],
    ['내 자격증', `${mineCerts.size}개`, `가상 예시에서 많이 보유한 ${top.length}개 중 ${have.length}개 · 이 분야 예시 평균 ${certAvg.toFixed(1)}개`],
  ]);
  const tips = [];
  if (miss.length) tips.push(`가상 예시에서 많이 보유한 자격증 중 아직 체크하지 않은 것: ${miss.slice(0, 2).map(([c]) => `<b>${esc(c)}</b>`).join(', ')}`);
  if (!okToeic && toeics.length / n >= .5) tips.push(`이 분야 가상 예시는 토익 점수가 있는 경우가 많습니다 (중앙값 <b>${mt}점</b>).`);
  tips.push('준비 로드맵의 활동·포트폴리오 예시와 실제 채용공고의 응시자격도 함께 확인해 보세요.');
  $('#specResult').insertAdjacentHTML('beforeend', `<ul class="spec-tips">${tips.map(t => `<li>${t}</li>`).join('')}</ul>`);
  $('#specResult').insertAdjacentHTML('beforeend', '<p class="note">상위 %는 시연용 가상 졸업생 예시 안에서의 위치입니다. 실제 지원자 중 순위나 채용 기준, 개인의 취업 가능성을 뜻하지 않습니다.</p>');
}
function saveSpec() {
  spec = { ...spec, gpa: $('#specGpa').value, toeic: $('#specToeic').value, other: $('#specOther').value };
  store.set(SPEC_KEY, JSON.stringify(spec));
  renderSpecCheck();
}
/* 흐름 이어가기: 직무 가이드에서 고른 분야로 채용·취업지원의 공고(직무 분야)와 훈련과정(NCS)을 거른다 */
function fillGroupSelects() {
  $('#jobsGroup').innerHTML = opts([['', '전체'], ...GROUPS.map(g => [g.id, g.name])], '');
  $('#trainingGroup').innerHTML = opts([['', '전체'], ...GROUPS.map(g => [g.id, `${g.name} (${(g.ncs || []).map(c => c[1]).join('·')})`])], '');
}
function linksContext() {
  const gj = $('#jobsGroup').value, gt = $('#trainingGroup').value, name = id => esc((GROUPS.find(x => x.id === id) || {}).name || '');
  const bar = $('#linksContext');
  bar.hidden = !gj && !gt;
  const what = gj && gt && gj !== gt ? `채용공고는 <b>${name(gj)}</b>, 훈련과정은 <b>${name(gt)}</b> 분야로`
    : `<b>${name(gj || gt)}</b> 분야로 ${gj && gt ? '채용공고와 훈련과정을' : gj ? '채용공고를' : '훈련과정을'}`;
  if (gj || gt) bar.innerHTML = `${icon('info')}<span>${what} 거르고 있습니다.</span><button type="button" class="text-button" id="linksContextClear">${icon('reset')}전체 보기로</button>`;
}
function clearJobFilters() {   // 채용공고 거르기(분야·고용형태·지역·검색어)를 모두 푼다. 탭은 부르는 쪽이 정한다
  ['#jobsType', '#jobsArea', '#jobsGroup', '#jobsQuery'].forEach(id => $(id).value = '');
  jobBoard.all = false; linksContext();
}
function goLinksWithGroup() {
  const gid = (GROUPS.find(x => x.id === state.group) || GROUPS[0]).id;
  $('#jobsGroup').value = gid; $('#trainingGroup').value = gid;
  jobBoard.tab = ''; jobBoard.all = false;
  const started = liveStarted;
  navigateTo('links', '#jobsPanel');
  if (started) { drawJobs(); loadTraining() }   // 처음 여는 경우는 route 가 불러오면서 위 값을 쓴다
  linksContext();
}

function searchSaramin() {   // 수원대 공고 밖에서 더 찾고 싶을 때. 검색 칸의 낱말로 사람인 검색
  const q = $('#jobsQuery').value.trim();
  window.open(q ? 'https://www.saramin.co.kr/zf_user/search?searchword=' + encodeURIComponent(q) : 'https://www.saramin.co.kr/', '_blank', 'noopener');
}

/* ── 6. 이동(라우팅): 주소의 #home, #dept … 에 맞는 화면만 보인다 ─ */
const VIEWS = ['home', 'paths', 'about', 'dept', 'guide', 'links', 'my'];
let pendingScroll = null;   // 다른 화면으로 옮긴 뒤 스크롤할 대상
function route() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h) } catch (e) { /* '#%' 처럼 깨진 주소: 그대로 두면 아래에서 홈으로 */ }
  const v = VIEWS.includes(h) ? h : 'home';
  if (h && !VIEWS.includes(h)) {   // 잘못된 주소. 데모 안내 팝업이 떠 있으면 알림이 그 뒤에 가려지므로 팝업을 닫은 뒤 알린다
    history.replaceState(null, '', '#home');
    const say = () => toast('요청한 화면을 찾을 수 없어 홈으로 이동했습니다.'), dlg = $('#demoPopup');
    if (dlg && dlg.open) dlg.addEventListener('close', say, { once: true }); else say();
  }
  VIEWS.forEach(x => $('#v-' + x).hidden = x !== v);
  if (v !== 'about') $('#aboutBody iframe')?.remove();   // 홍보영상을 튼 채 다른 화면으로 가면 소리가 계속 나므로 지운다 (돌아오면 renderAbout 이 다시 그린다)
  if (v === 'links' && !liveStarted) { liveStarted = true; initLive(); if (!recState.seq) renderRecs(); loadJobs(); loadCampus(); linksContext(); }
  if (v === 'my') { if (!recState.seq) renderRecs(); renderMy() }
  if (v === 'about') renderAbout();
  if (v === 'dept') renderDeptCareers();
  hideTip();
  const tab = v === 'about' ? 'dept' : v;   // 학과 소개는 메뉴의 '학과 현황' 탭 안의 화면
  document.querySelectorAll('#tabs a').forEach(a => { if (a.getAttribute('href') === '#' + tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current') });
  if (v === 'my') $('#savedNav').setAttribute('aria-current', 'page'); else $('#savedNav').removeAttribute('aria-current');
}
function scrollToTarget(target) { requestAnimationFrame(() => requestAnimationFrame(() => { const el = $(target); if (el) el.scrollIntoView({ block: 'start' }) })) }
function navigateTo(view, target) {
  if (location.hash !== '#' + view) { pendingScroll = target; location.hash = view; }   // hashchange 에서 처리
  else { route(); scrollToTarget(target); }
}
function onHashChange() {
  route();
  if (pendingScroll) { scrollToTarget(pendingScroll); pendingScroll = null } else window.scrollTo(0, 0);
}

/* ── 7. 시작 ─────────────────────────────────────────────── */
// 키보드 초점 지키기: 버튼을 누르면 그 목록·거르기 버튼·달력을 innerHTML 로 새로 그리는 곳이 많다. 그러면 누른 버튼이 사라져
// 초점이 <body> 로 떨어지고 다음 Tab 이 화면 처음으로 돌아간다. 새로 그린 뒤 같은 버튼(같은 id 나 data-* 값)을 찾아 초점을 돌려주고,
// 버튼이 꺼졌으면(달력의 첫·마지막 달) 같은 줄의 다른 버튼으로 옮긴다
const FOCUS_KEYS = ['g', 'type', 'day', 'tab', 'n', 'specCert', 'savePost', 'unsavePost', 'favorite', 'rec'];
function focusSelector(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  const k = FOCUS_KEYS.find(k => el.dataset[k] != null);
  return k ? `${el.tagName.toLowerCase()}[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(el.dataset[k])}"]` : null;
}
function keepFocus(e) {
  const el = e.target.closest('button, a[href]');
  const sel = el && focusSelector(el);
  if (!sel) return;
  const box = el.parentElement && el.parentElement.closest('[id]');   // 누른 버튼이 있던 칸: 같은 버튼이 다른 칸(맞춤 추천 등)에도 있으므로 여기서 먼저 찾는다
  setTimeout(() => {
    const now = document.activeElement;
    if (now && now !== document.body && now.isConnected && !now.disabled) return;   // 초점이 살아 있거나 다른 곳으로 옮겨 갔으면 그대로 (꺼진 버튼에 남은 초점은 곧 사라지므로 옮긴다)
    const alive = box && box.isConnected, vis = root => [...root.querySelectorAll(sel)].find(b => b.offsetParent !== null);
    const same = el.isConnected ? el : alive ? vis(box) : vis(document);
    const target = same ? (!same.disabled ? same : [...same.parentElement.querySelectorAll('button')].find(b => !b.disabled))
      : (alive && [...box.querySelectorAll('button:not([disabled]), a[href]')].find(b => b.offsetParent !== null)) || vis(document);   // 버튼이 사라졌으면(저장 해제 등) 그 칸의 첫 버튼으로
    if (target && target.offsetParent !== null) target.focus({ preventScroll: true });
  });
}
function bindEvents() {
  document.addEventListener('click', keepFocus, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-favorite]');
    if (b) { toggleSaved(JSON.parse(b.dataset.favorite)); return }
    const sp = e.target.closest('[data-save-post]');
    if (sp) { toggleSavedPost(JSON.parse(sp.dataset.savePost)); return }
    const up = e.target.closest('[data-unsave-post]');
    if (up) { setSavedPosts(savedPosts.filter(x => x.id !== up.dataset.unsavePost)); return }
    const sc = e.target.closest('[data-spec-cert]');
    if (sc) {
      const c = sc.dataset.specCert, k = certKey(c), set = new Set(spec.certs || []), other = splitCerts($('#specOther').value);
      const on = [...set].some(x => certKey(x) === k) || other.some(x => certKey(x) === k);
      if (on) { [...set].forEach(x => certKey(x) === k && set.delete(x)); if (other.some(x => certKey(x) === k)) $('#specOther').value = other.filter(x => certKey(x) !== k).join(', ') }
      else set.add(c);
      spec.certs = [...set]; saveSpec(); return
    }
    const o = e.target.closest('[data-open-favorite]');
    if (o) openSaved(saved.find(x => x.id === o.dataset.openFavorite));
    if (e.target.closest('[data-go-recs]')) navigateTo('links', '#recPanel');
    const go = e.target.closest('[data-go-view]');
    if (go) { e.preventDefault(); navigateTo(go.dataset.goView, go.dataset.goTarget || null); return }
    if (e.target.closest('[data-go-links-group]')) { goLinksWithGroup(); return }
    const sc2 = e.target.closest('[data-scroll]');
    if (sc2) { scrollToTarget(sc2.dataset.scroll); const t = $(sc2.dataset.scroll); if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }) } return }
    const rt = e.target.closest('[data-retry]');
    if (rt) { ({ jobs: loadJobs, campus: loadCampus, programs: loadPrograms, training: loadTraining, home: renderHomeNow, recs: renderRecs, about: renderAbout })[rt.dataset.retry]?.(); return }
    // 요약 지표·맞춤 추천: 누르면 해당 목록으로, 조건에 맞는 거르기 적용
    const sum = e.target.closest('[data-sum]');
    if (sum) { const k = sum.dataset.sum;
      if (k === 'campus') { scrollToTarget('#campusPanel'); return }
      if (k === 'fav' && !saved.length) { navigateTo('guide', '#groupPanel'); return }
      clearJobFilters(); jobBoard.tab = k === 'all' ? '' : k; drawJobs(); scrollToTarget('#jobsPanel'); return }
    const jt = e.target.closest('[data-jobs-tab]');
    if (jt) { clearJobFilters(); jobBoard.tab = jt.dataset.jobsTab; drawJobs(); scrollToTarget('#jobsPanel'); return }
    const rtab = e.target.closest('[data-rectab]');
    if (rtab) { setRecTab(rtab.dataset.rectab); return }
    const mr = e.target.closest('[data-myrec]');
    if (mr) { if (!saved.length) { navigateTo('guide', '#groupPanel'); return } setRecTab(mr.dataset.myrec); navigateTo('links', '#recPanel'); return }
    if (e.target.closest('#jobReset')) { state.jobKey = 'jobS'; state.jobAll = false; $('#jobSearch').value = ''; renderJobs(); return }
    if (e.target.closest('#jobsReset,[data-jobs-reset]')) { clearJobFilters(); jobBoard.tab = ''; drawJobs(); return }
    if (e.target.closest('#trainingReset')) { const d1 = sidoOf(DEFAULT_AREA1) ? DEFAULT_AREA1 : ''; $('#trainingArea1').value = d1; fillArea2(d1 ? DEFAULT_AREA2 : ''); $('#trainingGroup').value = ''; $('#trainingQuery').value = ''; loadTraining(); return }
    if (e.target.closest('#linksContextClear')) { $('#jobsGroup').value = ''; $('#trainingGroup').value = ''; drawJobs(); loadTraining(); return }
    // 터치 화면: 그래프 막대를 누르면 상세 수치 (마우스는 올리기만 해도 보인다)
    const tipTarget = e.target.closest('[data-tip]');
    if (tipTarget && !e.target.closest('button,a')) showTip(tipTarget); else hideTip();
  });
  // 그래프 상세 수치: 마우스를 올리거나 키보드로 갔을 때
  document.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const el = e.target.closest('[data-tip]'); if (el) showTip(el, e.clientX, e.clientY); else hideTip() });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) showTip(el); else hideTip() });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip() });
  // 스크롤: 키보드로 고른 막대면 상세 수치가 따라가고, 마우스로 띄운 것은 닫는다 (다음 마우스 움직임에 다시 뜬다)
  window.addEventListener('scroll', () => { const f = document.activeElement; if (tipEl && !tipEl.hidden && f && f.matches('[data-tip]')) showTip(f); else hideTip() }, { passive: true });
  const caseFilter = () => { caseAll = false; renderCases() };   // 조건을 바꾸면 다시 6건부터
  $('#caseQuery').oninput = caseFilter;
  $('#caseCompany').onchange = caseFilter;
  $('#caseYear').onchange = caseFilter;
  $('#caseReset').onclick = () => { $('#caseQuery').value = ''; $('#caseCompany').value = ''; $('#caseYear').value = ''; caseFilter(); $('#caseQuery').focus() };
  $('#caseMore').onclick = () => { caseAll = !caseAll; renderCases(); if (!caseAll) $('#casePanel').scrollIntoView({ block: 'start' }) };   // 접으면 칸 위로
  $('#homeDept').onchange = e => setDept(e.target.value);   // 고르는 즉시 적용 (버튼을 누르지 않고 아래 카드·메뉴로 가도 고른 학과가 열리게)
  $('#homeGo').onclick = () => { setDept($('#homeDept').value); location.hash = 'dept' };
  $('#recommend').onclick = recommend;
  ['#jobsType', '#jobsArea', '#jobsSort', '#jobsGroup'].forEach(id => $(id).onchange = () => { jobBoard.all = false; drawJobs(); linksContext() });
  $('#trainingGroup').onchange = loadTraining;
  $('#jobsQuery').oninput = () => { jobBoard.all = false; drawJobs() };
  $('#jobsFilter').onclick = e => { const b = e.target.closest('button[data-tab]'); if (b) { jobBoard.tab = b.dataset.tab; jobBoard.all = false; drawJobs() } };
  const foldTo = (open, panel) => { if (!open) $(panel).scrollIntoView({ block: 'start' }) };   // 접으면 칸 위로 (가상 사례 카드와 같게)
  $('#jobsMore').onclick = () => { jobBoard.all = !jobBoard.all; drawJobs(); foldTo(jobBoard.all, '#jobsPanel') };
  $('#campusMore').onclick = () => { campus.all = !campus.all; drawCampus(); foldTo(campus.all, '#campusPanel') };
  $('#postIcs').onclick = () => downloadIcs(savedPosts.filter(p => p.deadline && !isPast(p.deadline, p.note)));
  $('#postClear').onclick = () => setSavedPosts(savedPosts.filter(p => !isPast(p.deadline, p.note)));
  ['#specGpa', '#specToeic', '#specOther'].forEach(id => { $(id).value = spec[id.slice(5).toLowerCase()] || ''; $(id).oninput = saveSpec });
  $('#saraminGo').onclick = searchSaramin;
  $('#programsOffice').onchange = () => { $('#programsCenter').value = ''; loadPrograms() };
  $('#programsCenter').onchange = () => { live.programs.all = false; drawLive('programs') };
  $('#trainingArea1').onchange = () => { fillArea2(); loadTraining() };
  $('#trainingArea2').onchange = loadTraining;
  $('#trainingForm').onsubmit = e => { e.preventDefault(); loadTraining() };
  ['programs', 'training'].forEach(k => $('#' + k + 'More').onclick = () => { live[k].all = !live[k].all; drawLive(k); foldTo(live[k].all, '#' + k + 'Panel') });
  $('#programsView').onclick = () => setProgramsView(live.programs.view === 'cal' ? 'list' : 'cal');
  $('#programsCalGrid').onclick = e => { const b = e.target.closest('button[data-day]'); if (b) { live.programs.day = b.dataset.day; drawLive('programs') } };
  [['#programsCalPrev', -1], ['#programsCalNext', 1]].forEach(([id, n]) => $(id).onclick = () => {
    const st = live.programs; st.month = shiftMonth(st.month, n);
    st.day = st.days.find(k => k.startsWith(st.month)) || st.day;   // 넘긴 달의 첫 프로그램 날을 고른다
    drawLive('programs');
  });
  $('#programsFilter').onclick = e => { const b = e.target.closest('button[data-type]'); if (b) { live.programs.type = b.dataset.type; live.programs.all = false; drawLive('programs') } };
  $('#deptSel').onchange = e => setDept(e.target.value);
  $('#guideDept').onchange = e => setDept(e.target.value);
  $('#aboutDept').onchange = e => setDept(e.target.value);
  $('#jobSeg').querySelectorAll('button').forEach(b => b.onclick = () => { state.jobKey = b.dataset.k; state.jobAll = false; renderJobs() });
  $('#jobSearch').oninput = () => { state.jobAll = false; renderJobs() };
  $('#jobMore').onclick = () => { state.jobAll = !state.jobAll; renderJobs() };
  $('#indMore').onclick = () => { state.indAll = !state.indAll; renderPaths() };
  window.addEventListener('hashchange', onHashChange);
}

// 데모 안내 팝업 (index.html #demoPopup): 자료를 기다리지 않고 바로 띄운다. 닫으면 이 탭(sessionStorage)에서는 다시 안 뜬다
const DEMO_KEY = 'sunbae-eodiga.demo-closed';
function initDemoPopup() {
  const dlg = $('#demoPopup');
  if (!dlg || typeof dlg.showModal !== 'function') { if (dlg) dlg.hidden = true; return }   // <dialog> 를 모르는 옛 브라우저: 안내 글이 페이지 끝에 남지 않게 숨긴다
  let closed = false;
  try { closed = sessionStorage.getItem(DEMO_KEY) === '1' } catch (e) { }
  if (closed) return;
  fillIcons(dlg);
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-demo-close]')) dlg.close() });   // dlg 자체 = 바깥 배경
  dlg.addEventListener('close', () => { try { sessionStorage.setItem(DEMO_KEY, '1') } catch (e) { } });   // Esc 로 닫아도 여기로 온다
  dlg.showModal();
}

async function init() {
  initDemoPopup();
  try {
    await loadData();
  } catch (e) {
    const local = location.protocol === 'file:';
    $('#appStatus').outerHTML = `<div id="appStatus" class="status-box" role="alert">${icon('alert')} 자료를 불러오지 못했습니다. ${local
      ? 'index.html 을 파일로 직접 열면 자료를 읽을 수 없습니다. 터미널에서 python3 backend/server.py 를 실행한 뒤 안내된 주소로 접속하세요.'
      : '인터넷 연결을 확인한 뒤 다시 시도해 주세요.'}<br><button type="button" class="btn" id="appRetry">${icon('reset')}다시 시도</button></div>`;
    $('#appRetry').onclick = () => location.reload();
    return;
  }
  state = { dept: (own(DEPT_ALIAS, store.get(DEPT_KEY)) && DEPT_ALIAS[store.get(DEPT_KEY)]) || store.get(DEPT_KEY) || DEFAULT_DEPT, group: store.get(GROUP_KEY) || DEFAULT_GROUP, jobKey: 'jobS', jobAll: false, indAll: false, hintsAll: '' };
  if (!deptOf(state.dept)) state.dept = deptOf(DEFAULT_DEPT) ? DEFAULT_DEPT : D.depts[0].dept;
  fillDeptSelect($('#deptSel')); fillDeptSelect($('#guideDept')); fillDeptSelect($('#aboutDept'));
  fillIcons(); fillGroupSelects();
  const headerH = () => document.documentElement.style.setProperty('--header-h', $('header').offsetHeight + 'px');
  headerH(); addEventListener('resize', headerH);
  if (window.ResizeObserver) new ResizeObserver(headerH).observe($('header'));   // 글꼴이 늦게 바뀌거나 저장 개수 배지 폭이 달라져 머리글 높이가 바뀔 때도
  bindEvents();
  // 화면 하나가 오류를 내도(깨진 저장값 등) 나머지는 그리고 앱을 연다. 전에는 '자료를 불러오는 중입니다…'에서 멈췄다
  [renderDept, renderPaths, renderGuide, renderSpec, () => fillDeptSelect($('#homeDept')), renderHome, fillStats, renderSaved, renderHomeNow, renderPostBoard]
    .forEach(f => { try { f() } catch (e) { console.error(e) } });
  $('#appStatus').hidden = true;
  route();
  // 학과 소개 자료(73 KB)는 한가할 때 미리 받아 둔다: 취업 현황을 열 때 '졸업 후 진로' 칸이 늦게 끼어들어 아래 내용이 밀리지 않게
  (window.requestIdleCallback || setTimeout)(() => loadDeptIntro().catch(() => { }));
  // 다른 탭에서 저장·해제한 것을 이 탭에도 반영한다 (안 그러면 이 탭에서 별을 누를 때 다른 탭이 저장한 것이 덮여 사라진다)
  window.addEventListener('storage', e => {
    if (e.key === FAV_KEY || e.key === null) { readSaved(); renderSaved(); if (recState.seq) renderRecs(); if (jobBoard.items) drawJobs() }
    if (e.key === POST_KEY || e.key === null) setSavedPosts(readPosts(), false);
  });
  // 열어 둔 탭. 날짜가 바뀌면: 마감이 지난 공고·프로그램이 빠지도록 다시 불러온다 (D-day 도 새로 센다)
  let loadedDay = todayKST();
  const dayChanged = () => {
    loadedDay = todayKST(); careerP = campusP = null;
    renderHomeNow(); renderPostBoard();
    // 고용24 목록: 실시간으로 받은 것은 다시 받고 (어제 기준 '내일부터'라 오늘 시작분이 걸러져 줄어든다), 미리 받아 둔 것은 다시 거르기만
    if (liveStarted) { loadJobs(); loadCampus(); ['programs', 'training'].forEach(k => live[k].body && (w24Source[k] && w24Source[k].mode === 'live' ? (k === 'programs' ? loadPrograms() : loadTraining()) : drawLive(k))) }
    if (w24Source.training && w24Source.training.mode === 'live') Object.keys(recCache).forEach(k => delete recCache[k]);
    if (recState.seq) renderRecs();
  };
  // 같은 날이면: 마감 시각(예: 오늘 12:00)이 지난 공고를 목록·요약·홈·추천에서 뺀다. 달라진 것이 있을 때만 다시 그린다 (초점·펼침 상태를 건드리지 않게)
  const dropClosed = async () => {
    const got = careerP && await careerP.catch(() => null);
    if (got) {
      const open = got.items.filter(x => !isPast(x.deadline, x.deadlineNote));
      if (open.length !== got.items.length) {
        got.items = open;   // careerP 가 돌려주는 같은 객체라 홈·추천도 다음에 그릴 때 이 목록을 쓴다
        if (jobBoard.items) { jobBoard.items = open; drawJobs(); updateSummary() }
        renderHomeNow(); if (recState.seq) renderRecs();
      }
    }
    if (savedPosts.filter(p => isPast(p.deadline, p.note)).length !== postBoardPast) renderPostBoard();
  };
  const tick = () => { if (document.hidden) return; if (todayKST() !== loadedDay) dayChanged(); else dropClosed() };
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, 60e3);
}
init();
