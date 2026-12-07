// GET /api/checkout-status?session_id=cs_...
// 결제를 마치고 돌아온 고객에게 보여줄 주문 결과를 Stripe에서 확인합니다.
import { getStripe } from '../lib/stripe.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET만 허용돼요.' });
  const id = String(req.query?.session_id || '');
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return res.status(400).json({ ok: false, error: '잘못된 결제 번호예요.' });
  try {
    const s = await getStripe().checkout.sessions.retrieve(id);
    return res.status(200).json({
      ok: true,
      paid: s.payment_status === 'paid',
      status: s.payment_status,
      total: s.amount_total,
      email: s.customer_details?.email || '',
      name: s.collected_information?.shipping_details?.name || s.customer_details?.name || '',
      orderNo: `ST-${s.id.slice(-8).toUpperCase()}`,
      test: !s.livemode,
    });
  } catch (e) {
    console.error('session lookup failed', e.message);
    return res.status(404).json({ ok: false, error: '결제 정보를 찾지 못했어요.' });
  }
}
