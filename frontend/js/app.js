// 선배 어디가 — 화면 동작
// 구성: 1 설정 · 2 공통 도구 · 3 데이터 불러오기 · 4 즐겨찾기 · 5 화면별 그리기 · 6 이동(라우팅) · 7 시작
// 숫자·목록은 data/*.json 에서 읽는다. 내용을 바꾸려면 저장소의 data/ 원본을 고치고 backend/build_data.py 를 실행한다.
'use strict';

/* ── 1. 설정 ─────────────────────────────────────────────── */
// 외부 연동: API 키를 이 파일에 넣지 말 것 (누구나 볼 수 있음). 서버 쪽 프록시 주소만 적는다.
// 응답 형식: {items:[{title, organization, url, description}]}. 빈 문자열이면 연동하지 않는다.
const API_ENDPOINTS = { work24: '', saramin: '' };
const DATA_FILES = { stats: 'data/stats.json', groups: 'data/job_groups.json', graduates: 'data/graduates.json' };
const PROGRAMS = [
  ['국민취업지원제도', '취업 상담 및 취업지원 서비스 안내'],
  ['국민내일배움카드', '직업훈련 및 역량 개발 지원 안내'],
  ['미래내일 일경험', '청년 일경험 프로그램 안내'],
];
// 학과 취업 형태 막대의 표시 순서와 색 (이름은 stats.json deptColumns 와 같아야 함)
const TYPES = [['4대보험 취업', '--s1'], ['프리랜서', '--s2'], ['1인 창업', '--s3'], ['개인 창작', '--s4'], ['해외 취업', '--s5']];
const FAV_KEY = 'sunbae-eodiga.saved-jobs.v1';
const DEFAULT_DEPT = '컴퓨터SW';
const DEFAULT_GROUP = 'it';

/* ── 2. 공통 도구 ────────────────────────────────────────── */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (x, d = 1) => x == null || !isFinite(x) ? '—' : (x * 100).toFixed(d) + '%';
const fmt = n => n.toLocaleString('ko-KR');
const store = {
  get(k) { try { return localStorage.getItem(k) } catch (e) { return null } },
  set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } },
};

/* ── 3. 데이터 (init 에서 채움) ──────────────────────────── */
let D, GROUPS, SIM;                       // 통계, 직무 분야, 가상 졸업생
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

async function loadData() {
  const get = async url => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url} (HTTP ${r.status})`);
    return r.json();
  };
  const [stats, groups, grads] = await Promise.all([get(DATA_FILES.stats), get(DATA_FILES.groups), get(DATA_FILES.graduates)]);
  D = stats;
  GROUPS = groups.groups;
  SIM = grads.rows.map(r => Object.fromEntries(grads.columns.map((c, i) => [c, r[i]])));

  COL = Object.fromEntries(D.deptColumns.map((n, i) => [n, i]));
  EMP_COLS = D.deptColumns.filter(n => n !== '졸업자' && n !== '취업대상자').map(n => COL[n]);
  schoolY = D.deptYears.map((_, k) => {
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
let canPersist = true;
let saved = [];
try {
  const raw = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
  if (Array.isArray(raw)) saved = raw.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string' && ['job', 'recommend', 'case'].includes(x.kind));
} catch (e) { canPersist = false; }
const actualFav = (name, level = 'jobS') => ({ id: level + ':' + name, name, kind: 'job', level });
const recFav = (name, group) => ({ id: 'rec:' + group + ':' + name, name, kind: 'recommend', group });
const caseFav = r => ({ id: 'case:' + r.dept + ':' + r.job, name: r.job, kind: 'case', dept: r.dept });
const isSaved = id => saved.some(x => x.id === id);

function star(item) {
  const active = isSaved(item.id);
  return `<button type="button" class="fav-star" data-favorite="${esc(JSON.stringify(item))}" aria-pressed="${active}" aria-label="${esc(item.name)} ${active ? '즐겨찾기 해제' : '즐겨찾기 추가'}" title="${active ? '즐겨찾기 해제' : '즐겨찾기 추가'}">${active ? '★' : '☆'}</button>`;
}
function savedLabel(item) {
  if (item.kind === 'case') return item.dept + ' · 가상 취업 사례';
  if (item.kind === 'recommend') return '추천 직무 · ' + (GROUPS.find(g => g.id === item.group)?.name || '직무 가이드');
  return '진출 지도 · ' + ({ jobL: '대분류', jobM: '중분류', jobS: '소분류' }[item.level] || '직무');
}
function renderSaved() {
  const list = items => items.length
    ? items.map(x => `<div class="saved-row"><div class="saved-title"><strong>${esc(x.name)}</strong><small>${esc(savedLabel(x))}</small></div><button type="button" class="text-button" data-open-favorite="${esc(x.id)}">보기</button>${star(x)}</div>`).join('')
    : '<div class="saved-empty">아직 저장한 직무가 없습니다. 진출 지도나 직무 가이드에서 ☆를 눌러보세요.</div>';
  $('#savedCount').textContent = saved.length;
  $('#savedGuideCount').textContent = saved.length + '개 저장';
  $('#savedList').innerHTML = list(saved);
  $('#homeSavedList').innerHTML = list(saved.slice(0, 3));
  $('#savedStorageNote').textContent = canPersist ? '이 브라우저에 저장되며 로그인은 필요하지 않습니다.' : '브라우저 저장소를 사용할 수 없어 현재 페이지에서만 유지됩니다.';
  document.querySelectorAll('[data-favorite]').forEach(b => {
    let x; try { x = JSON.parse(b.dataset.favorite) } catch { return }
    const active = isSaved(x.id);
    b.setAttribute('aria-pressed', active);
    b.setAttribute('aria-label', x.name + (active ? ' 즐겨찾기 해제' : ' 즐겨찾기 추가'));
    b.title = active ? '즐겨찾기 해제' : '즐겨찾기 추가';
    b.textContent = active ? '★' : '☆';
  });
}
function toggleSaved(item) {
  const active = isSaved(item.id);
  saved = active ? saved.filter(x => x.id !== item.id) : [item, ...saved];
  try { localStorage.setItem(FAV_KEY, JSON.stringify(saved)); canPersist = true } catch (e) { canPersist = false; }
  renderSaved();
  $('#savedStatus').textContent = item.name + (active ? ' 즐겨찾기 해제' : ' 즐겨찾기 추가');
}
function openSaved(item) {
  if (!item) return;
  if (item.kind === 'job') {
    state.jobKey = ['jobL', 'jobM', 'jobS'].includes(item.level) ? item.level : 'jobS';
    state.jobAll = false; $('#jobSearch').value = item.name; renderJobs(); navigateTo('paths', '#jobBars');
  } else if (item.kind === 'recommend') {
    if (GROUPS.some(g => g.id === item.group)) { state.group = item.group; store.set('group', state.group); renderGuide(); }
    navigateTo('guide', '#groupChips');
  } else if (item.kind === 'case' && deptOf(item.dept)) {
    setDept(item.dept); $('#caseCompany').value = ''; $('#caseYear').value = ''; $('#caseQuery').value = item.name;
    renderCases(); navigateTo('dept', '#caseCards');
  }
}

/* ── 5. 화면별 그리기 ────────────────────────────────────── */
// 가로 막대그래프. rows = [[이름, 값, 표시문구?], ...]
function bars(el, rows, { max, fmtV, me, avg, click, favorite } = {}) {
  const m = max || Math.max(...rows.map(r => r[1]), 1);
  el.innerHTML = rows.map(([n, v, lab]) => {
    const w = v == null ? 0 : Math.max(0, v / m * 100);
    const name = click ? `<button class="n" data-n="${esc(n)}" title="${esc(n)}">${esc(n)}</button>` : `<span class="n" title="${esc(n)}">${esc(n)}</span>`;
    return `<div class="bar${me === n ? ' me' : ''}${favorite ? ' fav-bar' : ''}">${name}<div class="t"><div class="f" style="width:${w}%"></div>${avg != null ? `<div class="avg" style="left:${avg / m * 100}%"></div>` : ''}</div><span class="v">${lab ?? (fmtV ? fmtV(v) : fmt(v))}</span>${favorite ? star(favorite(n)) : ''}</div>`
  }).join('') || '<p class="note">검색 결과가 없습니다.</p>';
  if (click) el.querySelectorAll('button.n').forEach(b => b.onclick = () => click(b.dataset.n));
}
// 카드 큰 값이 숫자로 시작하면 그 숫자(와 %)만 강조색(.hl)으로 칠한다. 예: 56개 → <span class="hl">56</span>개
const hlNum = v => String(v).replace(/^\d[\d,.]*%?/, m => `<span class="hl">${m}</span>`);
function kpis(el, items) { el.innerHTML = items.map(([k, v, d]) => `<div class="kpi"><div class="k">${k}</div><div class="v">${hlNum(v)}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`).join('') }
function diff(a, b) { if (a == null) return ''; const p = (a - b) * 100; const c = p >= 0 ? 'up' : 'down'; return `학교 평균 ${pct(b)} 대비 <span class="${c}">${p >= 0 ? '+' : ''}${p.toFixed(1)}%p</span>` }

function fillDeptSelect(sel) {
  const cols = [...new Set(D.depts.map(d => d.college))];
  sel.innerHTML = cols.map(c => `<optgroup label="${esc(c)}">${D.depts.filter(d => d.college === c).map(d => `<option${d.dept === state.dept ? ' selected' : ''}>${esc(d.dept)}</option>`).join('')}</optgroup>`).join('');
}
function setDept(n) { state.dept = n; store.set('dept', n); $('#deptSel').value = n; $('#guideDept').value = n; $('#homeDept').value = n; renderDept(); renderGuide() }

// 화면 문구 속 숫자 (<span data-stat="...">) 를 데이터로 채운다
function fillStats() {
  const perDept = Object.values(SIM.reduce((a, r) => (a[r.dept] = (a[r.dept] || 0) + 1, a), {}));
  const lo = Math.min(...perDept), hi = Math.max(...perDept);
  const text = {
    pathTotal: fmt(PATH_TOTAL),
    jobTotal: fmt(jobTotal),
    deptEmpTotal: fmt(D.depts.reduce((a, d) => a + d.y.reduce((b, y) => b + emp(y), 0), 0)),
    casesTotal: fmt(SIM.length),
    casesPerDept: lo === hi ? String(lo) : `${lo}~${hi}`,
    pathChip: '수원대 전체 · ' + D.meta.pathPeriod,
  };
  document.querySelectorAll('[data-stat]').forEach(el => { if (el.dataset.stat in text) el.textContent = text[el.dataset.stat] });
}

function renderHome() {
  kpis($('#homeKpis'), [
    ['학과·전공', D.depts.length + '개', D.meta.deptPeriod + ' 기준'],
    ['3년 합산 취업률', pct(schoolPool), '학과별 공시 자료 합산'],
    ['진출 분석 대상', fmt(PATH_TOTAL) + '명', D.meta.pathPeriod],
    ['취업 준비 사례', SIM.length + '건', '가상 데이터 · 시연용']]);
}

function renderDept() {
  renderCases();
  const d = deptOf(state.dept), p = pool(d), last = d.y[d.y.length - 1], lastYear = D.deptYears[D.deptYears.length - 1];
  const target = COL['취업대상자'];
  kpis($('#deptKpis'), [
    ['3년 합산 취업률', pct(p.r), diff(p.r, schoolPool)],
    [`최근 취업률 (${lastYear.label})`, pct(rate(last)), `취업대상 ${fmt(last[target])}명 중 ${fmt(emp(last))}명`],
    ['3년 졸업생', fmt(p.g) + '명', `취업대상 ${fmt(p.t)}명`],
    ['3년 취업자', fmt(p.e) + '명', `4대보험 취업 ${fmt(d.y.reduce((a, y) => a + y[COL['4대보험 취업']], 0))}명`]]);
  const small = d.y.some(y => y[target] < 10) || p.t < 30;
  $('#sampleChip').innerHTML = small ? '<span class="chip warn">인원이 적어 연도별 취업률 변동이 큽니다</span>' : '';
  // 막대는 높이의 82%를 100%로 쓰고, 학교 평균선도 같은 비율로 그린다
  $('#yearCols').innerHTML = d.y.map((y, k) => {
    const r = rate(y);
    return `<div class="ycol"><div class="avg" style="bottom:${schoolRate[k] * 82}%"></div><span class="val">${pct(r)}</span><div class="col" style="height:${r == null ? 0 : r * 82}%"></div></div>`
  }).join('');
  $('#yearLabs').innerHTML = d.y.map((y, k) => `<div>${D.deptYears[k].label}<small>${D.deptYears[k].note} · 대상 ${y[target]}명</small><small>학교 ${pct(schoolRate[k])}</small></div>`).join('');
  const tot = TYPES.map(([n]) => d.y.reduce((a, y) => a + y[COL[n]], 0)); const all = tot.reduce((a, b) => a + b, 0);
  $('#typeStack').innerHTML = all ? TYPES.map(([n, c], j) => tot[j] ? `<div title="${n} ${tot[j]}명" style="width:${tot[j] / all * 100}%;background:var(${c})"></div>` : '').join('') : '';
  $('#typeLegend').innerHTML = TYPES.map(([n, c], j) => `<span><i style="background:var(${c})"></i>${n} <b class="num">${tot[j]}</b>명</span>`).join('');
  $('#peerTitle').textContent = d.college + ' 학과 비교';
  const peers = D.depts.filter(x => x.college === d.college).map(x => { const q = pool(x); return [x.dept, q.r == null ? null : q.r * 100, q.r == null ? '—' : `${pct(q.r)} · ${q.t}명`] }).sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
  bars($('#peerBars'), peers, { max: 100, me: d.dept, avg: schoolPool * 100, click: setDept });
}

let caseDept = null;
function renderCases() {
  const all = SIM.filter(r => r.dept === state.dept), query = $('#caseQuery'), company = $('#caseCompany'), year = $('#caseYear');
  if (caseDept !== state.dept) {   // 학과가 바뀌면 필터 목록을 새로 만든다
    caseDept = state.dept; query.value = '';
    company.innerHTML = '<option value="">전체</option>' + [...new Set(all.map(r => r.orgType).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko')).map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    year.innerHTML = '<option value="">전체</option>' + [...new Set(all.map(r => r.year))].sort((a, b) => b - a).map(v => `<option value="${esc(v)}">${esc(v)}년</option>`).join('');
  }
  const terms = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const rows = all.filter(r => (!company.value || r.orgType === company.value) && (!year.value || String(r.year) === year.value) && terms.every(t => Object.values(r).map(v => String(v ?? '')).join(' ').toLowerCase().includes(t)));
  $('#caseCount').innerHTML = `전체 <strong>${all.length}명</strong> 중 <strong>${rows.length}명</strong> 표시`;
  const value = v => v == null || v === '' ? '미기재' : esc(v);
  $('#caseCards').innerHTML = rows.map(r => `<article class="case"><div class="case-meta"><span>${esc(r.year)}년 졸업</span><span>·</span><span>가상 사례</span></div><div class="case-head"><h3>${value(r.job)}</h3>${star(caseFav(r))}</div><div class="case-meta"><span class="chip info">${value(r.orgType)}</span><span>${value(r.status)}</span></div><div class="case-specs"><div><span>학점 (4.5 만점)</span><b>${r.gpa == null ? '미기재' : esc(Number(r.gpa).toFixed(2))}</b></div><div><span>TOEIC</span><b>${value(r.toeic)}${typeof r.toeic === 'number' ? '점' : ''}</b></div></div><dl class="case-creds"><dt>자격증·면허</dt><dd>${value(r.certs)}</dd><dt>기타 어학</dt><dd>${value(r.lang)}</dd></dl><div class="case-activity"><h4>주요 활동</h4><strong>${value(r.activity)}</strong><p>${value(r.detail)}</p></div><div class="case-result"><span>성과·수상</span>${value(r.result)}</div></article>`).join('')
    || '<p class="case-empty">조건에 맞는 가상 사례가 없습니다. 검색 조건을 변경해 주세요.</p>';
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
  const withPct = r => [r[0], r[1], `${fmt(r[1])}명 · ${pct(r[1] / PATH_TOTAL)}`];
  const ind = D.industry.map(withPct);
  bars($('#indBars'), state.indAll ? ind : ind.slice(0, 8));
  $('#indMore').textContent = state.indAll ? '접기' : `전체 ${ind.length}개 산업 보기`;
  bars($('#ctypeBars'), D.ctype.map(withPct));
  const top = D.region.slice(0, 4), rest = D.region.slice(4).reduce((a, b) => a + b[1], 0);
  bars($('#regionBars'), [...top, ['그 외 지역', rest]].map(withPct));
  bars($('#ggBars'), D.gyeonggi.slice(0, 10).map(r => [r[0], r[1], `${fmt(r[1])}명`]));
  bars($('#salBars'), D.salary.map(withPct));
}
function renderJobs() {
  const q = $('#jobSearch').value.trim();
  let rows = D[state.jobKey].filter(r => !q || r[0].includes(q)).map(r => [r[0], r[1], `${fmt(r[1])}명 · ${pct(r[1] / jobTotal)}`]);
  const n = rows.length, lim = 12;
  if (!state.jobAll && !q) rows = rows.slice(0, lim);
  bars($('#jobBars'), rows, { favorite: n => actualFav(n, state.jobKey) });
  const mb = $('#jobMore'); mb.hidden = q || n <= lim; mb.textContent = state.jobAll ? '접기' : `전체 ${n}개 직무 보기`;
  $('#jobTotal').textContent = fmt(jobTotal);
  document.querySelectorAll('#jobSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === state.jobKey));
}

function renderGuide() {
  const g = GROUPS.find(x => x.id === state.group) || GROUPS[0];
  $('#groupChips').innerHTML = GROUPS.map(x => `<button data-g="${x.id}" aria-pressed="${x.id === g.id}">${esc(x.name)}</button>`).join('');
  $('#groupChips').querySelectorAll('button').forEach(b => b.onclick = () => { state.group = b.dataset.g; store.set('group', b.dataset.g); renderGuide() });
  const jobs = g.jobs.filter(j => jobMap[j]).map(j => [j, jobMap[j]]).sort((a, b) => b[1] - a[1]);
  const gsum = jobs.reduce((a, b) => a + b[1], 0);
  const d = deptOf(state.dept), p = pool(d);
  kpis($('#guideKpis'), [
    [`${esc(g.name)} 분야 취업자`, fmt(gsum) + '명', `수원대 전체 직무 분류 인원의 ${pct(gsum / jobTotal)}`],
    ['가장 많은 직무', esc(jobs[0] ? jobs[0][0] : '—').replace(/ 및 /, ' 및<br>'), jobs[0] ? `${fmt(jobs[0][1])}명` : ''],
    [`${esc(d.dept)} 취업률`, pct(p.r), diff(p.r, schoolPool)]]);
  bars($('#gJobs'), jobs.map(r => [r[0], r[1], `${fmt(r[1])}명`]), { favorite: n => actualFav(n) });
  const certs = g.certs.filter(c => certMap[c]).map(c => [c, certMap[c]]).sort((a, b) => b[1] - a[1]);
  bars($('#gCerts'), certs.map(r => [r[0], r[1], `${fmt(r[1])}명`]));
  $('#gCertNote').textContent = '분석 대상자 전체의 보유 인원입니다. 이 직무 취업자만 따로 센 수치는 아닙니다.' + (g.certNote ? ' ' + g.certNote : '');
  const topJobs = jobs.slice(0, 2).map(j => j[0]), topCerts = certs.slice(0, 2).map(c => c[0]);
  $('#steps').innerHTML = [
    ['탐색', '1~2학년', [`${esc(d.dept)} 선배 취업 현황 확인 → <a href="#dept">학과 현황</a>`, `선배들이 많이 간 직무 살펴보기: ${topJobs.map(esc).join(', ') || '—'}`, '<span class="todo">진로 탐색 교내 프로그램</span>']],
    ['준비', '3학년', [topCerts.length ? `자격증 준비: ${topCerts.map(esc).join(', ')}` : '직무별 면허·자격 요건 확인', `어학: 수원대 취업자 토익 중앙값 ${TOEIC['중앙값'][1]}점 참고`, `현장실습·인턴 지원 (취업자 중 참여 ${D.spec.internPct}%)`, '<span class="todo">직무 역량 교내 프로그램</span>']],
    ['지원', '4학년', ['<span class="todo">같은 직무 졸업생 멘토링 신청 (커리어넷 연계)</span>', '<span class="todo">자기소개서·면접 교내 프로그램</span>', '<a href="https://www.suwon.ac.kr/index.html?menuno=816" target="_blank" rel="noopener">취업지원과 상담 안내</a>']],
  ].map(([t, w, items]) => `<div class="step"><div class="when">${w}</div><h3>${t}</h3><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul></div>`).join('');
}
function renderSpec() {
  const t = TOEIC, s = D.spec;
  kpis($('#specKpis'), [
    ['토익 평균', Math.round(+t['평균'][1]) + '점', `중앙값 ${t['중앙값'][1]}점 · 보유 ${t['보유(%)'][1]}%`],
    ['학점 (백분율)', (+t['평균'][2]).toFixed(1), `중앙값 ${t['중앙값'][2]}`],
    ['자격증 보유', s.certHolderPct + '%', `1인 평균 ${s.certAvgCount}개`],
    ['현장실습 경험', s.internPct + '%', `해외연수 ${s.abroadPct}%`]]);
}

function recommend() {
  const q = $('#interest').value.trim().toLowerCase(); const el = $('#recommendations');
  if (!q) { el.innerHTML = '<p class="note">관심사를 입력해주세요.</p>'; return }
  const ranked = GROUPS.map(g => ({ g, hit: g.keywords.filter(k => q.includes(k.toLowerCase())) })).filter(x => x.hit.length).sort((a, b) => b.hit.length - a.hit.length).slice(0, 3);
  if (!ranked.length) { el.innerHTML = '<p class="note">관련 키워드를 찾지 못했습니다. 좋아하는 활동이나 기술을 구체적으로 입력해 주세요. 예: 데이터 분석, 디자인, 외국어.</p>'; return }
  el.innerHTML = ranked.map(({ g, hit }) => `<div class="rec"><h3>${esc(g.name)}</h3><div>${g.hints.map(n => `<div class="recommend-job">${star(recFav(n, g.id))}<span>${esc(n)}</span></div>`).join('')}</div><p class="note">입력에서 발견한 관심사: ${esc(hit.join(', '))} · 직무 적합성을 검증한 결과는 아닙니다.</p><button class="btn" data-rec="${g.id}">관련 준비 로드맵 보기</button></div>`).join('');
  el.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { state.group = b.dataset.rec; store.set('group', state.group); renderGuide(); $('#groupChips').scrollIntoView({ block: 'center' }) });
}

function renderLinks() {
  $('#programList').innerHTML = PROGRAMS.map(([n, d]) => `<article><h3>${n}</h3><p>${d} · 모집 여부와 자격은 고용24에서 확인</p></article>`).join('');
  loadExternal('work24', $('#programList')); loadExternal('saramin', $('#recruitList'));
}
function searchSaramin() {
  const q = $('#recruitQuery').value.trim();
  if (!q) { $('#recruitList').innerHTML = '<p class="note">검색할 직무를 입력해 주세요.</p>'; $('#recruitQuery').focus(); return }
  $('#recruitList').innerHTML = '';
  window.open('https://www.saramin.co.kr/zf_user/search?searchword=' + encodeURIComponent(q), '_blank', 'noopener');
}
async function loadExternal(key, el) {
  if (!API_ENDPOINTS[key]) return;
  try {
    const response = await fetch(API_ENDPOINTS[key]);
    if (!response.ok) throw Error('HTTP ' + response.status);
    const { items } = await response.json();
    el.innerHTML = items.map(x => {
      let u; try { u = new URL(x.url); if (!['https:', 'http:'].includes(u.protocol)) return '' } catch { return '' }
      return `<article class="rec"><h3><a href="${esc(u.href)}" target="_blank" rel="noopener">${esc(x.title)}</a></h3><p>${esc(x.organization || '')} · ${esc(x.description || '')}</p></article>`
    }).join('') || '<p class="note">조회 결과 없음</p>';
  } catch (e) { el.innerHTML = '<p class="note">정보를 불러오지 못했습니다. 공식 사이트에서 확인해주세요.</p>' }
}

/* ── 6. 이동(라우팅): 주소의 #home, #dept … 에 맞는 화면만 보인다 ─ */
const VIEWS = ['home', 'paths', 'dept', 'guide', 'links'];
let pendingScroll = null;   // 다른 화면으로 옮긴 뒤 스크롤할 대상
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  VIEWS.forEach(x => $('#v-' + x).hidden = x !== v);
  document.querySelectorAll('#tabs a').forEach(a => { if (a.getAttribute('href') === '#' + v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current') });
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
function bindEvents() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-favorite]');
    if (b) { toggleSaved(JSON.parse(b.dataset.favorite)); return }
    const o = e.target.closest('[data-open-favorite]');
    if (o) openSaved(saved.find(x => x.id === o.dataset.openFavorite));
  });
  $('#savedNav').onclick = $('#homeSavedGo').onclick = () => navigateTo('guide', '#savedPanel');
  $('#caseQuery').oninput = renderCases;
  $('#caseCompany').onchange = renderCases;
  $('#caseYear').onchange = renderCases;
  $('#caseReset').onclick = () => { $('#caseQuery').value = ''; $('#caseCompany').value = ''; $('#caseYear').value = ''; renderCases(); };
  $('#homeGo').onclick = () => { setDept($('#homeDept').value); location.hash = 'dept' };
  $('#recommend').onclick = recommend;
  $('#recruitSearch').onclick = searchSaramin;
  $('#recruitQuery').onkeydown = e => { if (e.key === 'Enter') searchSaramin() };
  $('#deptSel').onchange = e => setDept(e.target.value);
  $('#guideDept').onchange = e => setDept(e.target.value);
  $('#jobSeg').querySelectorAll('button').forEach(b => b.onclick = () => { state.jobKey = b.dataset.k; state.jobAll = false; renderJobs() });
  $('#jobSearch').oninput = renderJobs;
  $('#jobMore').onclick = () => { state.jobAll = !state.jobAll; renderJobs() };
  $('#indMore').onclick = () => { state.indAll = !state.indAll; renderPaths() };
  window.addEventListener('hashchange', onHashChange);
}

async function init() {
  try {
    await loadData();
  } catch (e) {
    const local = location.protocol === 'file:';
    $('#appStatus').textContent = '자료를 불러오지 못했습니다. ' + (local
      ? 'index.html 을 파일로 직접 열면 자료를 읽을 수 없습니다. 터미널에서 python3 backend/server.py 를 실행한 뒤 안내된 주소로 접속하세요.'
      : '잠시 후 새로고침해 주세요. (' + e.message + ')');
    return;
  }
  state = { dept: store.get('dept') || DEFAULT_DEPT, group: store.get('group') || DEFAULT_GROUP, jobKey: 'jobS', jobAll: false, indAll: false };
  if (!deptOf(state.dept)) state.dept = deptOf(DEFAULT_DEPT) ? DEFAULT_DEPT : D.depts[0].dept;
  renderLinks();
  fillDeptSelect($('#deptSel')); fillDeptSelect($('#guideDept'));
  bindEvents();
  renderDept(); renderPaths(); renderGuide(); renderSpec(); fillDeptSelect($('#homeDept')); renderHome(); fillStats(); renderSaved();
  $('#appStatus').hidden = true;
  route();
}
init();
