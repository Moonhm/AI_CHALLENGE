// 선배 어디가 — 화면 동작
// 구성: 1 설정 · 2 공통 도구 · 3 데이터 불러오기 · 4 즐겨찾기 · 5 화면별 그리기 · 6 이동(라우팅) · 7 시작
// 숫자·목록은 data/*.json 에서 읽는다. 내용을 바꾸려면 저장소의 data/ 원본을 고치고 backend/build_data.py 를 실행한다.
'use strict';

/* ── 1. 설정 ─────────────────────────────────────────────── */
// 외부 연동: API 키를 이 파일에 넣지 말 것 (누구나 볼 수 있음). 서버 쪽 중계 주소만 적는다.
// work24: 고용24 중계 서버 함수 (저장소 맨 위 api/work24.py). 키는 Vercel 환경변수·.env 에 있다.
// career: 수원대 진로취업 포털 채용공고 목록 (api/career.py, 키 없음)
const API_ENDPOINTS = { work24: 'api/work24', career: 'api/career' };
const DATA_FILES = { stats: 'data/stats.json', groups: 'data/job_groups.json', graduates: 'data/graduates.json', work24: 'data/work24.json', work24Areas: 'data/work24_areas.json', career: 'data/career.json', campus: 'data/career_programs.json' };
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
// 낱말이 글에 있는지. 띄어쓰기는 무시하고 (인공 지능 = 인공지능), 영어 낱말(AI, CAD …)은 다른 영어 낱말 속(예: mAIl)에 든 것은 세지 않는다
const squash = s => String(s).toLowerCase().replace(/\s+/g, '');
const hasWord = (hay, w) => /^[a-z0-9+#.\-]+$/i.test(w)
  ? new RegExp(`(^|[^a-z0-9])${w.replace(/[.+#\-]/g, '\\$&')}($|[^a-z0-9])`, 'i').test(hay)
  : squash(hay).includes(squash(w));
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
  CASE_GROUP = Object.fromEntries(GROUPS.flatMap(g => (g.caseJobs || []).map(j => [j, g.id])));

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
  const recLink = saved.length ? '<button type="button" class="text-button rec-go" data-go-recs>관심 직무 맞춤 정부 지원 과정 보기 →</button>' : '';
  $('#savedList').innerHTML = list(saved) + recLink;
  $('#homeSavedList').innerHTML = list(saved.slice(0, 3)) + recLink;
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
  if (liveStarted) renderRecs();   // 채용·취업지원 화면을 연 적이 있으면 맞춤 추천도 다시 계산
  if (jobBoard.items) drawJobs();      // 수원대 채용정보의 '내 관심 직무'도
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
// 카드 큰 값이 숫자로 시작하면 단위까지 통째로 강조색(.hl)으로 칠한다. 예: 56개 → <span class="hl">56개</span>
const hlNum = v => /^\d/.test(v) ? `<span class="hl">${v}</span>` : v;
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
  renderRoadmap(g, d);
}
/* 준비 로드맵: 가상 졸업생 사례(graduates.json) 중 이 분야 직무로 간 사례를 모아 단계별로 보여준다.
   어느 직무가 어느 분야인지는 data/job_groups.json 의 caseJobs (빌드할 때 빠진 직무가 있으면 경고).
   탐색: 간 직무·기업 유형·학과 / 준비: 자격증·토익·학점·활동 / 지원: 수상·본선 비율, 활동 예시, 채용정보·상담 */
const countTop = (vals, k = 3) => Object.entries(vals.reduce((a, v) => (v && (a[v] = (a[v] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).slice(0, k);
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null };
function renderRoadmap(g, d) {
  const R = SIM.filter(r => CASE_GROUP[r.job] === g.id), n = R.length;
  $('#roadmapChip').textContent = `가상 사례 ${n}명 기반 · 실제 졸업생 아님`;
  $('#roadmapNote').textContent = `가상 졸업생 사례(시연용 ${SIM.length}명) 중 ${g.name} 분야 직무로 간 ${n}명을 모은 숫자입니다. 실제 졸업생 통계가 아닙니다.`;
  if (!n) { $('#steps').innerHTML = '<p class="note">이 분야로 연결된 가상 사례가 없습니다.</p>'; return }
  const share = c => Math.round(c / n * 100) + '%';
  const named = pairs => pairs.map(([v, c]) => `${esc(v)} <b class="num">${c}</b>명`).join(' · ');
  const mine = R.filter(r => r.dept === d.dept).length;
  const noCert = R.filter(r => !r.certs || r.certs === '없음').length;
  const certs = countTop(R.flatMap(r => !r.certs || r.certs === '없음' ? [] : String(r.certs).split(',').map(c => c.trim())));
  const toeic = R.map(r => r.toeic).filter(v => typeof v === 'number');
  const gpas = R.map(r => r.gpa).filter(v => typeof v === 'number');
  const award = R.filter(r => /상|본선/.test(r.result || ''));   // 우수상·장려상·본선 진출
  const seen = new Set(), examples = [...award, ...R].filter(r => r.detail && !seen.has(r.job) && seen.add(r.job)).slice(0, 2);
  const steps = [
    ['탐색', '1~2학년', [
      `이 분야로 간 선배 <b class="num">${n}</b>명의 직무: ${named(countTop(R.map(r => r.job)))}`,
      `많이 간 곳: ${countTop(R.map(r => r.orgType)).map(([v, c]) => `${esc(v)} ${share(c)}`).join(' · ')}`,
      `주로 온 학과: ${countTop(R.map(r => r.dept)).map(([v]) => esc(v)).join(' · ')}`,
      mine ? `내 학과(${esc(d.dept)})에서 이 분야로 간 선배 <b class="num">${mine}</b>명 → <a href="#dept">학과 현황에서 사례 보기</a>`
        : `내 학과(${esc(d.dept)})에서 이 분야로 간 가상 선배는 없습니다. 위 학과 선배들의 사례를 참고하세요.`]],
    ['준비', '3학년', [
      `자격증: ${named(certs)}${noCert ? ` (자격증 없이 간 선배 ${share(noCert)})` : ''}`,
      toeic.length ? `어학: 토익 중앙값 <b class="num">${median(toeic)}</b>점 (점수가 있는 선배 ${share(toeic.length)} 기준)` : '어학: 토익 점수를 낸 선배가 없습니다.',
      `학점: 평균 <b class="num">${(gpas.reduce((a, b) => a + b, 0) / gpas.length).toFixed(2)}</b> (4.5 만점)`,
      `많이 한 활동: ${countTop(R.map(r => r.activity)).map(([v]) => esc(v)).join(' · ')}`]],
    ['지원', '4학년', [
      award.length ? `공모전·경진대회 수상·본선 진출 선배 ${share(award.length)}. 활동 결과물을 포트폴리오로 정리` : '활동 결과물(보고서·발표 자료)을 포트폴리오로 정리',
      ...examples.map(r => `선배 활동 예: ‘${esc(String(r.detail).split(':')[0])}’ (${esc(r.activity)}) → ${esc(r.job)}`),
      `<a href="https://career.suwon.ac.kr/Career/Alumni/Alumni.aspx" target="_blank" rel="noopener">진로취업 포털 선배 멘토링</a>으로 이 분야 선배에게 직접 물어보기 (학생 로그인 필요)`,
      '<a href="#links">채용·취업지원</a>에서 수원대 채용정보·추천채용 확인',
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

function recommend() {
  const q = $('#interest').value.trim(); const el = $('#recommendations');
  if (!q) { el.innerHTML = '<p class="note">관심사를 입력해주세요.</p>'; return }
  // 분야마다 keywords(data/job_groups.json) 중 입력에 든 낱말을 세어 많은 순으로 3개.
  // 더 긴 낱말에 들어 있는 낱말은 세지 않는다 ('돈 관리'가 있으면 '관리'는 빼서 경영·사무가 따라 나오지 않게)
  const hits = GROUPS.map(g => ({ g, hit: [...new Set(g.keywords.filter(k => hasWord(q, k)))] }));
  const all = hits.flatMap(x => x.hit);
  const ranked = hits.map(({ g, hit }) => ({ g, hit: hit.filter(k => !all.some(o => o !== k && squash(o).includes(squash(k)))) }))
    .filter(x => x.hit.length).sort((a, b) => b.hit.length - a.hit.length).slice(0, 3);
  if (!ranked.length) { el.innerHTML = '<p class="note">관련 키워드를 찾지 못했습니다. 좋아하는 활동이나 과목, 해 보고 싶은 일을 적어 주세요. 예: 게임, 그림, 여행, 요리, 숫자, 운동, 외국어, 남을 돕는 일.</p>'; return }
  el.innerHTML = ranked.map(({ g, hit }) => `<div class="rec"><h3>${esc(g.name)}</h3><div>${g.hints.map(n => `<div class="recommend-job">${star(recFav(n, g.id))}<span>${esc(n)}</span></div>`).join('')}</div><p class="note">입력에서 발견한 관심사: ${esc(hit.join(', '))} · 직무 적합성을 검증한 결과는 아닙니다.</p><button class="btn" data-rec="${g.id}">관련 준비 로드맵 보기</button></div>`).join('');
  el.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => { state.group = b.dataset.rec; store.set('group', state.group); renderGuide(); $('#groupChips').scrollIntoView({ block: 'center' }) });
}

// 고용24 목록 (고용센터 프로그램 programs, 내일배움카드 훈련과정 training). 채용·취업지원 화면을 처음 열 때 불러온다.
// 먼저 실시간 서버 함수(api/work24.py)를 부르고, 안 되면 (배포 사이트에 인증키 환경변수가 없을 때 등)
// 미리 받아 둔 data/work24.json 을 쓴다. 그 파일은 python3 backend/build_work24.py 로 새로 만든다.
const LIVE_SHOW = 6;                                  // 처음 보여줄 개수, 나머지는 '더 보기'
const live = { programs: { type: '', view: 'list', month: '', day: '' }, training: {} };
let liveStarted = false, work24Mode = '', work24Snap = null;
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
// 고용센터 프로그램 주제: 제목·과정명에 아래 낱말이 있으면 그 주제 (위에서부터 먼저 맞는 것). 없으면 진로·취업전략.
// 카드 색과 위쪽 거르기 버튼에 쓴다. 색은 style.css 7번 구역 .pgm-card.<주제>
const PGM_TOPICS = [
  ['doc', '서류·면접', ['이력서', '자기소개서', '자소서', '구직서류', '입사서류', '면접', '이미지', '스피치', '취업계획서']],
  ['mind', '마음건강', ['스트레스', '마음', '정신', '건강', '우울', '생명', '자살', '자존감', '웃음', '긍정', '마인드']],
  ['money', '금융·신용', ['금융', '신용', '연금', '월급', '재무', '사기', '피싱', '자산', '소비', '채무', '부채', '경제', '서민', '지출', '상속', '복지']],
  ['work', '직장생활·노동법', ['근로', '노동', '최저임금', '비즈니스', '매너', '에티켓', '직장', '소통', '대인관계', '대화', '안전']],
  ['career', '진로·취업전략', []],
];
const PGM_LABEL = Object.fromEntries(PGM_TOPICS.map(([k, label]) => [k, label]));
PGM_LABEL.youth = '청년 대상';   // 거르기 버튼에만 쓰는 특별 항목 (카드에는 노란 '청년' 표시)
const pgmTopic = x => { const s = x.title + ' ' + x.category; return (PGM_TOPICS.find(([, , words]) => words.some(w => s.includes(w))) || PGM_TOPICS[PGM_TOPICS.length - 1])[0] };
const pgmIs = (x, key) => key === 'youth' ? x.youth : pgmTopic(x) === key;
const LIVE_ROW = {
  programs: x => {
    const t = pgmTopic(x), multi = x.end && x.end !== x.start;
    const days = multi ? Math.round((new Date(x.end) - new Date(x.start)) / 864e5) + 1 : 1;
    return `<article class="pgm-card ${t}"><div class="pgm-date"><b>${+x.start.slice(5, 7)}.${+x.start.slice(8, 10)}</b><span>${wd(x.start)}요일</span>${multi ? `<small>~ ${+x.end.slice(5, 7)}.${+x.end.slice(8, 10)}</small>` : ''}</div>`
      + `<div><div class="pgm-top"><span class="pgm-tag">${PGM_LABEL[t]}</span>${x.youth ? '<span class="pgm-tag youth">청년</span>' : ''}<span>${esc(x.time)}${multi ? ` 시작 · ${days}일 과정` : x.hours ? ' · ' + esc(x.hours) : ''}</span></div>`
      + `<h3>${esc(x.title)}</h3><p class="pgm-center">${esc(x.center)}${x.category !== '취업특강' ? ' · ' + esc(x.category) : ''}</p>`
      + `${x.target ? `<p>대상: ${esc(x.target)}</p>` : ''}${x.place ? `<p>장소: ${esc(x.place)}</p>` : ''}</div></article>`;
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
  c.textContent = live ? `${name} 실시간 반영 중` : `${name} · ${+updated.slice(5, 7)}월 ${+updated.slice(8, 10)}일 기준`;
  c.title = live ? '' : `${name} 자료를 ${+updated.slice(5, 7)}월 ${+updated.slice(8, 10)}일 ${updated.slice(11, 16)}에 받아 둔 것입니다 (실시간 연결이 안 될 때 보여줌)`;
});
function setWork24Mode(mode, updated) {
  work24Mode = mode;
  sourceChip('[data-w24-chip]', '고용24', mode, updated);
}
async function fetchWork24(kind, params) {
  if (work24Mode !== 'snapshot') {
    try {
      const r = await fetch(API_ENDPOINTS.work24 + '?' + new URLSearchParams({ kind, ...params }));
      const body = await r.json().catch(() => null);
      if (r.ok && body && Array.isArray(body.items)) { setWork24Mode('live'); return body }
    } catch (e) { /* 아래에서 미리 받은 자료로 */ }
  }
  if (!work24Snap) work24Snap = fetch(DATA_FILES.work24).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json() }).catch(e => { work24Snap = null; throw e });
  const snap = await work24Snap;
  setWork24Mode('snapshot', snap.updated);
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
    const base = snap.training[params.area1];
    if (base) body = { ...base, items: base.items.filter(x => codes.has(x.areaCd)), partial: true };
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
  list.innerHTML = '<p class="note">고용24에서 불러오는 중…</p>'; list.hidden = false;
  $('#' + kind + 'More').hidden = true; $('#' + kind + 'Count').textContent = '';
  if (kind === 'programs') $('#programsCal').hidden = true;
  try {
    const body = await fetchWork24(kind, params);
    if (seq !== st.seq) return;                       // 그사이 조건을 바꿔 다시 불렀으면 이 결과는 버린다
    st.body = body; st.all = false; drawLive(kind);
  } catch (e) {
    if (seq !== st.seq) return;
    list.innerHTML = `<p class="note">고용24 자료를 불러오지 못했습니다. <a href="https://www.work24.go.kr/" target="_blank" rel="noopener">고용24</a>에서 직접 확인해 주세요. (${esc(e.message)})</p>`;
  }
}
function drawLive(kind) {
  const st = live[kind], more = $('#' + kind + 'More'), today = todayKST();
  // 이미 시작한 것은 뺀다 (미리 받은 자료는 시간이 지나면 지난 일정이 섞이므로)
  let items = kind === 'programs'
    ? st.body.items.filter(x => !x.startAt || new Date(x.startAt + ':00+09:00') > Date.now())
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
      .map(([k, label]) => `<button type="button" data-type="${k}" class="${k}" aria-pressed="${st.type === k}">${k ? '<i></i>' : ''}${label} ${n[k] || 0}</button>`).join('');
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
    ? (items.length ? `${md(items[0].start)} ~ ${md(items[items.length - 1].start)} · 프로그램 <strong>${items.length}개</strong>` : '')
    : b.partial ? `미리 받아 둔 과정 중 조건에 맞는 과정 <strong>${fmt(items.length)}개</strong> (전체는 고용24 훈련 통합검색에서)`
    : b.items.length >= b.total ? `조건에 맞는 과정 <strong>${fmt(items.length)}개</strong>`
    : `조건에 맞는 과정 <strong>${fmt(b.total)}개</strong> 중 시작일이 가까운 ${items.length}개`;
}
// 달력 보기: 프로그램이 시작하는 날에 주제 색 점(4개까지, 넘으면 +숫자)을 찍고, 고른 날의 카드를 달력 아래에 보여준다
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` };
function drawCalendar(items) {
  const st = live.programs, today = todayKST(), byDay = {};
  items.forEach(x => (byDay[x.start] = byDay[x.start] || []).push(x));
  st.days = Object.keys(byDay).sort();
  if (!byDay[st.day]) { st.day = st.days[0] || ''; st.month = (st.day || today).slice(0, 7) }   // 고른 날이 거르기로 사라지면 첫 날로
  const first = today.slice(0, 7), last = (st.days[st.days.length - 1] || today).slice(0, 7);
  st.month = !st.month || st.month < first ? first : st.month > last ? last : st.month;
  const [y, m] = st.month.split('-').map(Number), lead = new Date(y, m - 1, 1).getDay(), nDays = new Date(y, m, 0).getDate();
  let cells = [...'일월화수목금토'].map((w, i) => `<div class="cal-wd${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${w}</div>`).join('') + '<div class="cal-day out"></div>'.repeat(lead);
  for (let d = 1; d <= nDays; d++) {
    const k = `${st.month}-${String(d).padStart(2, '0')}`, ev = byDay[k] || [], dow = (lead + d - 1) % 7;
    const cls = `cal-day${dow === 0 ? ' sun' : dow === 6 ? ' sat' : ''}${k === today ? ' today' : ''}${k < today ? ' past' : ''}`;
    cells += ev.length
      ? `<button type="button" class="${cls} has" data-day="${k}" aria-pressed="${k === st.day}" aria-label="${m}월 ${d}일 프로그램 ${ev.length}개"><span class="n">${d}</span><span class="cal-dots">${ev.slice(0, 4).map(x => `<i class="${pgmTopic(x)}"></i>`).join('')}${ev.length > 4 ? `<em>+${ev.length - 4}</em>` : ''}</span></button>`
      : `<div class="${cls}"><span class="n">${d}</span></div>`;
  }
  $('#programsCalTitle').textContent = `${y}년 ${m}월`;
  $('#programsCalPrev').disabled = st.month <= first;
  $('#programsCalNext').disabled = st.month >= last;
  $('#programsCalGrid').innerHTML = cells;
  const sel = byDay[st.day] || [];
  $('#programsCalDetail').innerHTML = sel.length
    ? `<h3 class="cal-detail-title">${+st.day.slice(5, 7)}월 ${+st.day.slice(8, 10)}일 (${wd(st.day)}) · 프로그램 ${sel.length}개</h3><div class="pgm-grid">${sel.map(LIVE_ROW.programs).join('')}</div>`
    : `<p class="note">${LIVE_EMPTY.programs}</p>`;
}
function setProgramsView(view) {
  const st = live.programs, b = $('#programsView');
  st.view = view; b.setAttribute('aria-pressed', view === 'cal'); b.querySelector('span').textContent = view === 'cal' ? '목록으로 보기' : '달력으로 보기';
  if (st.body) drawLive('programs');
}
const loadPrograms = () => loadLive('programs', { top: $('#programsOffice').value });

/* 관심 직무 맞춤 정부 지원 과정 (채용·취업지원 화면 맨 위). 즐겨찾기한 직무마다 국민내일배움카드 훈련과정을 골라 준다.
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
let recSeq = 0;
function groupForFav(f) {
  if (f.kind === 'recommend') return GROUPS.find(g => g.id === f.group);
  const exact = GROUPS.find(g => g.jobs.includes(f.name));
  if (exact) return exact;
  let best = null, bestN = 0;
  GROUPS.forEach(g => {
    const n = [...(g.jobKeywords || []), ...(g.trainKeywords || []), ...g.hints, ...g.name.split('·')].filter(w => w.length > 1 && f.name.includes(w)).length;
    if (n > bestN) { best = g; bestN = n }
  });
  return best;
}
const nameWords = name => name.split(/[\s·,()/]+/).filter(w => w.length > 1 && !REC_STOP.has(w));
const recPool = ncs => recCache[ncs] = recCache[ncs] || Promise.all(
  [{ area1: '41', area2: '41110' }, { area1: '41', area2: '' }].map(a => fetchWork24('training', { ...a, q: '', ncs }).then(b => b.items).catch(() => []))
).then(parts => parts.flat());
function scoreCourse(x, g, words) {
  const why = [], code = x.ncs || '', title = x.title.toLowerCase();
  const hit = (g.ncs || []).filter(([c]) => code.startsWith(c)).sort((a, b) => b[0].length - a[0].length)[0];
  if (!hit) return null;
  let rel = 3 + (hit[0].length >= 4 ? 1 : 0);
  why.push(`NCS ${hit[1]} 분야`);
  const found = [...new Set([...words, ...(g.trainKeywords || [])])].filter(w => title.includes(w.toLowerCase()));
  const kws = found.filter(w => !found.some(o => o !== w && o.includes(w))).slice(0, 3);   // '개발자'가 있으면 '개발'은 따로 세지 않는다
  rel += kws.length * 2; kws.forEach(w => why.push(`'${w}' 포함`));
  let bonus = 0;
  if ((x.areaCd || '').startsWith('4111')) { bonus += 2; why.push('수원') } else if ((x.areaCd || '').startsWith('41')) { bonus += 1; why.push('경기') }
  if (x.start && (new Date(x.start) - Date.now()) / 864e5 <= 30) { bonus += 1; why.push('한 달 안에 시작') }
  if (x.score >= 90) { bonus += .5; why.push(`만족도 ${x.score}점`) }
  return { x, rel, total: rel + bonus, why };
}
async function renderRecs() {
  const el = $('#recList'), seq = ++recSeq, favs = saved.slice(0, REC_MAX_FAV);
  if (!favs.length) {
    el.innerHTML = '<p class="rec-empty">아직 즐겨찾기한 직무가 없습니다. <a href="#paths">진출 지도</a>나 <a href="#guide">직무 가이드</a>에서 관심 직무 옆 ☆를 누르면, 그 직무와 관련된 국민내일배움카드 훈련과정을 골라 드립니다.</p>';
    return;
  }
  el.innerHTML = '<p class="note">관심 직무에 맞는 과정을 고르는 중…</p>';
  const plans = favs.map(f => ({ f, g: groupForFav(f) }));
  const codes = [...new Set(plans.flatMap(p => p.g ? (p.g.ncs || []).map(c => c[0]) : []))];
  const pools = Object.fromEntries(await Promise.all(codes.map(async c => [c, await recPool(c)])));
  if (seq !== recSeq) return;                       // 그사이 즐겨찾기가 바뀌었으면 버린다
  const today = todayKST();
  el.innerHTML = plans.map(({ f, g }) => {
    const head = `<h3><span class="rec-star" aria-hidden="true">★</span>${esc(f.name)}${g ? `<small>${esc(g.name)} 분야 · NCS ${(g.ncs || []).map(c => esc(c[1])).join(', ')}</small>` : ''}</h3>`;
    if (!g) return `<section class="rec-fav">${head}<p class="note">이 직무와 연결된 직무 분야를 찾지 못했습니다. 고용24 훈련 통합검색에서 직접 찾아보세요.</p></section>`;
    const words = nameWords(f.name), seen = new Set();
    const top = (g.ncs || []).flatMap(([c]) => pools[c] || [])
      .filter(x => x.start > today).sort((a, b) => a.start.localeCompare(b.start))
      .filter(x => !seen.has(x.title + x.institution) && seen.add(x.title + x.institution))   // 같은 과정의 다른 회차는 가장 빠른 것만
      .map(x => scoreCourse(x, g, words)).filter(Boolean)
      .sort((a, b) => b.total - a.total || a.x.start.localeCompare(b.x.start)).slice(0, REC_PER_FAV);
    const cards = top.map(({ x, rel, why }) => {
      const level = rel >= 8 ? 3 : rel >= 5 ? 2 : 1;   // 관련도 3~10점 → ● 1~3개
      return `<article class="rec-card"><div class="rec-top"><span class="rec-level" title="관련도 ${rel}점">관련도 <b>${'●'.repeat(level)}${'○'.repeat(3 - level)}</b></span><span>${md(x.start)} 시작</span></div>`
        + `<h4>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>` : esc(x.title)}</h4>`
        + `<p>${esc(x.institution)}${x.address ? ' · ' + esc(x.address) : ''}</p>`
        + `<div class="rec-why">${why.map(w => `<span>${esc(w)}</span>`).join('')}</div></article>`;
    }).join('');
    return `<section class="rec-fav">${head}${cards ? `<div class="rec-grid">${cards}</div>` : '<p class="note">두 달 안에 수원·경기에서 시작하는 관련 과정이 없습니다. 고용24 훈련 통합검색에서 다른 지역을 찾아보세요.</p>'}</section>`;
  }).join('') + (saved.length > REC_MAX_FAV ? `<p class="note">즐겨찾기가 많아 최근 저장한 ${REC_MAX_FAV}개 직무만 보여줍니다.</p>` : '');
}
const loadTraining = () => loadLive('training', { area1: $('#trainingArea1').value, area2: $('#trainingArea2').value, q: $('#trainingQuery').value.trim() });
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
const CAREER_HOME = 'https://career.suwon.ac.kr/';
const CAREER_DETAIL = ['jobs', 'moreJobs', 'industry', 'size', 'area', 'workType', 'pay', 'deadlineNote', 'text'];   // ②에서 붙이는 칸 (api/career.py DETAIL_KEYS)
const jobBoard = { tab: '', all: false, items: null };   // 거르기 상태 (tab: '' 전체 · rec 추천채용 · fav 내 관심 직무)
const careerUrl = u => typeof u === 'string' && u.startsWith(CAREER_HOME) ? u : CAREER_HOME;
async function fetchCareer() {
  const snap = fetch(DATA_FILES.career).then(r => r.ok ? r.json() : null).catch(() => null);
  let live = null;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 30000);   // 학교 서버가 느려 처음 부를 때 10초쯤 걸린다
    const r = await fetch(API_ENDPOINTS.career, { signal: ctl.signal });
    const body = await r.json().catch(() => null);
    clearTimeout(timer);
    if (r.ok && body && Array.isArray(body.items)) live = body;
  } catch (e) { /* 아래에서 ②만으로 */ }
  const s = await snap;
  if (!live && !(s && Array.isArray(s.items))) throw Error('실시간 목록과 미리 받아 둔 자료를 모두 불러오지 못함');
  const known = Object.fromEntries((s ? s.items : []).map(x => [x.key, x]));
  const today = todayKST();
  const items = (live || s).items
    .map(x => { const d = known[x.key]; return d ? { ...x, ...Object.fromEntries(CAREER_DETAIL.filter(k => k in d).map(k => [k, d[k]])) } : x })
    .filter(x => !x.deadline || x.deadline >= today);   // 미리 받은 자료는 시간이 지나면 마감된 공고가 섞이므로
  return { items, mode: live ? 'live' : 'snapshot', updated: (live || s).updated };
}
const setCareerMode = (mode, updated) => sourceChip('[data-career-chip]', '진로취업 포털', mode, updated);
async function loadJobs() {
  $('#jobsList').innerHTML = '<p class="note">수원대 진로취업 포털에서 불러오는 중… (학교 서버가 느려 10초쯤 걸릴 수 있습니다)</p>';
  let got;
  try { got = await careerOnce() } catch (e) {
    $('#jobsList').innerHTML = `<p class="note">채용공고를 불러오지 못했습니다. <a href="${CAREER_HOME}" target="_blank" rel="noopener">수원대 진로취업 포털</a>에서 직접 확인해 주세요. (${esc(e.message)})</p>`;
    return;
  }
  jobBoard.items = got.items;
  setCareerMode(got.mode, got.updated);
  const count = key => { const n = {}; got.items.forEach(x => key(x).forEach(k => n[k] = (n[k] || 0) + 1)); return Object.entries(n).sort((a, b) => b[1] - a[1]) };
  $('#jobsType').innerHTML = opts([['', '전체'], ...count(x => (x.workType || '').split('·').filter(Boolean)).map(([k, n]) => [k, `${k} (${n})`])], '');
  $('#jobsArea').innerHTML = opts([['', '전체'], ...count(x => x.area ? [x.area.split(' ')[0]] : []).map(([k, n]) => [k, `${k} (${n})`])], '');
  drawJobs();
}
function jobMatcher(items) {
  const plans = saved.map(f => {
    const g = groupForFav(f);
    return { f, words: [...new Set([...nameWords(f.name).filter(w => !JOB_STOP.has(w)), ...(g ? [...(g.jobKeywords || []), ...(g.trainKeywords || [])] : [])])].filter(w => w.length >= 2) };
  });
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
      if (score >= JOB_MATCH_MIN && (!best || score > best.score)) best = { score, fav: f.name, words: [...inTitle, ...inBody] };
    });
    return best;
  };
}
const ddays = d => Math.round((new Date(d + 'T00:00:00+09:00') - new Date(todayKST() + 'T00:00:00+09:00')) / 864e5);
const jobTitle = x => (x.jobs || []).length ? x.jobs.join(' · ') + (x.moreJobs ? ` 외 ${x.moreJobs}개` : '') : x.title;
function jobRow({ x, m }) {
  const left = x.deadline ? ddays(x.deadline) : null;
  const when = x.deadline
    ? `<b class="dday${left <= 3 ? ' soon' : ''}">${left === 0 ? 'D-DAY' : 'D-' + left}</b><span>${md(x.deadline)}${x.deadlineNote ? ' ' + esc(x.deadlineNote) : ''}</span><span>마감</span>`
    : `<b class="dday">상시</b><span>${esc(x.deadlineNote || '채용시까지')}</span>`;
  const title = jobTitle(x);
  const facts = [x.workType, x.area, x.size, x.pay].filter(Boolean).map(esc).join(' · ');
  return `<article class="live-item job-item">${postStar(jobPost(x))}<div class="live-when">${when}</div><div>`
    + `<h3><a href="${esc(careerUrl(x.url))}" target="_blank" rel="noopener">${esc(title)}</a>${x.recommend ? ' <span class="chip job-rec">추천채용</span>' : ''}</h3>`
    + `<p class="job-co">${esc(x.company)}${x.industry ? ' · ' + esc(x.industry) : ''}</p>${facts ? `<p>${facts}</p>` : ''}`
    + (m ? `<div class="rec-why job-why"><span class="fav">★ ${esc(m.fav)}</span>${m.words.slice(0, 4).map(w => `<span>${esc(w)}</span>`).join('')}</div>` : '')
    + '</div></article>';
}
function drawJobs() {
  if (!jobBoard.items) return;
  const type = $('#jobsType').value, area = $('#jobsArea').value, terms = $('#jobsQuery').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const match = jobMatcher(jobBoard.items);
  const rows = jobBoard.items.filter(x => (!type || (x.workType || '').split('·').includes(type)) && (!area || (x.area || '').startsWith(area))
    && terms.every(t => [x.company, x.title, ...(x.jobs || []), x.industry, x.area, x.workType, x.size, x.text].join(' ').toLowerCase().includes(t)))
    .map(x => ({ x, m: match(x) }));
  const n = { '': rows.length, rec: rows.filter(r => r.x.recommend).length, fav: rows.filter(r => r.m).length, saved: rows.filter(r => isPostSaved(jobPost(r.x).id)).length };
  $('#jobsFilter').innerHTML = [['', '전체'], ['rec', '추천채용'], ['fav', '★ 내 관심 직무'], ['saved', '☆ 저장한 공고']]
    .map(([k, label]) => `<button type="button" data-tab="${k}" aria-pressed="${jobBoard.tab === k}">${label} ${n[k]}</button>`).join('');
  const fav = jobBoard.tab === 'fav', byDeadline = (a, b) => (a.x.deadline || '9999').localeCompare(b.x.deadline || '9999');
  $('#jobsSort').disabled = fav;   // 관심 직무는 관련도 순
  const shown = rows.filter(r => jobBoard.tab === 'rec' ? r.x.recommend : fav ? r.m : jobBoard.tab === 'saved' ? isPostSaved(jobPost(r.x).id) : true)
    .sort(fav ? (a, b) => b.m.score - a.m.score || byDeadline(a, b) : $('#jobsSort').value === 'new' ? (a, b) => b.x.posted.localeCompare(a.x.posted) : byDeadline);
  const empty = fav && !saved.length
    ? '아직 즐겨찾기한 직무가 없습니다. <a href="#paths">진출 지도</a>나 <a href="#guide">직무 가이드</a>에서 관심 직무 옆 ☆를 누르면, 관련된 공고를 골라 드립니다.'
    : fav ? '즐겨찾기한 직무와 관련된 공고가 지금은 없습니다. 전체 공고를 살펴보거나 검색해 보세요.'
    : jobBoard.tab === 'saved' ? '저장한 공고가 없습니다. 공고 오른쪽 ☆를 누르면 저장되고, 홈의 마감 알림판에 모입니다.'
    : '조건에 맞는 공고가 없습니다. 검색어나 조건을 바꿔 보세요.';
  $('#jobsList').innerHTML = (jobBoard.all ? shown : shown.slice(0, JOBS_SHOW)).map(jobRow).join('') || `<p class="${fav && !saved.length ? 'rec-empty' : 'note'}">${empty}</p>`;
  const more = $('#jobsMore');
  more.hidden = shown.length <= JOBS_SHOW;
  more.textContent = jobBoard.all ? '접기' : `전체 ${shown.length}개 보기`;
  const fresh = rows.filter(r => !(r.x.jobs || []).length && !r.x.text).length;
  $('#jobsCount').innerHTML = shown.length ? `${fav ? '관심 직무 관련 공고' : jobBoard.tab === 'saved' ? '저장한 공고' : '마감 전 공고'} <strong>${shown.length}개</strong> · ${fav ? '관련도 순' : $('#jobsSort').value === 'new' ? '최근 등록 순' : '마감이 가까운 순'}`
    + (fresh ? ` · 새로 올라온 ${fresh}개는 회사·마감일만 표시` : '') : '';
}
/* 수원대 교내 취업 프로그램: 진로취업 포털 '진로취업 비교과프로그램' 중 신청 중인 것 (신청 마감이 가까운 순).
   ① 실시간 api/career.py?kind=programs ② 안 되면 data/career_programs.json (backend/build_career.py 가 함께 만든다) */
const CAMPUS_SHOW = 6;
const campus = { all: false, items: null };
let careerP = null, campusP = null;   // 홈과 채용·취업지원 화면이 같은 결과를 나눠 쓴다
const careerOnce = () => careerP = careerP || fetchCareer().catch(e => { careerP = null; throw e });
async function fetchCampus() {
  let live = null;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(API_ENDPOINTS.career + '?kind=programs', { signal: ctl.signal });
    const body = await r.json().catch(() => null);
    clearTimeout(timer);
    if (r.ok && body && Array.isArray(body.items)) live = body;
  } catch (e) { /* 아래에서 미리 받은 자료로 */ }
  const body = live || await fetch(DATA_FILES.campus).then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json() });
  const today = todayKST();
  return { items: body.items.filter(x => !x.applyTo || x.applyTo >= today), mode: live ? 'live' : 'snapshot', updated: body.updated };
}
const campusOnce = () => campusP = campusP || fetchCampus().catch(e => { campusP = null; throw e });
const ddayLabel = d => { const n = ddays(d); return `<b class="dday${n <= 3 ? ' soon' : ''}">${n === 0 ? 'D-DAY' : 'D-' + n}</b>` };
function campusRow(x) {
  const today = todayKST();
  const period = x.from && x.to >= x.from && x.to >= today ? `참여 ${md(x.from)} ~ ${md(x.to)}` : '참여 일정은 안내에서 확인';   // 포털 자료에 참여 기간이 비었거나 지난 날짜로 적힌 경우가 있다
  return `<article class="live-item job-item">${postStar(programPost(x))}<div class="live-when">${x.applyTo ? `${ddayLabel(x.applyTo)}<span>${md(x.applyTo)}</span><span>신청 마감</span>` : '<b class="dday">상시</b>'}</div><div>`
    + `<h3><a href="${esc(careerUrl(x.url))}" target="_blank" rel="noopener">${esc(x.title)}</a>${x.skill ? ` <span class="chip info">${esc(x.skill)}</span>` : ''}</h3>`
    + `<p class="job-co">${esc(x.dept)}</p><p>대상: ${esc(x.target)}</p><p>${period}</p></div></article>`;
}
async function loadCampus() {
  $('#campusList').innerHTML = '<p class="note">수원대 진로취업 포털에서 불러오는 중…</p>';
  let got;
  try { got = await campusOnce() } catch (e) {
    $('#campusList').innerHTML = `<p class="note">프로그램을 불러오지 못했습니다. <a href="${CAREER_HOME}" target="_blank" rel="noopener">수원대 진로취업 포털</a>에서 직접 확인해 주세요.</p>`;
    return;
  }
  campus.items = got.items;
  sourceChip('[data-campus-chip]', '진로취업 포털', got.mode, got.updated);
  drawCampus();
}
function drawCampus() {
  const items = campus.items, more = $('#campusMore');
  $('#campusList').innerHTML = (campus.all ? items : items.slice(0, CAMPUS_SHOW)).map(campusRow).join('')
    || '<p class="note">지금 신청할 수 있는 프로그램이 없습니다. 진로취업 포털의 비교과 프로그램 일정을 확인해 주세요.</p>';
  $('#campusCount').innerHTML = items.length ? `신청 중인 프로그램 <strong>${items.length}개</strong> · 신청 마감이 가까운 순` : '';
  more.hidden = items.length <= CAMPUS_SHOW;
  more.textContent = campus.all ? '접기' : `전체 ${items.length}개 보기`;
}
// 홈 '지금 지원·신청할 수 있어요': 마감이 가까운 채용공고·교내 프로그램 4개씩
function renderHomeNow() {
  const row = (url, dday, title, sub) => `<a class="now-item" href="${esc(careerUrl(url))}" target="_blank" rel="noopener"><span class="now-dday">${dday}</span><span class="now-body"><strong>${title}</strong><small>${sub}</small></span></a>`;
  const fail = '<p class="note">불러오지 못했습니다. 채용·취업지원 화면에서 다시 확인해 주세요.</p>';
  $('#homeJobs').innerHTML = $('#homePrograms').innerHTML = '<p class="note">불러오는 중…</p>';
  careerOnce().then(({ items }) => {
    const top = items.filter(x => x.deadline).sort((a, b) => a.deadline.localeCompare(b.deadline) || b.recommend - a.recommend).slice(0, 4);
    $('#homeJobs').innerHTML = top.map(x => row(x.url, ddayLabel(x.deadline),
      esc((x.jobs || []).length ? x.jobs[0] : x.title) + (x.recommend ? ' <span class="chip job-rec">추천채용</span>' : ''),
      `${esc(x.company)} · ${md(x.deadline)} 마감`)).join('') || '<p class="note">마감 전 공고가 없습니다.</p>';
  }).catch(() => $('#homeJobs').innerHTML = fail);
  campusOnce().then(({ items }) => {
    $('#homePrograms').innerHTML = items.slice(0, 4).map(x => row(x.url, x.applyTo ? ddayLabel(x.applyTo) : '<b class="dday">상시</b>',
      esc(x.title), `${esc(x.dept)}${x.applyTo ? ` · ${md(x.applyTo)} 신청 마감` : ''}`)).join('') || '<p class="note">지금 신청할 수 있는 프로그램이 없습니다.</p>';
  }).catch(() => $('#homePrograms').innerHTML = fail);
}
/* 마감 알림판: 채용공고·교내 프로그램 옆 ☆로 저장 (이 브라우저 localStorage).
   관심 직무 즐겨찾기(saved)와는 따로 둔다 (그쪽은 맞춤 과정·공고 추천에 쓰이므로).
   항목: { id, kind: 'job'|'program', title, org, deadline: 'YYYY-MM-DD' 또는 '', note: 마감 시각 등, url } */
const POST_KEY = 'sunbae-eodiga.saved-posts.v1';
let savedPosts = (() => {
  try { const v = JSON.parse(localStorage.getItem(POST_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => x && typeof x.id === 'string' && typeof x.title === 'string') : [] }
  catch (e) { return [] }
})();
const isPostSaved = id => savedPosts.some(x => x.id === id);
const jobPost = x => ({ id: 'job:' + x.key, kind: 'job', title: jobTitle(x), org: x.company, deadline: x.deadline || '', note: /^\d\d:\d\d$/.test(x.deadlineNote || '') ? x.deadlineNote : '', url: careerUrl(x.url) });
const programPost = x => ({ id: 'program:' + x.id, kind: 'program', title: x.title, org: x.dept, deadline: x.applyTo || '', note: '', url: careerUrl(x.url) });
function postStar(p) {
  const on = isPostSaved(p.id);
  return `<button type="button" class="fav-star post-star" data-save-post="${esc(JSON.stringify(p))}" aria-pressed="${on}" aria-label="${esc(p.title)} ${on ? '저장 해제' : '마감 알림판에 저장'}" title="${on ? '저장 해제' : '마감 알림판에 저장'}">${on ? '★' : '☆'}</button>`;
}
function setSavedPosts(list) {
  savedPosts = list;
  store.set(POST_KEY, JSON.stringify(savedPosts));
  document.querySelectorAll('[data-save-post]').forEach(b => {   // 화면에 보이는 ☆ 모두 새로
    let p; try { p = JSON.parse(b.dataset.savePost) } catch { return }
    const on = isPostSaved(p.id);
    b.setAttribute('aria-pressed', on); b.textContent = on ? '★' : '☆';
    b.title = on ? '저장 해제' : '마감 알림판에 저장'; b.setAttribute('aria-label', p.title + (on ? ' 저장 해제' : ' 마감 알림판에 저장'));
  });
  renderPostBoard();
  if (jobBoard.items) drawJobs();   // '☆ 저장한 공고' 개수·목록
}
const toggleSavedPost = p => setSavedPosts(isPostSaved(p.id) ? savedPosts.filter(x => x.id !== p.id) : [p, ...savedPosts]);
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
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${icsText('내일 마감: ' + p.title)}`, 'END:VALARM', 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }));
  a.download = '선배어디가_마감일.ics';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function renderPostBoard() {
  const today = todayKST(), list = [...savedPosts].sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  const upcoming = list.filter(p => p.deadline && p.deadline >= today);
  $('#postCount').textContent = list.length;
  $('#postBoard').innerHTML = list.map(p => {
    const past = p.deadline && p.deadline < today;
    const when = !p.deadline ? '<b class="dday">상시</b>' : past ? '<b class="dday past">마감</b>' : ddayLabel(p.deadline);
    return `<div class="now-item post-item${past ? ' past' : ''}"><span class="now-dday">${when}</span>`
      + `<span class="now-body"><a href="${esc(careerUrl(p.url))}" target="_blank" rel="noopener"><strong>${esc(p.title)}</strong></a>`
      + `<small>${p.kind === 'program' ? '교내 프로그램' : '채용공고'} · ${esc(p.org)}${p.deadline ? ` · ${md(p.deadline)}${p.note ? ' ' + esc(p.note) : ''} ${p.kind === 'program' ? '신청 ' : ''}마감` : ''}</small></span>`
      + `<span class="post-acts">${p.deadline && !past ? `<a class="text-button" href="${esc(gcalUrl(p))}" target="_blank" rel="noopener">구글 캘린더</a>` : ''}`
      + `<button type="button" class="fav-star" data-unsave-post="${esc(p.id)}" aria-pressed="true" aria-label="${esc(p.title)} 저장 해제" title="저장 해제">★</button></span></div>`;
  }).join('') || '<p class="saved-empty">채용·취업지원 화면의 수원대 채용공고나 교내 프로그램 오른쪽 ☆를 누르면 여기에 마감일이 모입니다.</p>';
  $('#postIcs').hidden = !upcoming.length;
  $('#postClear').hidden = !list.some(p => p.deadline && p.deadline < today);
}

/* 내 스펙 진단 (직무 가이드, 준비 로드맵 아래): 학점·토익·자격증을 위에서 고른 분야의 가상 선배들(renderRoadmap 과 같은 사례)과 비교.
   '상위 N%' = 선배 중 나보다 높은 사람의 비율 (같은 값은 절반으로 셈). 입력값은 이 브라우저에만 저장 */
const SPEC_KEY = 'sunbae-eodiga.spec.v1';
let spec = (() => { try { return JSON.parse(localStorage.getItem(SPEC_KEY) || '{}') || {} } catch (e) { return {} } })();
const certList = r => !r.certs || r.certs === '없음' ? [] : String(r.certs).split(',').map(c => c.trim()).filter(Boolean);
const topShare = (vals, mine) => { const hi = vals.filter(v => v > mine).length, eq = vals.filter(v => v === mine).length; return Math.max(1, Math.round((hi + eq / 2) / vals.length * 100)) };
function renderSpecCheck() {
  const g = GROUPS.find(x => x.id === state.group) || GROUPS[0];
  const R = SIM.filter(r => CASE_GROUP[r.job] === g.id), n = R.length;
  $('#specGroupName').textContent = g.name;
  if (!n) { $('#specCerts').innerHTML = ''; $('#specResult').innerHTML = '<p class="note">이 분야로 연결된 가상 사례가 없습니다.</p>'; return }
  const top = countTop(R.flatMap(certList), 6), mineCerts = new Set([...(spec.certs || []), ...String(spec.other || '').split(',').map(c => c.trim()).filter(Boolean)]);
  $('#specCerts').innerHTML = top.map(([c, k]) => `<button type="button" data-spec-cert="${esc(c)}" aria-pressed="${mineCerts.has(c)}">${esc(c)} <small>선배 ${Math.round(k / n * 100)}%</small></button>`).join('');
  const gpas = R.map(r => r.gpa).filter(v => typeof v === 'number'), toeics = R.map(r => r.toeic).filter(v => typeof v === 'number');
  const gpa = parseFloat(spec.gpa), toeic = parseInt(spec.toeic, 10);
  const okGpa = isFinite(gpa) && gpa > 0 && gpa <= 4.5, okToeic = isFinite(toeic) && toeic >= 10 && toeic <= 990;
  const have = top.filter(([c]) => mineCerts.has(c)), miss = top.filter(([c]) => !mineCerts.has(c));
  const mg = median(gpas), mt = median(toeics);
  const card = (k, v, d) => [k, v, d];
  $('#specResult').innerHTML = '<div class="kpis spec-kpis" id="specKpis"></div>';
  kpis($('#specKpis'), [
    okGpa ? card(`학점 ${gpa.toFixed(2)}`, `상위 <span class="hl">${topShare(gpas, gpa)}%</span>`, `가상 선배 ${gpas.length}명 중 · 선배 중앙값 ${mg.toFixed(2)}`)
      : card('학점', '—', '학점을 넣으면 선배들과 비교해 드려요'),
    okToeic ? card(`토익 ${toeic}점`, `상위 <span class="hl">${topShare(toeics, toeic)}%</span>`, `점수가 있는 선배 ${toeics.length}명 중 · 중앙값 ${mt}점`)
      : card('토익', '—', toeics.length ? `선배 ${Math.round(toeics.length / n * 100)}%가 점수 보유 · 중앙값 ${mt}점` : '이 분야 선배 중 토익 점수가 있는 사람이 없습니다'),
    card('자격증', `<span class="hl">${have.length}</span> / ${top.length}개`, '선배들이 많이 딴 자격증 중 보유'),
  ]);
  const tips = [];
  if (okGpa && gpa < mg) tips.push(`학점을 <b>${mg.toFixed(2)}</b> 이상으로 올리면 이 분야 선배 절반보다 높아집니다.`);
  if (okToeic && toeic < mt) tips.push(`토익을 <b>${mt}점</b> 이상으로 올리면 점수가 있는 선배 절반보다 높아집니다 (지금보다 ${mt - toeic}점).`);
  if (!okToeic && toeics.length / n >= .5) tips.push(`이 분야 선배 ${Math.round(toeics.length / n * 100)}%가 토익 점수를 냈습니다. 중앙값은 <b>${mt}점</b>입니다.`);
  if (miss.length) tips.push(`다음 자격증 후보: ${miss.slice(0, 2).map(([c, k]) => `<b>${esc(c)}</b> (선배 ${Math.round(k / n * 100)}%)`).join(', ')}`);
  if (okGpa && okToeic && gpa >= mg && toeic >= mt) tips.push('학점·토익 모두 이 분야 선배 중앙값 이상입니다. 준비 로드맵의 활동·포트폴리오에 집중해 보세요.');
  $('#specResult').insertAdjacentHTML('beforeend', tips.length ? `<ul class="spec-tips">${tips.map(t => `<li>${t}</li>`).join('')}</ul>` : '');
  $('#specResult').insertAdjacentHTML('beforeend', '<p class="note">가상 졸업생 사례(시연용)와 비교한 참고 값입니다. 실제 채용 기준이 아닙니다.</p>');
}
function saveSpec() {
  spec = { ...spec, gpa: $('#specGpa').value, toeic: $('#specToeic').value, other: $('#specOther').value };
  store.set(SPEC_KEY, JSON.stringify(spec));
  renderSpecCheck();
}
// 처음 온 사람 안내: 닫으면 이 브라우저에서는 다시 안 나온다
function initOnboard() {
  $('#onboard').hidden = store.get('sunbae-eodiga.onboard-closed') === '1';
  $('#onboardClose').onclick = () => { $('#onboard').hidden = true; store.set('sunbae-eodiga.onboard-closed', '1') };
}

function searchSaramin() {   // 수원대 공고 밖에서 더 찾고 싶을 때. 검색 칸의 낱말로 사람인 검색
  const q = $('#jobsQuery').value.trim();
  window.open(q ? 'https://www.saramin.co.kr/zf_user/search?searchword=' + encodeURIComponent(q) : 'https://www.saramin.co.kr/', '_blank', 'noopener');
}

/* ── 6. 이동(라우팅): 주소의 #home, #dept … 에 맞는 화면만 보인다 ─ */
const VIEWS = ['home', 'paths', 'dept', 'guide', 'links'];
let pendingScroll = null;   // 다른 화면으로 옮긴 뒤 스크롤할 대상
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  VIEWS.forEach(x => $('#v-' + x).hidden = x !== v);
  if (v === 'links' && !liveStarted) { liveStarted = true; initLive(); renderRecs(); loadJobs(); loadCampus(); }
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
    const sp = e.target.closest('[data-save-post]');
    if (sp) { toggleSavedPost(JSON.parse(sp.dataset.savePost)); return }
    const up = e.target.closest('[data-unsave-post]');
    if (up) { setSavedPosts(savedPosts.filter(x => x.id !== up.dataset.unsavePost)); return }
    const sc = e.target.closest('[data-spec-cert]');
    if (sc) { const c = sc.dataset.specCert, set = new Set(spec.certs || []); set.has(c) ? set.delete(c) : set.add(c); spec.certs = [...set]; saveSpec(); return }
    const o = e.target.closest('[data-open-favorite]');
    if (o) openSaved(saved.find(x => x.id === o.dataset.openFavorite));
    if (e.target.closest('[data-go-recs]')) navigateTo('links', '#recPanel');
    const go = e.target.closest('[data-go-view]');
    if (go) navigateTo(go.dataset.goView, go.dataset.goTarget);
  });
  $('#savedNav').onclick = $('#homeSavedGo').onclick = () => navigateTo('guide', '#savedPanel');
  $('#caseQuery').oninput = renderCases;
  $('#caseCompany').onchange = renderCases;
  $('#caseYear').onchange = renderCases;
  $('#caseReset').onclick = () => { $('#caseQuery').value = ''; $('#caseCompany').value = ''; $('#caseYear').value = ''; renderCases(); };
  $('#homeGo').onclick = () => { setDept($('#homeDept').value); location.hash = 'dept' };
  $('#recommend').onclick = recommend;
  ['#jobsType', '#jobsArea', '#jobsSort'].forEach(id => $(id).onchange = () => { jobBoard.all = false; drawJobs() });
  $('#jobsQuery').oninput = () => { jobBoard.all = false; drawJobs() };
  $('#jobsFilter').onclick = e => { const b = e.target.closest('button[data-tab]'); if (b) { jobBoard.tab = b.dataset.tab; jobBoard.all = false; drawJobs() } };
  $('#jobsMore').onclick = () => { jobBoard.all = !jobBoard.all; drawJobs() };
  $('#campusMore').onclick = () => { campus.all = !campus.all; drawCampus() };
  $('#postIcs').onclick = () => downloadIcs(savedPosts.filter(p => p.deadline && p.deadline >= todayKST()));
  $('#postClear').onclick = () => setSavedPosts(savedPosts.filter(p => !p.deadline || p.deadline >= todayKST()));
  ['#specGpa', '#specToeic', '#specOther'].forEach(id => { $(id).value = spec[id.slice(5).toLowerCase()] || ''; $(id).oninput = saveSpec });
  $('#saraminGo').onclick = searchSaramin;
  $('#programsOffice').onchange = () => { $('#programsCenter').value = ''; loadPrograms() };
  $('#programsCenter').onchange = () => { live.programs.all = false; drawLive('programs') };
  $('#trainingArea1').onchange = () => { fillArea2(); loadTraining() };
  $('#trainingArea2').onchange = loadTraining;
  $('#trainingForm').onsubmit = e => { e.preventDefault(); loadTraining() };
  ['programs', 'training'].forEach(k => $('#' + k + 'More').onclick = () => { live[k].all = !live[k].all; drawLive(k) });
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
  fillDeptSelect($('#deptSel')); fillDeptSelect($('#guideDept'));
  bindEvents();
  renderDept(); renderPaths(); renderGuide(); renderSpec(); fillDeptSelect($('#homeDept')); renderHome(); fillStats(); renderSaved(); renderHomeNow(); renderPostBoard(); initOnboard();
  $('#appStatus').hidden = true;
  route();
}
init();
