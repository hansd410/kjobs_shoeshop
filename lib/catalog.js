// 서버에서 쓰는 상품 가격표. 결제 금액은 항상 여기서 계산합니다.
// (브라우저가 보낸 가격은 믿지 않습니다. index.html의 상품 목록과 이름·가격·색상 순서를 맞춰 주세요.)

export const PRODUCTS = {
  1: { name: '런웨이 프로', brand: 'Runlab', price: 119000, colors: ['화이트/레드', '블랙/라임'] },
  2: { name: '템포 라이트', brand: 'Runlab', price: 99000, colors: ['스카이', '그레이'] },
  3: { name: '하이코트 92', brand: 'Courtside', price: 159000, colors: ['화이트/로열', '블랙/레드'] },
  4: { name: '리바운드 로우', brand: 'Courtside', price: 119000, colors: ['화이트/그린', '세일/브라운'] },
  5: { name: '클라우드 청키', brand: 'Moa', price: 99000, colors: ['크림', '라벤더'] },
  6: { name: '데일리 캔버스', brand: 'Moa', price: 59000, colors: ['내추럴', '네이비', '레드'] },
  7: { name: '릿지 트레일 WP', brand: 'Fieldtrip', price: 169000, colors: ['올리브', '샌드'] },
  8: { name: '패스파인더', brand: 'Fieldtrip', price: 139000, colors: ['스톤'] },
  9: { name: '킥플립 하이', brand: 'Ollie Co.', price: 89000, colors: ['블랙/화이트', '머스터드'] },
  10: { name: '그라인드 로우', brand: 'Ollie Co.', price: 69000, colors: ['버건디', '포레스트'] },
  11: { name: '마라톤 엘리트', brand: 'Runlab', price: 239000, colors: ['볼트 오렌지', '아이스'] },
  12: { name: '레트로 72', brand: 'Moa', price: 109000, colors: ['탠/그린', '그레이/블루'] },
};

export const FREE_SHIPPING_FROM = 70000;
export const SHIPPING_FEE = 3000;
const SIZES = new Set(Array.from({ length: 13 }, (_, i) => 230 + i * 5));

// 장바구니 [{id, cw, size, qty}] → 검증된 주문 줄 목록
export function priceCart(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 20) throw new Error('장바구니가 비어 있거나 너무 많아요.');
  const lines = items.map((it) => {
    const p = PRODUCTS[Number(it?.id)];
    const cw = Number(it?.cw), size = Number(it?.size), qty = Number(it?.qty);
    if (!p || !Number.isInteger(cw) || !p.colors[cw] || !SIZES.has(size) || !Number.isInteger(qty) || qty < 1 || qty > 9) {
      throw new Error('장바구니에 잘못된 상품이 있어요.');
    }
    return { id: Number(it.id), name: p.name, color: p.colors[cw], cw, size, qty, unit: p.price };
  });
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const shipping = subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
  return { lines, subtotal, shipping, total: subtotal + shipping };
}
