// POST /api/checkout  { items: [{ id, cw, size, qty }] }
// 서버 가격표로 금액을 계산해 Stripe Checkout 결제 페이지를 만들고, 그 주소를 돌려줍니다.
import { priceCart } from '../lib/catalog.js';
import { getStripe, siteOrigin } from '../lib/stripe.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST만 허용돼요.' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }

  let order;
  try { order = priceCart(body?.items); }
  catch (e) { return res.status(400).json({ ok: false, error: e.message }); }

  let stripe;
  try { stripe = getStripe(); }
  catch (e) { console.error('stripe config', e.message); return res.status(500).json({ ok: false, error: '결제 설정이 아직 끝나지 않았어요.' }); }

  const origin = siteOrigin(req);
  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      locale: 'ko',
      line_items: order.lines.map((l) => ({
        quantity: l.qty,
        price_data: {
          currency: 'krw', // 원화는 소수점이 없는 통화라 금액을 원 단위 그대로 넣습니다.
          unit_amount: l.unit,
          product_data: { name: l.name, description: `${l.color} · ${l.size}mm` },
        },
      })),
      shipping_address_collection: { allowed_countries: ['KR'] },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          display_name: order.shipping ? '기본 배송' : '무료 배송 (7만원 이상)',
          fixed_amount: { amount: order.shipping, currency: 'krw' },
          delivery_estimate: { minimum: { unit: 'business_day', value: 1 }, maximum: { unit: 'business_day', value: 3 } },
        },
      }],
      phone_number_collection: { enabled: true },
      metadata: { items: order.lines.map((l) => `${l.id}:${l.cw}:${l.size}:${l.qty}`).join(',') },
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancel`,
    });
    return res.status(200).json({ ok: true, url: session.url });
  } catch (e) {
    console.error('checkout session failed', e.type || '', e.message);
    return res.status(502).json({ ok: false, error: '결제 페이지를 열지 못했어요. 잠시 후 다시 시도해 주세요.' });
  }
}
