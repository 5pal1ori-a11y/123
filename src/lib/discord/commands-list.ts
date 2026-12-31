export const VENDIX_DISCORD_COMMANDS = [
  {
    name: "island",
    description: "회원의 스카이블럭 섬을 사진으로 봅니다.",
    description_localizations: { ko: "회원의 스카이블럭 섬을 사진으로 봅니다." },
    type: 1,
    options: [
      {
        name: "user",
        name_localizations: { ko: "닉네임" },
        description: "섬을 볼 회원 (비우면 내 섬)",
        type: 6,
        required: false,
      },
    ],
  },
  {
    name: "버튼",
    description: "버튼을 생성합니다.",
    type: 1,
  },
  {
    name: "웹패널",
    description: "웹패널 로그인 정보를 확인합니다.",
    type: 1,
  },
  {
    name: "서버정보",
    description: "이 서버의 라이센스 정보를 확인합니다.",
    type: 1,
  },
  {
    name: "개인봇설정",
    description: "개인봇 토큰 변경, 시작, 정지, 연장을 관리합니다.",
    type: 1,
  },
  {
    name: "개인봇",
    description: "개인봇 라이센스를 생성합니다.",
    type: 1,
    options: [
      {
        name: "일수",
        description: "라이센스 일수",
        type: 4,
        required: true,
        min_value: 1,
      },
      {
        name: "갯수",
        description: "생성 갯수",
        type: 4,
        required: false,
        min_value: 1,
        max_value: 20,
      },
    ],
  },
  {
    name: "수동충전",
    description: "유저에게 잔액을 수동 충전합니다.",
    type: 1,
    options: [
      {
        name: "유저",
        description: "충전할 Discord 유저",
        type: 6,
        required: true,
      },
      {
        name: "금액",
        description: "충전 금액",
        type: 4,
        required: true,
        min_value: 1,
      },
    ],
  },
  {
    name: "자판기",
    description: "자판기 패널을 엽니다.",
    type: 1,
  },
  {
    name: "연동",
    description: "상점 계정과 디스코드를 연동합니다",
    type: 1,
    options: [
      {
        name: "코드",
        description: "마이페이지에서 발급한 연동 코드 (비우면 인증하기 버튼)",
        type: 3,
        required: false,
      },
    ],
  },
  {
    name: "충전",
    description: "충전하기",
    type: 1,
    options: [
      {
        name: "금액",
        description: "충전할 금액 (원)",
        type: 4,
        required: false,
        min_value: 1,
      },
    ],
  },
  {
    name: "설정",
    description: "디스코드 봇 설정 (관리자)",
    type: 1,
  },
  {
    name: "추가",
    description: "재고현황 채널에 상품을 올립니다.",
    type: 1,
    options: [
      {
        name: "상품",
        description: "웹에 등록된 상품",
        type: 3,
        required: true,
        autocomplete: true,
      },
      {
        name: "분류",
        description: "자판기상품 또는 개별상품",
        type: 3,
        required: true,
        choices: [
          { name: "자판기상품", value: "vending" },
          { name: "개별상품", value: "individual" },
        ],
      },
    ],
  },
  {
    name: "삭제",
    description: "재고현황 채널에서 상품을 내립니다.",
    type: 1,
    options: [
      {
        name: "상품",
        description: "웹에 등록된 상품",
        type: 3,
        required: true,
        autocomplete: true,
      },
      {
        name: "분류",
        description: "내릴 분류",
        type: 3,
        required: true,
        choices: [
          { name: "자판기상품", value: "vending" },
          { name: "개별상품", value: "individual" },
        ],
      },
    ],
  },
  {
    name: "재고현황",
    description: "지금 어떤 상품이 재고가 있고 없는지 실시간으로 봅니다.",
    type: 1,
    options: [
      {
        name: "채널",
        description: "관리자: 이 채널에 자동으로 갱신되는 재고판을 올립니다",
        type: 7,
        channel_types: [0, 5],
        required: false,
      },
    ],
  },
  {
    name: "임배드생성",
    description: "메시지를 만들어 원하는 채널로 보냅니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
  },
  {
    name: "입고알림",
    description: "상품이 입고되면 알림을 보낼 채널을 정합니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
    options: [
      {
        name: "채널",
        description: "입고 알림을 보낼 채널",
        type: 7,
        channel_types: [0, 5],
        required: true,
      },
      {
        name: "역할",
        description: "알림과 함께 멘션할 역할 (선택)",
        type: 8,
        required: false,
      },
    ],
  },
  {
    name: "환영설정",
    description: "새 멤버가 들어오면 환영 메시지를 올릴 채널을 정합니다 (관리자)",
    type: 1,
    options: [
      { name: "채널", description: "환영 메시지를 올릴 채널", type: 7, channel_types: [0, 5], required: true },
      { name: "인증채널", description: "처음 오셨나요? 1번 — 인증 채널", type: 7, channel_types: [0, 5], required: false },
      { name: "규칙채널", description: "규칙·이용약관 채널", type: 7, channel_types: [0, 5], required: false },
      { name: "구매채널", description: "자판기·구매 채널", type: 7, channel_types: [0, 5], required: false },
      { name: "문의채널", description: "문의 채널", type: 7, channel_types: [0, 5], required: false },
      { name: "웹사이트", description: "웹사이트 열기 버튼 주소 (비우면 doesmc.xyz)", type: 3, required: false },
      { name: "입장로그", description: "입장 로그 카드(프로필 · 가입일 · 입장 시각 · ID)를 올릴 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "퀴즈",
    description: "오늘의 퀴즈를 보거나 정답을 냅니다 · 기회 2번, 맞히면 포인트 (나만 보여요)",
    type: 1,
    options: [{ name: "정답", description: "내 답 (비우면 오늘 문제 보기)", type: 3, required: false, max_length: 200 }],
  },
  {
    name: "퀴즈출제",
    description: "오늘의 퀴즈를 내고 채널에 안내를 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "문제", description: "퀴즈 문제", type: 3, required: true, max_length: 500 },
      { name: "정답", description: "정답 (여러 개면 쉼표로)", type: 3, required: true, max_length: 500 },
      { name: "보상", description: "맞히면 줄 포인트 (기본 50)", type: 4, required: false, min_value: 0, max_value: 100000 },
      { name: "채널", description: "안내를 올릴 채널 (비우면 지금 채널)", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "숫자맞추기",
    description: "채널에 숫자 맞추기를 시작합니다 · 숫자만 보내면 ✅/❌ (관리자)",
    type: 1,
    options: [
      { name: "숫자", description: "정답 숫자", type: 4, required: true, min_value: 0 },
      { name: "채널", description: "게임 채널", type: 7, channel_types: [0], required: true },
      { name: "최소", description: "범위 시작 (예: 600)", type: 4, required: false },
      { name: "최대", description: "범위 끝 (예: 900)", type: 4, required: false },
      { name: "상품", description: "맞힌 사람에게 줄 상품", type: 3, required: false, max_length: 200 },
    ],
  },
  {
    name: "내정보",
    description: "내 누적 구매 · 포인트 · 등급 · 랭킹을 카드로 보여 줍니다 (나만 보여요)",
    type: 1,
  },
  {
    name: "문의대기",
    description: "문의 대기 현황 패널을 채널에 올립니다 · 3분마다 갱신 (관리자)",
    type: 1,
  },
  {
    name: "건의함",
    description: "익명 건의 · 컨텐츠 추천 패널을 이 채널에 올립니다 (관리자)",
    type: 1,
  },
  {
    name: "익명건의함",
    description: "익명 건의함 패널을 이 채널에 올립니다 (관리자)",
    type: 1,
    options: [{ name: "받을채널", description: "건의가 올라올 관리자 채널 · 비우면 관리자 로그 채널", type: 7, channel_types: [0, 5], required: false }],
  },
  {
    name: "템플릿",
    description: "이용약관 · 업체소개 · 등급혜택 같은 안내 패널을 채널에 올립니다 (관리자)",
    type: 1,
    options: [
      {
        name: "종류",
        description: "올릴 패널",
        type: 3,
        required: true,
        choices: [
          { name: "이용약관", value: "terms" },
          { name: "업체소개", value: "intro" },
          { name: "등급혜택", value: "tiers" },
        ],
      },
      { name: "링크1", description: "이용약관 주소 (업체소개는 사이트 주소) — 비우면 기본값", type: 3, required: false },
      { name: "링크2", description: "개인정보처리방침 주소 — 비우면 기본값", type: 3, required: false },
    ],
  },
  {
    name: "재고요청",
    description: "재고 요청 패널을 채널에 올립니다 (관리자)",
    type: 1,
    options: [
      {
        name: "받을채널",
        description: "손님 요청을 받을 채널 (한 번 지정하면 기억해요)",
        type: 7,
        channel_types: [0, 5],
        required: false,
      },

    ],
  },
  {
    name: "프록시등록",
    description: "프록시(대리판매) 등록 패널을 이 채널에 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "신청 승인·거절 카드를 받을 관리자 채널 (처음 한 번)", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "랭킹관리",
    description: "구매 랭킹 · 리더보드에서 사람을 빼거나 다시 넣습니다 (관리자)",
    type: 1,
    options: [
      {
        name: "동작",
        description: "제외 · 복구 · 목록",
        type: 3,
        required: true,
        choices: [
          { name: "제외 (랭킹에서 빼기)", value: "hide" },
          { name: "복구 (다시 넣기)", value: "show" },
          { name: "목록 (빠진 사람 보기)", value: "list" },
        ],
      },
      { name: "유저", description: "대상 유저 (제외 · 복구 때)", type: 6, required: false },
    ],
  },
  {
    name: "코인대행",
    description: "코인대행(LTC · TRX) 패널을 이 채널에 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "주문 송금·거절 카드를 받을 관리자 채널 (처음 한 번)", type: 7, channel_types: [0, 5], required: false },
      { name: "로그채널", description: "송금 완료 대행로그(이미지)를 올릴 채널", type: 7, channel_types: [0, 5], required: false },
      { name: "입고채널", description: "코인 입고로그(이미지)를 올릴 채널", type: 7, channel_types: [0, 5], required: false },
      { name: "후기채널", description: "코인대행 후기(이미지)를 올릴 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "vip",
    description: "내 VIP 등급 · 다음 등급 · 전용 채널 · 맞춤 계정 요청",
    type: 1,
  },
  {
    name: "vip설정",
    description: "VIP 전용 채널 카테고리 · 매니저 역할을 정합니다 (관리자)",
    type: 1,
    options: [
      { name: "카테고리", description: "VIP 전용 채널을 만들 카테고리", type: 7, channel_types: [4], required: false },
      { name: "매니저역할", description: "VIP 채널에 같이 들어갈 · 호출될 역할", type: 8, required: false },
    ],
  },
  {
    name: "질문",
    description: "상품, 재고, 충전, 내 주문까지 AI에게 바로 물어봅니다 (나만 보여요)",
    type: 1,
    options: [{ name: "내용", description: "궁금한 것을 적어 주세요", type: 3, required: true, max_length: 500 }],
  },
  {
    name: "학습",
    description: "DOES AI에게 질문과 답을 가르칩니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
    options: [
      { name: "질문", description: "손님이 물어볼 만한 질문", type: 3, required: true, max_length: 200 },
      { name: "답", description: "AI가 알려 줄 답", type: 3, required: true, max_length: 600 },
    ],
  },
  {
    name: "도스야설정",
    description: "채팅에서 '도스야' 부르면 답하는 봇을 켜고 끕니다 (관리자)",
    type: 1,
    options: [
      {
        name: "동작",
        description: "켜기 또는 끄기",
        type: 3,
        required: true,
        choices: [
          { name: "켜기", value: "on" },
          { name: "끄기", value: "off" },
        ],
      },
    ],
  },
  {
    name: "전광판",
    description: "DOES 거래소 전광판을 채널에 고정합니다 (관리자 · 5분마다 갱신)",
    type: 1,
  },
  {
    name: "닉네임",
    description: "마크 닉네임 · UUID로 스킨 · 망토 · 닉네임 이력 · 하이픽셀을 조회합니다",
    type: 1,
    options: [{ name: "이름", description: "닉네임 또는 UUID", type: 3, required: true, max_length: 36 }],
  },
  {
    name: "도스마켓",
    description: "도스마켓 패널(판매 등록 · 매물 · 내 구매 · 안전거래)을 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "판매 신청 · 정산 · 신고 카드를 받을 관리자 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "안전거래",
    description: "DOES가 돈을 맡아 주는 안전거래 링크를 만듭니다",
    type: 1,
  },
  {
    name: "도스플랜",
    description: "도스플랜(BASIC PASS · DOES PASS+) 혜택을 보고 구독합니다",
    type: 1,
    options: [{ name: "공개", description: "채널에 패널로 올리기 (관리자)", type: 5, required: false }],
  },
  {
    name: "역할혜택",
    description: "등급 역할과 도스플랜 역할의 혜택을 봅니다",
    type: 1,
    options: [{ name: "공개", description: "채널에 패널로 올리기 (관리자)", type: 5, required: false }],
  },
  {
    name: "렌탈",
    description: "계정 렌탈 패널을 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "반납 · 등록 카드를 받을 관리자 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "시즌패스",
    description: "내 DOES 시즌패스 (레벨 · 일반 보상 · 패스 보상)를 봅니다",
    type: 1,
  },
  {
    name: "케어",
    description: "DOES 케어(계정 보장 구독) 안내 패널을 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "보상 신청 카드를 받을 관리자 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "매입",
    description: "계정 매입 · 보상판매 안내 패널을 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "매입 신청 카드를 받을 관리자 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "구해드림",
    description: "구해드림(원하는 계정 주문) 패널을 이 채널에 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "승인채널", description: "주문 카드(수락·납품·거절)를 받을 관리자 채널", type: 7, channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "코인입고",
    description: "코인 입고로그를 직접 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "코인", description: "입고된 코인", type: 3, required: true, choices: [{ name: "LTC", value: "ltc" }, { name: "TRX", value: "trx" }] },
      { name: "수량", description: "입고된 수량", type: 10, required: true },
      { name: "현재재고", description: "입고 후 지갑에 있는 수량 (선택)", type: 10, required: false },
    ],
  },
  {
    name: "다이아채굴",
    description: "다이아 캐기 패널을 채널에 올립니다 (관리자)",
    type: 1,
  },
  {
    name: "초대이벤트",
    description: "초대 이벤트 패널을 올립니다 · 기간을 정하면 등수와 마감이 함께 나옵니다 (관리자)",
    type: 1,
    options: [
      { name: "시작", description: "이벤트 시작 날짜 (예: 2026-12-31)", type: 3, required: false },
      { name: "끝", description: "이벤트 끝 날짜 (예: 2027-01-07) · 그날 밤 12시에 마감", type: 3, required: false },
      { name: "보상1위", description: "1위 보상 (예: 마인크래프트 정품 계정)", type: 3, required: false, max_length: 100 },
      { name: "보상2위", description: "2위 보상", type: 3, required: false, max_length: 100 },
      { name: "보상3위", description: "3위 보상", type: 3, required: false, max_length: 100 },
    ],
  },
  {
    name: "초대랭킹",
    description: "초대 랭킹판을 올립니다 · 기간을 정하면 그 기간 초대만 셉니다 · 1시간마다 갱신 (관리자)",
    type: 1,
    options: [
      { name: "시작", description: "랭킹 시작 날짜 (예: 2026-12-01) · 비우면 전체 기간", type: 3, required: false },
      { name: "끝", description: "랭킹 끝 날짜 (예: 2026-12-31) · 비우면 전체 기간", type: 3, required: false },
    ],
  },
  {
    name: "초대로그",
    description: "누가 누구를 초대했는지 올릴 채널을 정합니다 (관리자)",
    type: 1,
    options: [{ name: "채널", description: "초대 로그 채널", type: 7, channel_types: [0, 5], required: true }],
  },
  {
    name: "뽑기로그",
    description: "랜덤뽑기 결과(누가 무엇을 뽑았는지)를 올릴 채널을 정합니다 (관리자)",
    type: 1,
    options: [{ name: "채널", description: "뽑기 로그 채널", type: 7, channel_types: [0, 5], required: true }],
  },
  {
    name: "랜덤뽑기",
    description: "랜덤뽑기 패널을 채널에 올립니다 · 한 번에 잔액에서 차감 (관리자)",
    type: 1,
  },
  {
    name: "서버상황",
    description: "관리자 온라인/오프라인 패널을 채널에 올립니다 (관리자)",
    type: 1,
    // 관리자 확인은 명령 처리에서 한다 (권한 필터로 목록에서 숨지 않게)
    options: [
      {
        name: "대상",
        description: "상태를 보여줄 관리자 (비우면 기본 관리자)",
        type: 6,
        required: false,
      },
    ],
  },
  {
    name: "계정등록",
    description: "마크 계정 판매 글을 올립니다 (관리자)",
    type: 1,
    options: [
      { name: "닉네임", description: "마인크래프트 닉네임", type: 3, required: true, min_length: 3, max_length: 16 },
      { name: "가격", description: "판매 가격 (원)", type: 4, required: true, min_value: 0 },
      { name: "접두사", description: "채널·제목 앞에 붙일 말 (예: NON, 비우면 지난번 값)", type: 3, required: false, max_length: 12 },
      { name: "카테고리", description: "채널을 만들 카테고리 (한 번 정하면 기억해요)", type: 7, required: false, channel_types: [4] },
    ],
  },
  {
    name: "추천인",
    description: "추천인 코드 안내를 채널에 올립니다",
    type: 1,
    // 관리자 확인은 명령 처리에서 한다 (권한 필터로 목록에서 숨지 않게)
  },
] as const;

/** DOES 봇 서버에만 올리는 명령 (티켓 · 이벤트) */
export const DOES_BOT_COMMANDS = [
  {
    name: "티켓설정",
    description: "티켓 카테고리 · 주제 · 멘션 역할 · 로그 채널을 버튼으로 설정합니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
  },
  {
    name: "티켓패널",
    description: "티켓 열기 패널을 채널에 올립니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
    options: [
      { type: 7, name: "채널", description: "올릴 채널 (비우면 지금 채널)", channel_types: [0, 5], required: false },
      { type: 3, name: "제목", description: "패널 제목", required: false, max_length: 100 },
      { type: 3, name: "설명", description: "패널 설명", required: false, max_length: 1000 },
      { type: 3, name: "이미지", description: "배너 이미지 URL", required: false, max_length: 500 },
    ],
  },
  {
    name: "임배드",
    description: "FRESH MFA · 망토 상품 카드를 재고와 함께 채널에 올립니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
    options: [
      {
        type: 3,
        name: "종류",
        description: "올릴 상품 카드",
        required: true,
        choices: [
          { name: "FRESH MFA", value: "fresh_mfa" },
          { name: "망토", value: "cape" },
        ],
      },
      { type: 7, name: "채널", description: "올릴 채널 (비우면 지금 채널)", channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "태그이벤트",
    description: "서버 태그 착용자만 참여하는 추첨 이벤트를 엽니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
    options: [
      { type: 3, name: "경품", description: "경품 이름", required: true, max_length: 100 },
      { type: 4, name: "당첨자수", description: "뽑을 인원", required: true, min_value: 1, max_value: 50 },
      { type: 4, name: "시간", description: "진행 시간 (1시간 단위, 최대 336시간)", required: true, min_value: 1, max_value: 336 },
      { type: 3, name: "내용", description: "이벤트 설명 (선택)", required: false, max_length: 1000 },
      { type: 7, name: "채널", description: "올릴 채널 (비우면 지금 채널)", channel_types: [0, 5], required: false },
    ],
  },
  {
    name: "태그현황",
    description: "서버 태그 착용자 수를 확인하고 지금 다시 집계합니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
  },
  {
    name: "이벤트생성",
    description: "참여하기 버튼으로 응모하는 추첨 이벤트를 엽니다 (관리자)",
    type: 1,
    default_member_permissions: "32",
    options: [
      { type: 3, name: "경품", description: "경품 이름", required: true, max_length: 100 },
      { type: 4, name: "당첨자수", description: "뽑을 인원", required: true, min_value: 1, max_value: 50 },
      { type: 4, name: "시간", description: "진행 시간 (1시간 단위, 최대 336시간)", required: true, min_value: 1, max_value: 336 },
      { type: 3, name: "내용", description: "이벤트 설명 (선택)", required: false, max_length: 1000 },
      { type: 7, name: "채널", description: "올릴 채널 (비우면 지금 채널)", channel_types: [0, 5], required: false },
    ],
  },
] as const;
