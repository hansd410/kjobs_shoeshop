// Vercel 서버리스 함수: POST /api/inquiry
// 고객 문의를 받아 Resend로 ① 운영자에게 문의 메일, ② 고객에게 접수 안내 메일을 보냅니다.
//
// 필요한 환경 변수 (Vercel → Project → Settings → Environment Variables)
//   RESEND_API_KEY  Resend API 키 (re_로 시작)
//   COMPLAINT_TO    문의를 받을 운영자 이메일 (쉼표로 여러 개 가능)
//                   철자가 다른 COMPLIAINT_TO, 이전 이름 INQUIRY_TO도 읽습니다.
//   COMPLAINT_FROM  보내는 주소. 예: "STRIDE 고객센터 <support@yourdomain.com>"
//                   Resend에서 인증한 도메인의 주소여야 합니다. (이전 이름 MAIL_FROM도 읽습니다.)
//   ALLOWED_ORIGIN  (선택) 다른 도메인에서 이 API를 부를 때 허용할 출처. 예: https://shop.example.com

const RESEND_URL = 'https://api.resend.com/emails';
const TYPES = ['상품·사이즈', '주문·배송', '교환·반품', '기타'];
const LIMITS = { name: 40, email: 120, product: 80, order: 40, title: 60, body: 1000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const oneLine = (s) => s.replace(/[\r\n]+/g, ' ');

// 한국 시간 기준 접수번호와 접수 시각
function stamp() {
  const kst = new Date(Date.now() + 9 * 3600 * 1000);
  const p2 = (n) => String(n).padStart(2, '0');
  const ymd = `${kst.getUTCFullYear()}${p2(kst.getUTCMonth() + 1)}${p2(kst.getUTCDate())}`;
  const rand = Math.floor(Math.random() * 9000) + 1000;
  return {
    no: `Q${ymd}-${rand}`,
    at: `${kst.getUTCFullYear()}-${p2(kst.getUTCMonth() + 1)}-${p2(kst.getUTCDate())} ${p2(kst.getUTCHours())}:${p2(kst.getUTCMinutes())} (KST)`,
  };
}

export function validate(raw) {
  const d = {
    type: clean(raw.type, 20),
    name: clean(raw.name, LIMITS.name),
    email: clean(raw.email, LIMITS.email),
    product: clean(raw.product, LIMITS.product),
    order: clean(raw.order, LIMITS.order),
    title: clean(raw.title, LIMITS.title),
    body: clean(raw.body, LIMITS.body),
  };
  const errors = [];
  if (!TYPES.includes(d.type)) errors.push('문의 유형');
  if (!d.name) errors.push('이름');
  if (!EMAIL_RE.test(d.email)) errors.push('이메일');
  if (!d.title) errors.push('제목');
  if (d.body.length < 5) errors.push('문의 내용');
  if (raw.agree !== true) errors.push('개인정보 수집 동의');
  return { d, errors };
}

const row = (k, v) =>
  `<tr><th align="left" style="padding:6px 12px 6px 0;color:#6b6b6b;font-weight:500;white-space:nowrap;vertical-align:top">${k}</th><td style="padding:6px 0">${v}</td></tr>`;

function adminMail(d, s) {
  const html = `<div style="font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:15px;color:#141414;max-width:600px">
<h2 style="margin:0 0 12px">새 고객 문의가 접수됐어요</h2>
<table style="border-collapse:collapse;font-size:15px">
${row('접수번호', esc(s.no))}${row('접수 시각', esc(s.at))}${row('유형', esc(d.type))}
${row('이름', esc(d.name))}${row('이메일', `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>`)}
${row('관련 상품', esc(d.product || '-'))}${row('주문번호', esc(d.order || '-'))}${row('제목', esc(d.title))}
</table>
<div style="margin-top:16px;padding:16px;background:#f4f3f0;border-radius:10px;white-space:pre-wrap;line-height:1.6">${esc(d.body)}</div>
<p style="color:#6b6b6b;font-size:13px">이 메일에 바로 답장하면 고객(${esc(d.email)})에게 전달돼요.</p></div>`;
  const text = `새 고객 문의\n접수번호: ${s.no}\n접수 시각: ${s.at}\n유형: ${d.type}\n이름: ${d.name}\n이메일: ${d.email}\n관련 상품: ${d.product || '-'}\n주문번호: ${d.order || '-'}\n제목: ${d.title}\n\n${d.body}`;
  return { subject: oneLine(`[문의·${d.type}] ${d.title} (${s.no})`), html, text };
}

function customerMail(d, s) {
  const html = `<div style="font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:15px;color:#141414;max-width:600px;line-height:1.6">
<p style="font-weight:800;font-size:20px;margin:0 0 16px">STRIDE</p>
<h2 style="margin:0 0 8px">${esc(d.name)}님, 문의가 접수됐어요</h2>
<p style="margin:0 0 16px">평일 10시~18시, 영업일 기준 1일 안에 이 메일 주소로 답변드릴게요.</p>
<table style="border-collapse:collapse;font-size:15px">
${row('접수번호', `<b>${esc(s.no)}</b>`)}${row('접수 시각', esc(s.at))}${row('유형', esc(d.type))}${row('제목', esc(d.title))}
</table>
<div style="margin-top:16px;padding:16px;background:#f4f3f0;border-radius:10px;white-space:pre-wrap">${esc(d.body)}</div>
<p style="color:#6b6b6b;font-size:13px;margin-top:20px">이 메일은 발신 전용이 아니에요. 추가로 전할 내용이 있으면 이 메일에 답장해 주세요.</p></div>`;
  const text = `${d.name}님, 문의가 접수됐어요.\n평일 10시~18시, 영업일 기준 1일 안에 답변드릴게요.\n\n접수번호: ${s.no}\n접수 시각: ${s.at}\n유형: ${d.type}\n제목: ${d.title}\n\n${d.body}`;
  return { subject: oneLine(`[STRIDE] 문의가 접수됐어요 (${s.no})`), html, text };
}

async function send(key, payload, idemKey) {
  const r = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idemKey },
    body: JSON.stringify(payload),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Resend ${r.status}: ${json.message || json.name || 'unknown error'}`);
  return json.id;
}

export default async function handler(req, res) {
  const origin = process.env.ALLOWED_ORIGIN;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST만 허용돼요.' });

  const env = process.env;
  const key = env.RESEND_API_KEY;
  const to = env.COMPLAINT_TO || env.COMPLIAINT_TO || env.INQUIRY_TO;
  const from = env.COMPLAINT_FROM || env.MAIL_FROM;
  if (!key || !to || !from) {
    const missing = [!key && 'RESEND_API_KEY', !to && 'COMPLAINT_TO', !from && 'COMPLAINT_FROM'].filter(Boolean);
    console.error('Missing env:', missing.join(', '));
    return res.status(500).json({ ok: false, error: '메일 설정이 아직 끝나지 않았어요.' });
  }

  let raw = req.body;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { raw = null; }
  }
  if (!raw || typeof raw !== 'object') return res.status(400).json({ ok: false, error: '잘못된 요청이에요.' });

  // 스팸 봇 방지: 화면에 보이지 않는 website 칸이 채워져 있으면 조용히 성공 처리
  if (raw.website) return res.status(200).json({ ok: true, no: stamp().no });

  const { d, errors } = validate(raw);
  if (errors.length) return res.status(400).json({ ok: false, error: `${errors.join(', ')}을(를) 확인해 주세요.`, fields: errors });

  const s = stamp();
  const a = adminMail(d, s);
  try {
    await send(key, {
      from, to: to.split(',').map((x) => x.trim()).filter(Boolean),
      reply_to: d.email, subject: a.subject, html: a.html, text: a.text,
      tags: [{ name: 'kind', value: 'inquiry' }],
    }, `${s.no}-admin`);
  } catch (e) {
    console.error('admin mail failed', e.message);
    return res.status(502).json({ ok: false, error: '문의를 보내지 못했어요. 잠시 후 다시 시도해 주세요.' });
  }

  // 고객 접수 안내 메일: 실패해도 문의 자체는 접수된 것으로 처리
  let confirmSent = true;
  const c = customerMail(d, s);
  try {
    await send(key, {
      from, to: [d.email], reply_to: to.split(',')[0].trim(),
      subject: c.subject, html: c.html, text: c.text,
      tags: [{ name: 'kind', value: 'inquiry-confirm' }],
    }, `${s.no}-customer`);
  } catch (e) {
    confirmSent = false;
    console.error('confirmation mail failed', e.message);
  }

  return res.status(200).json({ ok: true, no: s.no, at: s.at, confirmSent });
}
