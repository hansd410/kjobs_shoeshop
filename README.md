# STRIDE 운동화 스토어

운동화를 조회하고 구매할 수 있는 쇼핑몰 페이지입니다. 고객 문의는 Resend 이메일로 받고, 결제는 Stripe Checkout(테스트 모드)으로 처리합니다.

## 구성
| 파일 | 역할 |
| --- | --- |
| `index.html` | 쇼핑몰 페이지 (상품 목록·필터·상세·장바구니·주문·고객 문의) |
| `api/inquiry.js` | Vercel 서버리스 함수 `POST /api/inquiry` — Resend로 문의 메일과 접수 안내 메일 발송 |
| `api/checkout.js` | `POST /api/checkout` — 서버 가격표로 금액을 다시 계산해 Stripe 결제 페이지 생성 |
| `api/checkout-status.js` | `GET /api/checkout-status` — 결제 후 돌아온 고객에게 결제 결과 표시 |
| `api/stripe-webhook.js` | `POST /api/stripe-webhook` — 결제 완료 시 Stripe가 호출, 운영자에게 주문 알림 메일 발송 |
| `lib/catalog.js` | 서버용 상품 가격표 (`index.html`의 상품 목록과 맞춰야 함) |
| `.env.example` | 필요한 환경 변수 목록 |

## 기능
- 카테고리 필터, 사이즈 필터(재고 있는 상품만), 검색, 정렬
- 색상(컬러웨이) 선택, 상품 상세(사이즈·수량 선택, 품절 표시)
- 장바구니(수량 변경·삭제, 7만원 이상 무료배송), 주문/결제 폼, 주문 완료 화면
- 고객 문의(플로팅 버튼·헤더·상품 상세에서 열기, 입력 검증, 접수 완료 화면)

## 문의 메일 흐름
1. 고객이 문의를 제출하면 페이지가 `/api/inquiry`로 내용을 보냅니다.
2. 서버가 입력을 다시 검증하고 접수번호(`Q20261207-1234` 형식)를 만듭니다.
3. Resend로 **운영자에게 문의 메일**을 보냅니다. 답장하면 고객에게 바로 갑니다(reply-to = 고객 이메일).
4. 이어서 **고객에게 접수 안내 메일**을 보냅니다. 이 메일이 실패해도 문의는 접수된 것으로 처리하고, 화면에 안내합니다.

봇 방지용 숨김 입력칸(honeypot)이 있고, 메일 본문의 사용자 입력은 모두 HTML 이스케이프됩니다.

## 배포 (Vercel)
1. [Resend](https://resend.com)에서 API 키를 만들고, **Domains**에서 보내는 도메인을 인증합니다.
   - 도메인 인증 전에는 `onboarding@resend.dev`로 **본인 Resend 계정 이메일에만** 보낼 수 있어서, 고객 안내 메일은 발송되지 않습니다.
2. [Vercel](https://vercel.com)에서 **Add New → Project**로 이 저장소를 가져옵니다. 빌드 설정은 기본값 그대로 두면 됩니다.
3. **Settings → Environment Variables**에 `RESEND_API_KEY`, `COMPLAINT_TO`(문의 받을 이메일), `COMPLAINT_FROM`(보내는 주소)을 넣고 다시 배포합니다.
4. 배포된 주소에서 문의를 넣어 운영자 메일과 고객 안내 메일이 오는지 확인합니다.

## Stripe 테스트 결제
흐름: 장바구니 **주문하기** → `/api/checkout`이 Stripe Checkout 페이지를 만들고 이동 → 고객이 카드·배송지 입력 → `/?checkout=success`로 돌아와 결제 완료 화면 → Stripe가 `/api/stripe-webhook`을 호출해 운영자에게 주문 메일 발송.

- 결제 금액은 브라우저가 아니라 서버의 `lib/catalog.js`로 계산합니다. 7만원 이상이면 배송비 0원, 아니면 3,000원.
- `sk_test_` 키로만 동작합니다. 실제 결제(`sk_live_`)로 바꿀 때는 `STRIPE_ALLOW_LIVE=true`도 넣어야 합니다.
- 테스트 카드: `4242 4242 4242 4242`, 만료일은 미래 날짜, CVC는 아무 3자리. 실패 테스트는 `4000 0000 0000 0002`.

설정
1. Stripe 대시보드를 **테스트 모드(Sandbox)**로 두고 **Developers → API keys**에서 Secret key(`sk_test_...`)를 복사해 Vercel 환경 변수 `STRIPE_SECRET_KEY`에 넣습니다.
2. **Developers → Webhooks → Add destination**에서 주소 `https://<배포 주소>/api/stripe-webhook`, 이벤트 `checkout.session.completed`와 `checkout.session.async_payment_succeeded`를 선택합니다.
3. 만들어진 웹훅의 **Signing secret**(`whsec_...`)을 Vercel 환경 변수 `STRIPE_WEBHOOK_SECRET`에 넣고 Redeploy합니다.

> 운영 전 할 일: 주문을 DB에 저장하고 재고를 관리하세요(`api/stripe-webhook.js`의 TODO). 지금 재고(품절 사이즈)는 화면에서만 표시됩니다.

> GitHub Pages는 서버 함수를 실행할 수 없어서 문의 메일 기능은 동작하지 않습니다. 로컬 파일이나 Claude 미리보기에서는 데모 모드로 동작해 메일을 보내지 않습니다.

## 로컬 실행
```bash
npm i -g vercel
cp .env.example .env.local   # 값 채우기
vercel dev
```

> 상품·가격은 예시 데이터이며 실제 결제는 이루어지지 않습니다.
