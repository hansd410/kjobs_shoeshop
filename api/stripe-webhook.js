// POST /api/stripe-webhook  (Stripe가 호출)
// 결제가 완료되면 서명을 확인한 뒤, 운영자에게 새 주문 알림 메일을 Resend로 보냅니다.
// 필요한 환경 변수: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (whsec_...)
// 주문 알림 메일(선택): RESEND_API_KEY, COMPLAINT_TO, COMPLAINT_FROM
import { getStripe } from '../lib/stripe.js';
import { PRODUCTS } from '../lib/catalog.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => `${Number(n || 0).toLocaleString('ko-KR')}원`;

async function notifyOrder(s) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.COMPLAINT_TO || process.env.COMPLIAINT_TO || process.env.INQUIRY_TO;
  const from = process.env.COMPLAINT_FROM || process.env.MAIL_FROM;
  if (!key || !to || !from) return console.log('order paid (mail not configured)', s.id);

  const items = String(s.metadata?.items || '').split(',').filter(Boolean).map((x) => {
    const [id, cw, size, qty] = x.split(':').map(Number);
    const p = PRODUCTS[id];
    return p ? `${p.name} · ${p.colors[cw] || ''} · ${size}mm × ${qty}` : x;
  });
  const ship = s.collected_information?.shipping_details || s.shipping_details || {};
  const a = ship.address || {};
  const addr = [a.postal_code, a.state, a.city, a.line1, a.line2].filter(Boolean).join(' ');
  const no = `ST-${s.id.slice(-8).toUpperCase()}`;
  const mode = s.livemode ? '' : '[테스트] ';
  const html = `<div style="font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;font-size:15px;line-height:1.6;color:#141414">
<h2 style="margin:0 0 12px">${mode}새 주문이 결제됐어요 (${esc(no)})</h2>
<p><b>결제 금액</b> ${esc(won(s.amount_total))}<br><b>주문자</b> ${esc(s.customer_details?.name || ship.name || '')} · ${esc(s.customer_details?.email || '')} · ${esc(s.customer_details?.phone || '')}<br>
<b>받는 분</b> ${esc(ship.name || '')}<br><b>주소</b> ${esc(addr)}</p>
<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>
<p style="color:#6b6b6b;font-size:13px">Stripe 결제 ID: ${esc(s.payment_intent || s.id)}</p></div>`;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `order-${s.id}` },
    body: JSON.stringify({
      from, to: to.split(',').map((x) => x.trim()).filter(Boolean),
      reply_to: s.customer_details?.email || undefined,
      subject: `${mode}[주문] ${no} · ${won(s.amount_total)}`,
      html, text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    }),
  });
  if (!r.ok) console.error('order mail failed', r.status, await r.text().catch(() => ''));
}

// Vercel 권장 방식: Web Request 핸들러로 원본 본문을 그대로 읽어 서명을 확인합니다.
export async function POST(request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) { console.error('Missing env: STRIPE_WEBHOOK_SECRET'); return new Response('not configured', { status: 500 }); }

  let event;
  try {
    const raw = await request.text();
    event = getStripe().webhooks.constructEvent(raw, request.headers.get('stripe-signature'), secret);
  } catch (e) {
    console.error('webhook verify failed', e.message);
    return new Response(`Webhook Error: ${e.message}`, { status: 400 });
  }

  try {
    const s = event.data.object;
    if ((event.type === 'checkout.session.completed' && s.payment_status === 'paid') || event.type === 'checkout.session.async_payment_succeeded') {
      // TODO: 실제 운영 시 여기서 주문을 DB에 저장하고 재고를 줄이세요.
      await notifyOrder(s);
    }
  } catch (e) {
    console.error('webhook handling failed', e.message);
  }
  return Response.json({ received: true });
}
