import Stripe from 'stripe';

// STRIPE_SECRET_KEY 가 sk_test_ 로 시작할 때만 동작합니다.
// 실제 결제(sk_live_)로 바꿀 때는 STRIPE_ALLOW_LIVE=true 를 함께 넣어야 합니다.
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  if (!key) throw new Error('STRIPE_SECRET_KEY가 없어요.');
  const live = key.startsWith('sk_live_') || key.startsWith('rk_live_');
  if (live && process.env.STRIPE_ALLOW_LIVE !== 'true') throw new Error('라이브 키는 STRIPE_ALLOW_LIVE=true일 때만 사용할 수 있어요.');
  return new Stripe(key);
}

export function siteOrigin(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}
