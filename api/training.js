// Vercel 서버리스 함수: 고용24 국민내일배움카드 훈련과정 조회 (인증키는 환경변수 WORK24_AUTH_KEY)
// 요청 주소·파라미터는 고용24 승인 화면의 명세서와 다르면 아래 BASE/params만 수정하세요.
const BASE = 'https://www.work24.go.kr/cm/openApi/call/hr/callOpenApiSvcInfo310L01.do';

const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');

module.exports = async (req, res) => {
  const key = process.env.WORK24_AUTH_KEY;
  if (!key) return res.status(500).json({ error: 'WORK24_AUTH_KEY 환경변수가 없습니다.' });

  const { q = '', area = '41', page = '1', size = '20' } = req.query;
  const today = new Date();
  const end = new Date(today); end.setMonth(end.getMonth() + 3);

  const p = new URLSearchParams({
    authKey: key,
    returnType: 'JSON',
    outType: '1',
    pageNum: String(Math.max(1, parseInt(page) || 1)),
    pageSize: String(Math.min(50, parseInt(size) || 20)),
    srchTraStDt: ymd(today),
    srchTraEndDt: ymd(end),
    sort: 'ASC',
    sortCol: '2',
    srchTraArea1: String(area).slice(0, 4),
  });
  if (q) p.set('srchTraProcessNm', String(q).slice(0, 50));

  try {
    const r = await fetch(`${BASE}?${p}`);
    const text = await r.text();
    let data;
    try { data = JSON.parse(text); } catch { return res.status(502).json({ error: '고용24 응답을 해석하지 못했습니다.', raw: text.slice(0, 300) }); }
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
    res.status(200).json(data);
  } catch (e) {
    res.status(502).json({ error: '고용24 호출 실패' });
  }
};
