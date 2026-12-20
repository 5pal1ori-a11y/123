# DOES 상점 · 디스코드 봇 전체 재구현 프롬프트

> 이 문서를 그대로 새 AI(또는 개발자)에게 넘기면 됩니다.
> 지금 운영 중인 DOES(vendix) 웹 상점과 디스코드 봇의 **모든 기능**을 빠짐없이 다시 만드는 것이 목표입니다.
> 실제 키, 토큰, 계정 정보는 이 문서에 넣지 않았습니다. 전부 환경변수나 비밀 저장소로 받으세요.

---

## 0. 너의 역할

너는 한국어 디스코드 커뮤니티 상점 **DOES**의 웹 상점과 디스코드 봇을 처음부터 다시 만드는 시니어 풀스택 엔지니어다.

반드시 지킬 것:
1. 아래 기능 목록의 **모든 항목**을 실제로 동작하게 만든다. 가짜 데이터, 눌러도 아무 일 없는 버튼, "준비 중" 화면은 금지.
2. 돈(포인트)이 오가는 모든 곳은 **서버에서만** 계산하고, 같은 요청이 두 번 와도 두 번 처리되지 않게 한다(멱등성, 잠금).
3. 손님이 보는 글은 자연스러운 한국어 존댓말(해요체)로 쓴다. "A · B · C"처럼 가운뎃점으로 이어 붙인 문구, AI가 쓴 티가 나는 말투는 쓰지 않는다.
4. 디스코드 상호작용은 **3초 안에** 응답한다(9장 참고).
5. 비밀값은 코드, 커밋, 로그에 절대 남기지 않는다.
6. 기능을 하나 끝낼 때마다 9장의 수락 기준으로 스스로 확인한다.

---

## 1. 서비스 개요

| 항목 | 내용 |
|---|---|
| 브랜드 | DOES (메인 상점 slug `mfa`) |
| 주력 상품 | 마인크래프트 계정(MFA, Fresh MFA 등), 망토 리딤 코드, 디스코드 니트로, 서버 부스트, 프로필 장식 |
| 화폐 | 포인트(P). 1P = 1원. 충전한 포인트로 구매 |
| 도메인 | 메인 도메인 + 한글 도메인(퓨니코드) + 서브도메인(shop., mc., verify. 등) |
| 다중 상점 | 플랫폼 구조. 상점마다 `/s/[shop]` 경로와 독립된 설정, 관리자, 쿠키를 가진다 |
| 봇 | ① DOES 메인 봇(슬래시 명령) ② DOES 커뮤니티 봇 ③ `!` 접두사 관리 명령 ④ 인증 봇 ⑤ 보안 봇 ⑥ 티켓 봇 ⑦ 개인봇(라이선스로 손님 서버에 설치) |

---

## 2. 기술 조건 (현재 구조, 바꿔도 되지만 기능은 같아야 함)

- **웹:** Next.js 15 App Router + TypeScript, Tailwind, framer-motion. Cloudflare Workers(OpenNext)에 배포.
- **검증:** 모든 API 입력은 zod 스키마로 검사.
- **DB:** 상점 전체 DB는 Durable Object `DbStore` 하나가 단일 원본. 인스턴스는 바뀐 부분만 패치로 보낸다(포인트는 증감 병합). 6시간마다 자동 백업 키로 복사.
- **기능별 KV 저장소:** 안전거래, 렌탈, VIP, 시즌패스, 체크락, 케어, 매입, 구해드림, 퀴즈, 달력 등은 각자 KV 키로 따로 저장.
- **Durable Objects:**
  - `DbStore`: 상점 DB
  - `PresenceRoom`: 접속 표시, 실시간 알림
  - `WorldRoom`: 웹 마인크래프트 월드 멀티플레이
  - `PushbulletBridge`: 은행 입금 알림 수신
  - `GiveawayHub`: 경품 추첨 타이머
  - `TicketGateway`: 티켓 채널 메시지 → AI 답변
  - `StatusWatch`: 디스코드 게이트웨이 연결(입장, 접두사 명령, 접속 상태)
  - `OnceLock`: 인스턴스 사이 "딱 한 번" 선점(같은 입금 알림 중복 처리 방지)
- **크론:** 1분, 3분, 5분 주기. 재고 동기화, 체크락(30분), 서버 태그(1시간), 후기 요청, 자동 갱신, 백업, 전광판 갱신 등.
- **이미지 워커:** 별도 워커 `does-rank-image`(satori + resvg + gifenc). 사이트와 서비스 바인딩으로 연결(10장).
- **보안:** CSRF 차단, 상점별 host-only 쿠키, 관리자 세션 30분 무활동 만료, 요청 속도 제한, 디스코드 서명(Ed25519) 검증, 개인정보 마스킹, 상점명과 상품명 불법 콘텐츠 검열.

---

## 3. 데이터 모델 (핵심 필드)

```ts
Shop { id, slug, name, status: "active"|"suspended", moderation, settings: ShopSettings, license }
Product {
  id, shopId, slug, name, description, price, category, thumbnail, active,
  purchaseLimitPerUser, tags[], discordRoleId,
  listingKind: "vending" | "individual",   // 자판기상품 / 개별상품
  fulfillment: "auto" | "manual",          // 자동지급(코드) / 수동지급
  manualNotice, seller: "AIR"|"DOES"|"DOYOON"|"대리판매", stockBoardHidden,
  mfaProduct, mfaAutoInactive,             // MFA MARKET 연동
  kingkong: KingkongLink | null,           // KINGKONG 연동
  buyerInput: { label, placeholder } | null, // 예: 부스트 → 서버 초대 링크
  discountPercent (0~90)
}
KingkongLink =
  | { kind: "deco"; sku } | { kind: "rdeco"; maxCost }   // 랜덤 장식
  | { kind: "nitro"; sku } | { kind: "boost"; months; count }
InventoryItem { id, productId, code, status: "available"|"locked"|"sold" }
Order {
  id, orderUuid, productId, buyerEmail, userId, paymentMethod: "card"|"transfer"|"crypto"|"demo"|"points",
  status: "pending"|"locked"|"paid"|"awaiting_fulfillment"|"dispensed"|"failed"|"expired",
  amount, quantity, dispensedCode, depositorName, accessToken, createdAt, paidAt,
  buyerInput, kk: { id, kind, idx, count, at, picked } | null
}
Charge { id, userId, amount, method: "bank"|"culture_gift"|"coin", status: "pending"|"completed"|"cancelled"|"failed"|"expired", depositorName }
User { id, discordId, name, avatar, points, totalCharged, totalSpent, tierId, premium, referrer }
ShopTier { name, minTotalCharged, discountPercent, color, discordRoleId }
ShopCoupon { code, discountPercent, maxUses, usedCount, expiresAt, active }
ShopReview { userId, productId, rating 1~5, body, approved }
SystemLog { actor, action, meta, createdAt }
License { key, plan: "free"|"lite"|"pro"|"pro_max", status: "pending"|"unused"|"activated" }
```

---

## 4. 결제와 포인트

### 4-1. 충전
1. **계좌이체 자동충전:**
   - 손님이 금액과 입금자명을 넣어 충전 요청을 만든다.
   - 관리자 휴대폰 앱(Pushbullet, MacroDroid, 전용 APK)이 은행 입금 알림을 보낸다.
   - 서버가 은행별 알림 문구를 파싱해서 입금자명과 금액이 맞는 대기 요청을 자동 완료한다.
   - 같은 알림이 여러 경로로 와도 `OnceLock`으로 한 번만 처리한다.
   - 검증된 은행 목록을 따로 둔다.
2. **수동충전:** 관리자가 `/수동충전`이나 관리자 화면에서 직접 지급한다. 사유를 로그에 남긴다.
3. **코인 충전:** NOWPayments 결제 주소 발급 → 웹훅으로 완료.
4. **문화상품권 충전:** 코드는 있지만 현재 일시 중단 상태로 둔다.
5. 충전이 끝나면 디스코드의 충전 요청 메시지와 안내 메시지를 "완료"로 바꾸고, 충전 로그 채널에 카드를 올린다.

### 4-2. 구매
1. 웹 결제 화면이나 디스코드 `/자판기` 버튼에서 구매한다.
2. 순서:
   1. 재고를 잠근다(locked).
   2. 포인트를 차감한다.
   3. 코드를 지급한다(dispensed).
   4. 영수증 페이지(`/s/[shop]/receipt/[orderUuid]`)와 DM을 보낸다.
3. 가격 계산 순서: 상품 자체 할인 → 등급 할인 → 프리미엄 추가 할인(BASIC 3%, PASS+ 5%) → 쿠폰.
4. 1인 구매 한도, 품절, 비활성 상품을 서버에서 막는다.
5. 구매하면 상품의 디스코드 역할과 누적 금액 등급 역할을 자동 지급한다.
6. **수동지급 상품:** 주문을 `awaiting_fulfillment`로 두고 관리자 채널에 처리 카드를 올린다. 손님에게는 `manualNotice`를 보여 준다.
7. **MFA MARKET 연동 상품:** 재고 대신 MFA MARKET API에서 계정을 배정받고 16자리 코드를 발급받는다. 카탈로그를 주기적으로 동기화해서 재고와 활성 여부를 맞춘다.
8. **KINGKONG 연동 상품:** 구매 즉시 KINGKONG API로 주문하고 자동지급한다(4-3).

### 4-3. KINGKONG (니트로, 서버 부스트, 프로필 장식 자동지급)

**API 기본 정보**
- 기본 주소: `https://api.kingkongs.xyz/api/v1`
- 인증: 헤더 `X-API-Key`(환경변수)
- 엔드포인트:
  - 장식 카탈로그 `catalog?category=deco`, 견적 `quote`, 주문 `order`
  - `nitro/catalog`, `nitro/order`
  - `boost/stock`, `boost/catalog`, `boost/quote`, `boost/order`
  - 잔액 `balance`, 내 정보 `me`

**상품 종류**
- **랜덤 장식(rdeco):**
  - 업스트림에 랜덤 상품이 없다. 장식 카탈로그를 최대 1000개까지 받아(10분 캐시) `maxCost` 이하 중에서 `crypto.getRandomValues`로 고른다.
  - 같은 장식은 묶어서 주문하고, DM에 "**장식이름** 코드" 형태로 보낸다.
- **니트로:** sku 지정.
- **서버 부스트:** 개월수(1, 3)와 부스트 수(2, 14)를 지정한다. 구매할 때 손님에게 서버 초대 링크를 받는다(buyerInput).

**주문 처리**
- 주문은 비동기로 진행된다. 주문 상태를 폴링해서 코드나 완료 결과를 DM으로 보낸다.
- 실패하면 포인트를 환불하고 관리자에게 알린다.

**관리자 기능**
- "랜장, 니트로, 서버부스트 한 번에 만들기"
  - 판매가 = ceil(원가 × 1.3 / 100) × 100
  - 이미 연결된 상품은 건너뛴다.
- 랜덤 장식 생성 폼: 최대 원가, 판매가, 이름.
- "기존 상품을 자동지급으로 바꾸기"
  - 이름으로 연결을 추천한다: 랜덤장식/랜장 → rdeco 1900, 니트로 → nitro, 부스트 → boost. "N개월"과 "N개"를 읽고, 기본은 14개.
- 연결 풀기.
- 잔액 표시. 재고 갱신(장식은 제외).

### 4-4. 등급과 혜택
- **누적 충전액 등급:** 관리자가 정한다. 할인율과 디스코드 역할이 있다.
- **VIP:**
  - 누적 구매액 기준: SILVER 30만, GOLD 100만, BLACK 300만.
  - 혜택:
    - 5만 원 이상 신규 매물 DM 알림
    - 전용 컨시어지 채널
    - 맞춤 계정 요청
    - 매니저 호출
- **프리미엄 플랜(30일, 계좌이체 또는 포인트, 라이선스 키로 지급):**
  - **BASIC PASS** 4,900원
    - 전용 역할
    - 다이아 캐기 30% 확률로 2~4배
    - 월 1회 전용 이벤트
    - 추가 3% 할인
  - **DOES PASS+** 9,900원
    - 프리미엄 역할
    - 다이아 캐기 항상 2배
    - 추가 5% 할인
    - 월간 이벤트
    - 안전거래 수수료 3%
    - 대리판매 수수료 우대
- **쿠폰:** 코드, 할인율, 최대 사용 수, 만료일.
- **추천인:**
  - `?ref=` 링크로 들어오면 로그인 뒤까지 코드를 들고 간다.
  - 가입하면 추천인 보상을 준다.
  - 디스코드 `/추천인`.
- **다시 오세요(winback):** 오래 안 온 손님에게 쿠폰 DM을 보낸다. 장바구니에 담고 안 산 손님에게 알림을 보낸다.
- **후기:**
  - 별점과 내용을 쓰고, 관리자가 승인하면 보상을 준다.
  - 지급 하루 뒤에도 후기를 안 쓴 손님에게 DM으로 요청한다.
  - 후기 로그 채널에 카드를 올린다. 커뮤니티 봇 `/후기복구`.

---

## 5. 디스코드 봇 명령

### 5-1. 공통 규칙
- 관리자 명령은 `default_member_permissions` 와 서버 내부 권한(소유자, 스태프 권한표)을 둘 다 검사한다.
- 패널(채널에 올리는 고정 메시지)은 모두 Components V2(container, section, textDisplay, mediaGallery, 버튼, 셀렉트)로 만든다.
- 패널 이미지는 10장의 흑백 GIF 로그 카드를 쓴다.
- 패널 버튼은 재시작 후에도 동작해야 한다. `custom_id`에 필요한 정보를 넣고 상태는 DB에서 읽는다.

### 5-2. DOES 메인 봇 슬래시 명령 (57개)

| 명령 | 기능 |
|---|---|
| `/island @닉네임` | 회원의 웹 월드 섬 사진 |
| `/버튼` | 사이트 바로가기 버튼 패널 |
| `/웹패널` | 웹 관리 패널 링크 |
| `/서버정보` | 서버 인원, 부스트, 생성일 카드 |
| `/개인봇설정`, `/개인봇` | 라이선스로 손님 서버에 개인 상점봇 설치와 설정 |
| `/수동충전` | 관리자 포인트 지급 |
| `/자판기` | 상품 목록 → 고르기 → 수량 → 포인트로 구매 → DM 지급 |
| `/연동` | 디스코드 계정과 웹 계정 연결 코드 |
| `/충전` | 충전 패널(계좌 안내, 금액, 입금자명 모달) |
| `/설정 추가·삭제 재고현황·상품` | 재고현황에 보일 상품 관리 |
| `/재고현황` | 상품별 재고 고정 메시지. 4000자 한도 안에 담고 주기적으로 갱신 |
| `/임배드생성` | 미리보기를 보며 항목을 하나씩 넣어 V2 메시지를 만들고 고른 채널로 보내기 |
| `/입고알림` | 입고 로그 채널 지정. 재고가 들어오면 입고 카드 |
| `/환영설정` | 입장 환영 채널, 인증, 규칙, 구매, 문의 채널, 웹사이트, 입장 로그 |
| `/퀴즈`, `/퀴즈출제` | 오늘의 퀴즈. 2번까지 시도, 기본 보상 50P |
| `/숫자맞추기` | 관리자가 정답을 정하고, 채널에서 숫자를 맞히면 보상 |
| `/내정보` | 잔액, 누적, 등급, 최근 주문 프로필 카드 |
| `/문의대기` | 열린 티켓 수와 예상 대기시간 고정 패널 |
| `/건의함` | 익명 건의와 콘텐츠 추천 패널 |
| `/템플릿` | 이용약관, 업체소개, 등급혜택 안내 패널 |
| `/재고요청` | 품절이거나 없는 상품 요청 패널 |
| `/프록시등록` | 대리판매 신청 패널 |
| `/랭킹관리` | 구매 랭킹 집계판과 이미지, 커뮤니티 리더보드에서 사람 빼기와 초기화 |
| `/코인대행` | LTC, USDT(TRC20) 구매 패널과 승인, 로그, 입고, 후기 채널 설정 |
| `/vip`, `/vip설정` | 내 VIP 카드, 전용 채널 열기, 맞춤 요청 / 카테고리와 매니저 역할 |
| `/도스야설정` | "도스야 ~" 채팅 AI 설정(츤데레 말투) |
| `/전광판` | 거래소 전광판 이미지 고정, 5분마다 다시 그리기 |
| `/닉네임` | 마크 닉네임 조회(UUID, 스킨, 망토, 이름 기록) |
| `/도스마켓` | 회원 간 계정 거래 매물 보기, 상세, 내가 산 계정, 문제 신고 |
| `/안전거래` | 모달로 에스크로 링크 만들기, 채널 공유, 취소 |
| `/도스플랜` | 프리미엄 플랜 이미지와 포인트 구독 |
| `/렌탈` | 계정 렌탈 패널 |
| `/시즌패스` | 시즌패스 이미지, ◀ ▶, 보상 받기, 패스 구매 |
| `/케어` | 계정 보험 구독과 보상 신청 |
| `/매입` | 계정 매입과 보상판매 신청 |
| `/구해드림` | 원하는 계정 주문(선금 30%) |
| `/코인입고` | 코인 재고 입고 기록 |
| `/다이아채굴` | 다이아 캐기 패널(6장) |
| `/초대이벤트`, `/초대랭킹`, `/초대로그` | 개인 초대 링크, 초대 수 랭킹, 입장 시 어느 링크로 왔는지 로그 |
| `/뽑기로그`, `/랜덤뽑기` | 뽑기 결과 로그 채널 / 유료 뽑기 패널 |
| `/서버상황` | 지정한 관리자들의 온라인, 자리비움, 오프라인 고정 패널 |
| `/계정등록` | 마크 계정 판매 글. 카테고리 아래 `접두사-닉네임` 채널 생성 |
| `/추천인` | 추천인 코드 |
| `/티켓설정`, `/티켓패널` | 티켓 카테고리, 역할, 버튼 패널. 티켓 채널에 AI 1차 답변 |
| `/임배드` | FRESH MFA 상품 카드, 망토 갤러리 카드 |
| `/태그이벤트`, `/태그현황` | 서버 태그(길드 태그)를 단 멤버 보상과 현황. 1시간마다 집계 |
| `/이벤트생성` | 경품 추첨(참여 버튼, 마감 타이머, 당첨자 발표) |

### 5-3. DOES 커뮤니티 봇 명령
- `roles`: 역할 선택 패널
- `say`, `말하기`: 봇으로 말하기
- `deal`, `list`, `offer`, `bin`, `edit`: 기간 한정 딜 등록과 관리
- `바우처`
- `출석`: 하루 한 번 1~100원 랜덤
- `출석상점`
- `도박`: 잔액 걸기, 승패 카드
- `이벤트`
- `잔액`, `잔액관리`
- `구매기록`
- `채널설정`
- `백업`
- `후기복구`

### 5-4. `!` 접두사 관리 명령
- 게이트웨이(StatusWatch)가 메시지를 받아 서버로 넘긴다.
- 명령: `!킥`, `!밴`, `!언밴`, `!타임아웃`, `!채널명변경`, `!이름변경`, `!채널복제`, `!카테고리복제`, `!경고`, `!경고초기화`, `!경고확인`, `!블랙`, `!블랙목록`, `!블랙해제`, `!슬로우모드`, `!역할`, `!잠금`, `!해제`, `!청소`
- 권한이 없는 사람은 조용히 무시한다.

### 5-5. 기타 봇
- **인증 봇:**
  - 인증 패널 → 웹 `/verify/[guildId]` → 캡차 → 역할 지급 → `/verify/done`.
  - 링크드 롤(Linked Roles) 지원.
- **보안 봇:** `/security/[guildId]` 웹 설정. 서버 보호 규칙.
- **티켓 봇:**
  - 티켓 채널 생성과 기록.
  - 웹 `/ticket/[guildId]/[username]/[index]`에서 대화 기록 보기.
  - AI 1차 답변은 손님의 주문, 충전, 진행 중 거래를 요약해서 문맥으로 넣는다.
- **개인봇:** 라이선스 키(free, lite, pro, pro_max)로 손님이 자기 서버에 상점봇을 설치한다. 웹 `/manage/[guildId]`에서 관리.
- **도스야:** 채팅에서 "도스야 ~"라고 부르면 츤데레 말투로 답한다. 관리자가 지시문을 바꿀 수 있다.
- **입장 환영:**
  - GUILD_MEMBER_ADD를 받으면 환영 카드(프로필 사진 포함)를 보낸다.
  - 입장 로그에 누가 어느 초대 링크로 왔는지 남긴다.
- **접속 상태:** 봇 상태 메시지를 주기적으로 갱신한다.
- **앱 이모지:** 봇 앱 이모지(직접 그린 2D 50종)와 길드 이모지(망토 49종)를 업로드한다.

### 5-6. 로그 채널 (전부 흑백 GIF 카드)
- 구매 로그(익명 처리 옵션)
- 충전 로그
- 입고 로그
- 후기 로그
- 뽑기와 채굴 로그
- 코인대행 로그
- 초대 로그
- 입장 로그
- 관리자 처리 카드(수동지급, 대리판매, 매입, 케어, 안전거래 정산)

---

## 6. 재미 요소와 이벤트

### 다이아 캐기 (랜덤박스)
- 하루 한 번 무료.
- 광석 확률표:

  | 광석 | 금액(원) | 가중치 |
  |---|---|---|
  | 돌 | 0 | 47.5 |
  | 석탄 | 1~99 | 30 |
  | 철 | 100~199 | 7.5 |
  | 철 | 200~299 | 7 |
  | 금 | 300~499 | 4 |
  | 금 | 500~799 | 2 |
  | 다이아 | 800~1199 | 1 |
  | 다이아 | 1200~1799 | 0.6 |
  | 에메랄드 | 1800~2399 | 0.25 |
  | 에메랄드 | 2400~2999 | 0.125 |
  | 네더라이트 | 3000 | 0.025 |

- 곡괭이 강화:

  | 곡괭이 | 비용 | 돌 확률 감소 |
  |---|---|---|
  | 나무 | 0 | 0 |
  | 돌 | 1,000 | 4 |
  | 철 | 3,000 | 8 |
  | 다이아 | 8,000 | 12 |
  | 네더라이트 | 20,000 | 16 |

- 주간 목표 400. 달성하면 축제가 열려 24시간 동안 2배.
- 유료 채굴: 500P, 1.5배.
- 프리미엄 배수(4-4)를 적용한다.
- 하루 1회 기록은 전체 DB와 따로 저장해서 덮어쓰기로 사라지지 않게 한다.
- 축제와 프리미엄 배수를 함께 적용해도 **기대값이 100%를 넘지 않게** 상한을 둔다. 지금 이 부분은 버그로 남아 있으니 꼭 고친다.

### 기타 이벤트
- **랜덤뽑기:**
  - 잔액에서 가격만큼 내고 뽑는다.
  - 결과 종류: 당첨, 포인트, 꽝, 마크 계정.
  - 결과를 GIF 카드로 보여 주고 로그를 남긴다.
- **래플(추첨):** 니트로, 마크 계정, 충전 상품. 당첨 없음 카드도 있다.
- **출석:**
  - 커뮤니티 봇: 1~100원.
  - 웹: 출석 달력.
- **시즌 달력:**
  - 크리스마스 대림절 달력: 12월 1~24일(한국 시간). 하루 한 칸을 연다.
  - 새해 달력: 1월 1일부터 1주일.
  - 설날 출석 달력. 기간 밖에서는 숨긴다.
- **시즌패스:**
  - 8주 시즌, 30단계, 단계당 100XP.
  - XP 규칙:
    - 출석 30
    - 500원당 1
    - 후기 50(최대 10회)
  - 패스는 9,900원이고, 패스 구매자는 XP 25%를 더 받는다.
  - 보상은 일반 줄과 패스 줄 두 줄.
- **퀴즈, 숫자 맞추기, 경품 추첨, 초대 이벤트, 서버 태그 이벤트.**
- **계정 차트 모의투자:**
  - 현금 가치가 없는 모의 머니 100만 DC로 계정 종류와 망토 지수를 사고판다.
  - 수수료는 0.1%.

---

## 7. 거래 서비스

다음 다섯 가지는 손님 메뉴에서 **비공개**로 둔다. 코드, API, 데이터는 그대로 유지한다.
- 도스마켓, 렌탈, 구해드림, 시세(market), 코인

| 기능 | 규칙 |
|---|---|
| **안전거래 링크** | DOES 밖에서 만난 사람끼리 DOES가 돈을 맡는다. 수수료 5%(PASS+ 3%). 지급 후 24시간 보류 뒤 정산. 링크는 7일간 유효. 분쟁 신고, 관리자 정산과 환불 카드 |
| **도스마켓** | 회원끼리 마크 계정을 사고판다. 대리판매 위에서 돈 흐름을 에스크로로 관리하고 24시간 보류. 구매자 보호와 문제 신고 |
| **대리판매(프록시)** | 회원이 계정 판매를 신청하면 관리자가 승인해서 「대리판매」 카테고리 상품으로 올린다. 팔리면 수수료 10%(플랜별 우대)를 떼고 정산 |
| **매입과 보상판매** | 매입가는 시세의 50~65%. 보상판매(매입금으로 새 상품 구매)는 5% 보너스. 관리자 카드와 손님 DM |
| **구해드림** | 원하는 계정을 조건, 예산(1만~500만 원), 기한(3, 7, 14일)으로 주문하고 선금 30%를 낸다. 찾으면 48시간 안에 잔금, 못 찾으면 선금 환불 |
| **렌탈** | 비싼 망토 계정이나 랭크 계정을 1, 3, 7, 30일 단위로 빌려준다. 연장, 조기 반납, 반납 처리 |
| **DOES 케어** | 계정 보험. 베이직 11,900원(최대 4만 원 보상), 플러스 40,000원(최대 13만 원 보상). 기간 30일, 가입 7일 뒤부터 보상, 보상 뒤 30일 대기. 보상 사유는 잠금, 도난과 회수, 정지 |
| **코인대행** | 포인트로 LTC, USDT(TRC20)를 산다. 수수료 3%, 5천~99만 원, 견적 90초 유효. 관리자 승인 뒤 NOWPayments 송금 API로 손님 지갑에 보낸다(워커에서 직접 호출) |
| **계정 여권(passport)** | 판매 계정마다 서명된 여권 번호를 발급한다. 공개 정보 이력, 보증 30일, 밴 기록(있음, 정상, 미점검) |
| **체크락** | 판매 중인 계정을 30분마다 공개 정보로 점검한다(로그인하지 않음). 이상이 있으면 자동으로 숨기고 알린다 |
| **본인인증(KYC)** | 신분증 업로드 → 관리자 검토 → 승인 또는 거절. 새 신청은 관리자 채널에 알린다 |
| **블랙리스트** | 사기꾼이나 환불 악용자를 구매, 거래, 충전 전부에서 막는다 |

---

## 8. 웹 페이지

### 8-1. 상점 손님 화면 (`/s/[shop]/…` 와 상점 도메인 루트)
- `main`: 배너, 공지, 인기 상품, 이벤트
- `products`, `product/[slug]`:
  - 마크 계정은 스킨 3D, 망토, 이름 기록, 도넛SMP와 하이픽셀 스탯, 여권을 보여 준다.
- `checkout`, `purchase`, `payment/[orderUuid]`, `receipt/[orderUuid]`
- `charge`: 충전
- `orders`: 주문 내역과 받은 코드 다시 보기
- `dashboard`: 멤버십 탭(등급, 쿠폰, 퀴즈, 출석, 시즌패스, 케어, 매입, 위시리스트 등)
- `events`, `gift`(선물하기), `mine`(다이아 캐기), `notices`, `download`, `settings`
- `wild`: 웹 마인크래프트 월드
  - 멀티플레이, 섬, 블록, 구조물, 미션(출석, 파쿠르, 건축, 후기, 구매, 엔드 방문)
  - 게스트 모드는 둘러보기만 된다.
- `admin`, `admin/login`: 상점 관리자

### 8-2. 공용 페이지
- `/board`: 거래소 전광판(실시간 체결, 오늘 거래액, 시간대별 거래, 시세 등락)
- `/coin-calculator`, `/coin-trade`
- `/mc`, `/mc/[name]`: 한국판 NameMC
- `/passport`, `/passport/[no]`, `/passport/p/[productId]`
- `/safe/[id]`: 안전거래 링크
- `/notices`, `/activity`, `/does-intro`, `/does-terms`, `/terms`, `/privacy`, `/security`
- `/verify*`, `/ticket*`, `/linked-role/done`, `/verify-identity`, `/activate`(라이선스 활성화)

### 8-3. 관리자 (`/admin`, `/admin/discord`)
- **상품:** 상품 CRUD, 재고 코드 일괄 등록, 카테고리, 마크 계정 카테고리, 망토 목록
- **주문과 충전:** 주문과 수동지급 처리, 충전 승인과 취소, 자동충전 기기 연결(APK 페어링, Pushbullet)
- **회원 혜택:** 회원 포인트, 등급, 쿠폰, 후기 승인, 블랙리스트
- **연동:** KINGKONG 패널(4-3), MFA MARKET 동기화와 예전 재고 이전
- **거래 서비스:** 대리판매, 매입, 케어, 안전거래, 구해드림, 렌탈, 코인대행 처리, 본인인증 검토
- **운영 설정:** 공지, 배너 광고(주, 월 단위 신청과 승인), FAQ, AI 지시문, 외부 API 키(KV)
- **디스코드:** 채널과 역할 연결, 패널 다시 올리기, 랭킹 관리
- **기록:** 시스템 로그, 통계, 백업 보기

### 8-4. 플랫폼 관리자 (`/platform-admin`)
- 전체 상점 목록, 정지, 검열 상태, 라이선스 발급

### 8-5. 디자인
- 마인크래프트 느낌 2D UI(블록 텍스처, 픽셀 글꼴)
- 모바일 우선
- 색상 통일
- 스플래시 화면
- 모션은 framer-motion 공용 토큰으로 관리

### 8-6. 디스코드 액티비티
- 디스코드 앱 안에서 열리는 상점. 로그인과 세션을 따로 처리한다.

---

## 9. 디스코드 3초 규칙 (가장 흔한 장애)

- 상호작용은 받자마자 **defer**(type 5 또는 6)로 응답하고, 실제 처리는 뒤에서 이어간 뒤 follow-up이나 메시지 수정으로 끝낸다.
- **모달 열기와 자동완성은 defer할 수 없다.**
  - DB를 강제로 새로 읽지 말고 캐시를 쓴다.
  - 2.6초 예산 안에 끝나지 않으면:
    - 자동완성은 빈 목록을 보낸다.
    - 나머지는 "준비하는 데 시간이 조금 걸렸어요. 한 번만 다시 눌러 주세요."를 본인에게만 보낸다.
- Workers에서는 백그라운드 작업이 끊기지 않게 `waitUntil`로 붙잡는다.
- 이미지가 필요한 응답은 이미지를 먼저 만들지 말고 서명된 URL을 바로 넣는다. 이미지는 요청이 올 때 그린다(10장).

---

## 10. 이미지 카드 규격 (흑백 GIF 로그 카드)

### 10-1. 생김새
- 모든 디스코드 이미지는 **흑백 애니메이션 GIF 로그 카드** 하나의 양식으로 통일한다.
- 크기와 프레임: 1100 × 476 기본, 내용에 따라 세로로 늘어난다. 14프레임, 80ms 간격.
- 렌더 방식: 바탕은 한 번만 그리고, 300×300 작은 겹침 프레임만 바꿔서 용량과 시간을 줄인다.
- 구성:
  - pill(상단 라벨), tag, title
  - 큰 숫자(big)와 단위(unit), chip
  - 오른쪽 그림(상품 이미지 또는 장식 아이콘: chart, star, ticket, shield, pick)
  - 프로필 줄: 디스코드 프로필 사진, 이름, 행동, 시간
  - stats(라벨, 값 칸), note(한 줄 안내)
  - rows(순위 줄): 최대 11줄, 줄마다 아바타, 이름, 보조, 오른쪽 값
- 높이 = 476 + (stats 있으면 118) + (note 있으면 62) + 30 + 줄 수 × 58
- 아바타가 없고 이름이 DOES면 DOES 로고를 넣는다. 시간이 없으면 시계 아이콘을 숨긴다.

### 10-2. 동적 카드 (29종)
- 구매 랭킹, 초대 랭킹, 대기열, 재고, 상태
- 구매 로그, 충전 로그, 환영, 후기, 입고, 영수증, 프로필, 카드
- 상점 통계, 대리판매 패널과 상태
- 채굴 패널, 채굴 결과, 곡괭이 카드
- 출석 상점, 출석 결과
- 코인 패널, 코인 로그, 코인 입고, 코인 후기
- 여권, 시즌패스, 플랜 패널, 전광판

### 10-3. 고정 카드 (40종: 고정 35 + 번호 5)

**고정 35종**

| 분류 | 카드 |
|---|---|
| 기다리는 화면 | checkin-wait, gamble-wait, gacha-wait, mine-wait |
| 뽑기 | gacha, gacha-win, gacha-points, gacha-none, gacha-mc |
| 래플 | raffle-nitro, raffle-mc, raffle-charge, raffle-none |
| 문의 | ticket, ticket-ai, inquiry |
| 재고 | stock, stock-board, stock-request |
| 초대와 게임 | referral, invite-event, invite-rank, number-guess, number-guess-win |
| 상품 | purchase, fresh-mfa, capes |
| 경품 | giveaway, giveaway-end |
| 기타 | welcome, verify, banner |
| 관리자 상태 | admin-online, admin-idle, admin-offline |

**번호 5종:** mine-N, checkin-N, jackpot-N, gamble-w-N, gamble-l-N

### 10-4. URL과 캐시
- **동적 카드:** 데이터를 서명해서 URL에 넣는다(`…-sd-<data>-<sig>.gif`).
  - 서버가 서명을 확인한 뒤 워커에 그리기를 맡긴다.
  - 결과는 KV에 캐시한다(`img:v4:<key>`, `sd:<sig>`).
  - 그림이 바뀌면 키 버전을 올린다. 디스코드가 주소별로 이미지를 오래 캐시하기 때문이다.
- **고정 카드:** `/api/discord/card/<이름>[-N].gif`. 실패하면 502와 이유를 돌려준다.
- **글꼴:** Pretendard. 사이트에서 서비스 바인딩으로 받고, 실패하면 jsDelivr로 넘어간다.
  - 받은 파일이 OTF나 TTF이고 100KB를 넘는지 확인한다.
  - 같은 Cloudflare 영역 안에서 주소로 부르면 522가 나니 서비스 바인딩을 쓴다.

---

## 11. 외부 연동 목록

| 연동 | 용도 |
|---|---|
| Discord REST, Gateway, OAuth2, Linked Roles | 봇, 로그인, 역할 |
| KINGKONG | 니트로, 부스트, 장식 자동지급 |
| MFA MARKET | 마크 계정 재고와 코드 발급 |
| NOWPayments | 코인 충전, 코인 송금 |
| 업비트 시세 | 코인 원화 환산 |
| Pushbullet, MacroDroid, 전용 APK | 은행 입금 알림 |
| Mojang API, capes.me, laby.net | UUID, 스킨, 망토, 이름 기록 |
| 하이픽셀, 도넛SMP | 마크 계정 스탯(키는 관리자 화면에서 KV 저장) |
| Microsoft OAuth | 개인 MS 계정 로그인 |
| AI 모델 | 문의 AI, 티켓 AI, 도스야. 검색은 서버가 하고 모델은 그 결과로만 답한다 |

---

## 12. 환경변수 (이름만, 지금 코드가 쓰는 이름)

```
# 디스코드 봇 (봇마다 따로)
DISCORD_APPLICATION_ID, DISCORD_BOT_TOKEN, DISCORD_CLIENT_SECRET, DISCORD_PUBLIC_KEY
DISCORD_OAUTH_REDIRECT_URI, DISCORD_USER_OAUTH_REDIRECT_URI, DISCORD_LINKED_ROLE_REDIRECT_URI
MANAGE_DISCORD_*   (개인봇)      VERIFY_DISCORD_*  (인증 봇, VERIFY_DISCORD_OAUTH_REDIRECT_URI 포함)
SECURITY_DISCORD_* (보안 봇)     TICKET_DISCORD_*  (티켓 봇)
PLATFORM_DISCORD_ADMIN_IDS, MFA_VERIFY_GUILD_ID, STATUS_WATCH_ENABLED, DOES_FORWARD_KEY

# 세션, 보안
AUTH_SECRET, CRON_SECRET, AOS_BRIDGE_SECRET, VERIFY_TOKEN_SECRET
TURNSTILE_SECRET, TURNSTILE_HOSTNAMES, NEXT_PUBLIC_TURNSTILE_SITE_KEY
VERIFY_TURNSTILE_SECRET, VERIFY_TURNSTILE_HOSTNAMES, NEXT_PUBLIC_VERIFY_TURNSTILE_SITE_KEY
PLATFORM_ADMIN_USERNAME, PLATFORM_ADMIN_PASSWORD

# 결제, 연동
BANK_NAME, BANK_ACCOUNT, BANK_HOLDER
MFA_MARKET_URL, MFA_MARKET_API_KEY, MFA_SHOP_ADMIN_USERNAME, MFA_SHOP_ADMIN_PASSWORD, MFA_SHOP_OWNER_EMAIL
COIN_RELAY_URL, COIN_RELAY_SECRET
MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET
ANTHROPIC_API_KEY, CLAUDE_MODEL

# 사이트
NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_ROOT_DOMAIN, SEASON_TEST_DATE(달력 테스트용 날짜)
```
- KINGKONG, NOWPayments, 하이픽셀, 도넛SMP 키는 관리자 화면에서 KV에 저장한다. KINGKONG 키는 프록시나 비밀 저장소로 넣는다.
- 실제 값은 문서, 코드, 채팅 어디에도 쓰지 않는다.

---

## 13. 수락 기준 (전부 통과해야 완료)

1. 웹 API 198개(부록 A)와 슬래시 명령 57개, 커뮤니티 명령, `!` 명령이 모두 등록되고, 각각 성공과 권한 없음 경우를 확인했다.
2. 버튼, 셀렉트, 모달을 연속으로 눌러도 "The application didn't respond in time"이 나오지 않는다.
3. 같은 입금 알림을 두 번 보내도 충전은 한 번만 된다. 같은 구매 버튼을 동시에 두 번 눌러도 재고와 포인트는 한 번만 빠진다.
4. 수동지급, MFA, KINGKONG, 일반 재고 상품을 각각 1건씩 구매해서 지급, 영수증, DM, 로그 카드가 모두 나온다.
5. KINGKONG 주문이 실패하면 포인트가 환불되고 관리자에게 알림이 간다.
6. 동적 카드 29종과 고정 카드 40종이 모두 200 image/gif로 열린다. 두 번째 요청은 캐시에서 1.5초 안에 나온다.
7. 안전거래, 도스마켓, 대리판매, 매입, 구해드림, 렌탈, 케어, 코인대행의 정상, 취소, 환불 흐름이 모두 돈 계산이 맞는다.
8. 숨긴 기능 다섯 가지는 손님 메뉴에 없고, 직접 링크로 들어가도 숨김 처리된다.
9. 다이아 캐기 기대값이 어떤 배수 조합에서도 100%를 넘지 않는다.
10. 모바일 화면(360px)에서 모든 페이지가 깨지지 않는다.
11. 로그, 화면, 커밋 어디에도 키, 토큰, 개인정보 원문이 없다.

---

## 14. 웹 상세 (웹까지 전부 만들 것)

### 14-1. 로그인과 세션
1. **손님:**
   - 디스코드 OAuth 로그인(`start` → `callback` → `claim`).
   - Microsoft 개인 계정 로그인도 받는다.
   - 로그인 수단은 계정 하나에 여러 개 연결할 수 있다.
   - 로그인 전에도 둘러보기(게스트 모드)는 된다. 구매와 충전은 로그인해야 한다.
2. **상점 관리자:**
   - 아이디와 비밀번호, 또는 디스코드로 로그인한다.
   - 디스코드로 처음 들어오면 상점을 고르거나 새로 등록한다.
   - 스태프는 권한표(상품, 주문, 충전, 회원, 설정 등)로 나눈다.
3. **플랫폼 관리자:** 별도 로그인. 30분 동안 아무것도 안 하면 로그아웃한다.
4. **쿠키:** 상점마다 host-only 쿠키를 쓴다. 상점 A의 쿠키가 상점 B로 가면 안 된다.
5. **보안:**
   - 상태를 바꾸는 요청은 모두 CSRF를 검사한다.
   - 캡차는 Cloudflare Turnstile로 한다.
6. **추천 코드:** `?ref=` 추천 코드는 localStorage에 들고 있다가 가입할 때 넘긴다.
7. **디스코드 계정 연결:**
   - 디스코드 계정과 웹 계정은 `/연동` 코드나 OAuth bind로 연결한다.
   - 연결하면 링크드 롤 메타데이터를 갱신한다.

### 14-2. 손님 화면 상세
- **상단과 하단 메뉴:**
  - 홈, 상품, 이벤트, 내 섬(월드), 멤버십, 내 정보.
  - 잔액은 항상 보인다.
  - 숨긴 기능 다섯 가지는 메뉴와 링크에서 뺀다.
- **상품 목록:** 카테고리, 판매자, 태그로 거르고 검색한다. 재고 상태(재고 있음, 적음, 품절)와 할인가를 보여 준다.
- **상품 상세:**
  - 설명, 가격, 등급 할인가, 수량, 1인 한도, buyerInput 입력칸을 보여 준다.
  - 마크 계정 상품은 다음도 보여 준다:
    - 3D 스킨 뷰어, 착용 망토, 닉네임 변경 가능 여부
    - 하이픽셀과 도넛SMP 스탯(불러오지 못하면 숨김)
    - 여권 번호와 체크락 상태
- **장바구니와 위시리스트:**
  - 담아 둔 상품은 서버에 저장한다.
  - 오래 안 사면 winback DM을 보낸다.
- **결제:**
  - 포인트 결제, 계좌이체(입금자명), 코인 결제, 쿠폰 확인과 적용.
  - 결제 페이지는 주문 상태를 폴링해서 완료되면 영수증으로 넘어간다.
- **영수증:** 받은 코드를 보여 주고 복사 버튼을 둔다. accessToken으로만 열 수 있다.
- **주문 조회:** 로그인한 내 주문 목록. 비회원은 주문번호와 이메일로 찾는다(`orders/lookup`).
- **선물하기:** 다른 회원에게 상품이나 포인트를 보낸다. 하루 한 번 랜덤박스도 있다.
- **충전:**
  - 계좌 안내, 금액, 입금자명을 받는다.
  - 대기 중인 충전은 실시간으로 완료 처리한다(PresenceRoom 알림).
- **멤버십(dashboard 탭):**
  - 등급, 쿠폰, 퀴즈, 출석, 시즌 달력, 시즌패스, 프리미엄 플랜, VIP
  - 케어, 매입, 추천인, 후기 쓰기, 마인크래프트 닉네임 연결, 문의(AI 채팅)
- **공지와 이벤트:** 목록, 상세, 이벤트 참여.
- **다운로드:** 자동충전 APK 같은 파일을 받는다.
- **설정:** 테마(라이트, 다크, 시스템), 알림, 연결된 로그인 수단, 회원 탈퇴.
- **웹 문의 AI:**
  - 손님의 주문, 충전, 진행 중 거래를 서버가 요약해서 넘긴다.
  - 모델은 그 결과로만 답한다. 모르면 사람 상담으로 넘긴다.

### 14-3. 웹 마인크래프트 월드 (`/s/[shop]/wild`, `/api/world/*`)
- **기본:**
  - 복셀 월드를 브라우저에서 돌린다.
  - WorldRoom으로 다른 회원이 보이고 채팅이 된다.
  - 스킨은 연결한 마크 닉네임을 따른다.
- **내 섬:**
  - 회원마다 섬이 있고, 블록을 놓고 부숴서 꾸민다.
  - 섬 사진을 만들 수 있다(`/island` 명령과 공유).
- **미션:**
  - 출석(다이아 캐기), 하늘섬 파쿠르 완주, 섬 꾸미기, 후기 남기기, 상품 구매하기, 엔드 탐험.
  - 미션을 마치면 보상을 준다.
- **놀이:**
  - 미로, 보물찾기, 채굴, 제작대 교환(레시피), 발전과제(advancement)
  - 야생 입장권, 떠돌이 상인(기간 한정 딜), 엔드 계정 전시
- **관리자 설정:** 레시피, 보상, 월드 채팅 관리.

### 14-4. 관리자 메뉴 (지금 있는 탭 그대로)
| 묶음 | 탭 |
|---|---|
| 개요 | 개요, 통계, 활동 로그, 실시간 접속 |
| 상품 | 상품, 묶음, 재고 코드, 카테고리, 마크 계정 카테고리, 오늘의 딜, 떠돌이 상인 |
| 주문 | 전체, 대기, 지급대기, 지급완료, 실패 |
| 결제와 충전 | 대기충전, 충전로그, 자동충전(기기 연결), 입금계좌, 다른결제, 코인 |
| 부스트와 장식 | 니트로, 프로필 장식, 랜덤 장식, 서버 부스트, 기존 상품 연결 |
| MFA 연동 | 카탈로그 동기화, 재고 보기와 수정, 예전 재고 이전, 디스코드 패널 |
| 고객 | 회원 목록, 포인트 조정, 고객 등급, 누적 역할, VIP, 블랙리스트, 본인인증 |
| 혜택 | 쿠폰, 프리미엄 플랜, 시즌패스, 시즌 달력, 퀴즈, 랜덤뽑기, 다시 오세요 |
| 소통 | 공지, 이벤트, 문의, 후기, 버그제보, 튜토리얼(FAQ), 배너 광고 |
| 거래 | 대리판매, 매입, 케어, 안전거래, 구해드림, 렌탈, 체크락 |
| 디스코드 | 디스코드 연동, 채널, 로그 문구, 알림, 자동화 |
| 설정 | 메뉴 UI, 프레임, 네임플레이트, 프로필 효과, 스태프, 보안, 외부 API 키, AI 지시문, 백업, 라이선스, 요금 설정 |
| 월드 | 파쿠르와 미션, 제작대 교환, 엔드 계정 전시, 월드 채팅 |

### 14-5. 플랫폼과 개인봇 웹
- **플랫폼 관리자:**
  - 상점 목록, 정지와 해제, 검열 대기 상점 승인.
  - 라이선스 발급, 플랫폼 공지, 고객지원 문의.
- **봇별 웹 설정:**
  - 대상: `/manage/[guildId]`(개인봇), `/verify/[guildId]`(인증 봇), `/security/[guildId]`(보안 봇), `/ticket/[guildId]`(티켓 봇)
  - 흐름: OAuth 로그인 → 서버 고르기 → 봇 초대 → 설정 저장.
- **라이선스 활성화(`/activate`):** 키를 넣으면 플랜(free, lite, pro, pro_max)이 열린다.

### 14-6. 웹 품질 기준
1. 모든 페이지가 360px 모바일에서 깨지지 않는다. 하단 탭 메뉴를 쓴다.
2. 첫 화면에는 스플래시를 띄우고, 데이터를 불러오는 동안 빈 화면이나 레이아웃 흔들림이 없다.
3. 버튼을 누르면 바로 눌린 상태를 보여 준다. 실패하면 이유를 한국어로 알려 준다.
4. 손님 화면에 개발용 문구, 영어 오류 원문, 가짜 숫자가 보이지 않는다.
5. PWA로 설치할 수 있다.

---

## 부록 A. API 전체 목록 (198개, 지금 코드 기준)

이름과 경로는 바꿔도 되지만, 아래 기능은 모두 있어야 한다.

- **activity**: `GET /api/activity`
- **admin**: `GET,PUT /api/admin/api-keys`, `GET,POST /api/admin/backup`, `GET,PATCH,POST /api/admin/checklock`, `GET,PUT /api/admin/gacha`, `GET /api/admin/identity-verify/image/[id]`, `GET,POST /api/admin/identity-verify`, `GET,POST /api/admin/kingkong`, `GET,POST /api/admin/mfa-discord`, `DELETE,GET,POST,PUT /api/admin/mfa-inventory/[...path]`, `GET,POST /api/admin/mfa`, `GET /api/admin/presence`, `GET,POST /api/admin`, `DELETE,GET,PUT /api/admin/trader`, `GET /api/admin/world-chat`, `GET,PUT /api/admin/world`
- **advent**: `GET,POST,PUT /api/advent`
- **ai-prompt**: `GET,PUT /api/ai-prompt`
- **auth**: `GET /api/auth/admin/discord/callback`, `GET /api/auth/admin/discord/claim`, `POST /api/auth/admin/discord/register`, `GET,POST /api/auth/admin/discord/shops`, `GET /api/auth/admin/discord/start`, `POST /api/auth/admin/login`, `POST /api/auth/admin/logout`, `GET /api/auth/admin/me`, `GET /api/auth/discord/status`, `GET /api/auth/microsoft/status`, `POST /api/auth/platform/login`, `POST /api/auth/platform/logout`, `GET /api/auth/platform/me`, `GET /api/auth/user/discord/callback`, `GET /api/auth/user/discord/claim`, `GET /api/auth/user/discord/start`, `DELETE,GET /api/auth/user/me`, `GET /api/auth/user/methods`, `GET /api/auth/user/microsoft/callback`, `GET /api/auth/user/microsoft/start`, `POST /api/auth/user`
- **banners**: `GET,POST /api/banners`
- **board**: `GET /api/board`
- **buyback**: `POST /api/buyback/[id]`, `POST /api/buyback/appraise`, `GET,POST /api/buyback`
- **capes**: `GET /api/capes/skin`, `GET /api/capes/texture/[hash]`
- **captcha**: `GET,POST /api/captcha`
- **care**: `GET,POST /api/care`
- **cart**: `PUT /api/cart`
- **charges**: `GET /api/charges/auto/bridges`, `GET,POST /api/charges/auto`, `POST /api/charges/crypto`, `POST /api/charges/culture-gift`, `DELETE,GET,PATCH,POST /api/charges`
- **coin-rate**: `GET /api/coin-rate`
- **coin-trade**: `POST /api/coin-trade/confirm`, `GET /api/coin-trade/mine`, `POST /api/coin-trade/quote`
- **coupon**: `POST /api/coupon/check`, `POST /api/coupon/redeem`
- **cron**: `GET,POST /api/cron/discord-presence`
- **discord-activity**: `POST /api/discord-activity/buy`, `GET /api/discord-activity/home`, `GET /api/discord-activity/img/[id]`, `POST /api/discord-activity/token`
- **discord**: `GET /api/discord/banner/[file]`, `GET /api/discord/botimg/[file]`, `GET /api/discord/card/[file]`, `GET /api/discord/channels`, `GET /api/discord/component-embed`, `GET /api/discord/gif/[file]`, `POST /api/discord/giveaway/end`, `POST /api/discord/interactions`, `POST /api/discord/internal`, `GET,POST /api/discord/link`, `GET /api/discord/linked-role/callback`, `POST /api/discord/oauth/bind`, `GET /api/discord/oauth/callback`, `GET /api/discord/oauth/config`, `GET /api/discord/oauth/start`, `GET /api/discord/rank-image/[file]`, `GET /api/discord/rbox/[file]`, `GET,POST /api/discord/register`, `POST /api/discord/server-status`, `GET /api/discord/skin/[file]`, `GET /api/discord/status`, `POST /api/discord/sync-commands`, `POST /api/discord/ticket-ai`
- **dosmarket**: `GET,POST /api/dosmarket`
- **faq**: `GET,PUT /api/faq`
- **gift**: `GET,POST /api/gift/random-box`
- **gugo**: `POST /api/gugo/[id]`, `GET,POST /api/gugo`
- **identity-verify**: `GET /api/identity-verify/status`, `POST /api/identity-verify/upload`
- **inquiries**: `GET,POST /api/inquiries/chat`
- **inventory**: `DELETE,GET,PATCH,POST /api/inventory`
- **island**: `GET /api/island/image`, `GET,PUT /api/island`
- **kingkong**: `POST /api/kingkong/poll`
- **leaderboard**: `GET /api/leaderboard`
- **licenses**: `POST /api/licenses/confirm`, `GET,POST /api/licenses`
- **logs**: `GET /api/logs`
- **manage-bot**: `POST /api/manage-bot/interactions`, `POST /api/manage-bot/sync-commands`
- **manage**: `DELETE,GET,PATCH,POST /api/manage/[guildId]`, `GET /api/manage/oauth/callback`, `GET /api/manage/oauth/guilds`, `GET /api/manage/oauth/invite`, `POST /api/manage/oauth/select`, `GET /api/manage/oauth/setup`, `GET /api/manage/oauth/start`
- **market**: `GET /api/market`
- **mc-account**: `GET /api/mc-account/[productId]`
- **mc-categories**: `GET,PUT /api/mc-categories`
- **namemc**: `GET /api/namemc`
- **orders**: `POST /api/orders/[id]/fulfill`, `POST /api/orders/[id]/pay`, `POST /api/orders/[id]/transfer`, `GET /api/orders/lookup`, `GET,POST /api/orders`
- **passport**: `GET /api/passport/[no]`
- **platform**: `POST /api/platform/admin/licenses`, `GET /api/platform/admin`, `DELETE,PATCH /api/platform/admin/shops`, `DELETE,GET,PATCH,POST /api/platform/notices`, `GET,PATCH,POST /api/platform/support`
- **premium**: `GET,POST /api/premium/admin`, `GET,POST /api/premium`
- **presence**: `GET /api/presence/token`
- **products**: `GET,PATCH /api/products/[id]`, `GET,POST /api/products`, `GET /api/products/stock`
- **purchase**: `POST /api/purchase/points`
- **quiz**: `DELETE,GET,POST,PUT /api/quiz`
- **referral**: `GET,POST /api/referral`
- **rental**: `GET,POST /api/rental`
- **resale**: `PATCH /api/resale/[id]`, `GET,POST /api/resale`
- **reviews**: `GET /api/reviews/feed`
- **safe-trade**: `GET,POST /api/safe-trade/[id]`, `GET,POST /api/safe-trade`
- **season-pass**: `GET,POST /api/season-pass`
- **season**: `GET,POST,PUT /api/season`
- **security-bot**: `POST /api/security-bot/gateway`, `POST /api/security-bot/interactions`
- **security**: `GET,POST /api/security/[guildId]`, `GET /api/security/oauth/callback`, `GET /api/security/oauth/guilds`, `GET /api/security/oauth/invite`, `POST /api/security/oauth/select`, `GET /api/security/oauth/setup`, `GET /api/security/oauth/start`
- **shop**: `GET,PATCH,POST,PUT /api/shop`
- **shops**: `GET,POST /api/shops`
- **stats**: `GET /api/stats`
- **stock**: `GET,POST /api/stock`
- **ticket-bot**: `POST /api/ticket-bot/interactions`
- **ticket**: `GET,POST /api/ticket/[guildId]`, `GET /api/ticket/oauth/callback`, `GET /api/ticket/oauth/guilds`, `GET /api/ticket/oauth/invite`, `POST /api/ticket/oauth/select`, `GET /api/ticket/oauth/setup`, `GET /api/ticket/oauth/start`
- **trader**: `GET,POST /api/trader`
- **user**: `POST /api/user/minecraft`, `POST /api/user/review`, `GET,POST /api/user`
- **verify-bot**: `POST /api/verify-bot/interactions`, `GET /api/verify-bot/oauth/callback`, `GET /api/verify-bot/oauth/start`
- **verify**: `DELETE,GET,PATCH,POST /api/verify/[guildId]`, `POST /api/verify/mfa-login`, `GET /api/verify/oauth/callback`, `GET /api/verify/oauth/guilds`, `GET /api/verify/oauth/invite`, `POST /api/verify/oauth/select`, `GET /api/verify/oauth/setup`, `GET /api/verify/oauth/start`
- **vip**: `GET,POST /api/vip`
- **webhooks**: `POST /api/webhooks/coin-relay`, `POST /api/webhooks/nowpayments`
- **winback**: `GET,POST,PUT /api/winback`
- **wishlist**: `GET,POST /api/wishlist`
- **world**: `GET /api/world/accounts`, `POST /api/world/advancement`, `POST /api/world/craft`, `GET,POST /api/world/maze`, `GET /api/world/me`, `GET,POST /api/world/mine`, `POST /api/world/mission`, `POST /api/world/parkour`, `GET /api/world/skin`, `POST /api/world/ticket`, `GET,POST /api/world/treasure`, `POST /api/world/wild-ticket`
