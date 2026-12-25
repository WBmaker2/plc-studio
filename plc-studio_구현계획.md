# 🤝 PLCStudio (`plc-studio`) — 전문적 학습공동체(전학공) 계획→활동→정산·결과보고서 올인원 빌더 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK)와 **`gemini-3.5-flash-lite`** 모델의 **다건 영수증·활동 메모 멀티모달 고속 OCR, `Code Execution`(지원금 목별 집행률·1인당 협의비 상한 1원 단위 검산), 1M 대용량 컨텍스트**를 결합하여, 학교 전문적 학습공동체(전학공)·교사 연구회의 **① 연초 운영계획서, ② 월별 활동록, ③ 지원금 예산 정산서, ④ 연말 운영 결과보고서** 4종 행정 서류를 하나의 워크스페이스에서 일관되게 관리하고 **전학공 `.hwpx` 4종 패키지 및 일괄 ZIP**으로 출력하는 **Vite + React + TypeScript 기반 교사 공동체 행정 웹앱**입니다.
>
> * **영어 프로젝트명**: `PLCStudio`
> * **권장 프로젝트 폴더명**: `plc-studio`

> [!CAUTION]
> **영수증 결제 정보(카드번호·결제자) 로컬 마스킹 설계 원칙**
> * 법인카드·학교카드 영수증 사진에는 **카드번호 일부, 승인번호, 결제자 성명**이 포함될 수 있습니다.
> * 본 앱은 영수증 업로드 시 **로컬 Canvas 가림막으로 카드번호·결제자 영역을 마스킹**한 뒤 `결제일시 · 상호명 · 품목 · 수량 · 단가 · 총액`만 추출하고, 회원 교사 실명 명단도 브라우저 로컬(`LocalMemberMap`)에만 보관해 최종 `.hwpx` 생성 시에만 결합합니다.

---

## 1. 기획 목표 및 현장 업무 해결 가치

* **대상 사용자**: 전문적 학습공동체(전학공) 대표 교사, 교과·학년 연구회 총무, 연구부 전학공 취합 담당자
* **해결하는 현장 Pain Point**:
  1. **연중 4종 행정 서류 중복 작성**: 연초에 계획서를 쓰고, 매달 활동록과 사진을 폴더에 쌓아 두었다가, 연말에 다시 모든 활동록과 영수증을 뒤져 결과보고서와 정산서를 처음부터 다시 쓰는 비효율 해소.
  2. **지원금 집행 규정(1인당 협의비·도서/다과 비율) 검산 실수**: 시도교육청·학교별 전학공 예산 지침(예: 1인 1회 협의비/다과비 상한 5,000원, 총액 대비 협의비 비율 30~40% 이하 제한, 도서구입비·강사비 한도)을 영수증마다 계산하다 규정 위반으로 정산 반려되는 사고 예방.
  3. **활동 기록의 자산화**: 매달 2분만 메모·사진·영수증을 올려두면 연말에 **버튼 한 번으로 전체 활동록을 종합한 연말 결과보고서(`.hwpx`)**가 완성되는 누적형 워크플로우 구현.

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

```mermaid
flowchart TD
    subgraph Client["🖥️ plc-studio (Vite + React + TypeScript BYOK SPA)"]
        Setup["📝 전학공 기본 정보 & 예산 지침 설정<br/>공동체명 · 연구 주제 · 회원 수(로컬 명단) · 총 지원금 · 1인당 협의비 상한"]
        LogIn["📅 월별 활동록 & 영수증 누적 입력<br/>짧은 협의 메모 · 참석 인원 · 활동 사진 · 영수증 사진 다건"]
        Mask["🛡️ 영수증 카드번호 로컬 Canvas 마스킹 & 압축"]
        BudgetEng["🧮 결정론적 예산·규정 검산기 (plcBudgetEngine.ts)<br/>목별 합계 · 잔액 · 집행률 · 1인당 협의비 상한 위반 100% 검산"]
        Dash["📊 4-Tab 전학공 연간 워크스페이스<br/>연초 계획서 · 월별 활동록 타임라인 · 예산 정산 대장 · 연말 결과보고서"]
        Export["📦 전학공 4종 .hwpx 패키지 출력 엔진<br/>계획서 · 월별 활동록 · 정산서 · 결과보고서 .hwpx / 일괄 ZIP / CSV"]
        DB[("💾 IndexedDB (로컬 영구 보관)<br/>1년 누적 활동록 · 영수증 OCR 결과 · 압축 활동 사진")]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 3단계 전학공 문서·정산 파이프라인"]
        S1["Stage 1: 연초 운영계획서 & 월별 활동록 초안 생성<br/>response_format: JSON Schema · thinking: medium<br/>목적 · 월별 연구 주제 · 기대 효과 · 협의록 행정 문체 다듬기"]
        S2["Stage 2: 영수증 다건 고속 배치 OCR (+ Zoom 재판독)<br/>3~5장 배치(<2MB) · thinking: minimal (난독 시 code_execution Zoom)<br/>날짜 · 상호 · 목 분류(도서/협의비/재료/강사) · 품목 · 금액 JSON"]
        S3["Stage 3: 1년 누적 활동록 → 연말 결과보고서 종합<br/>1M 컨텍스트 + tools: code_execution · thinking: medium/high<br/>연간 성과 요약 · 총 이수시간/예산 집행률 검산 · 차년도 제언"]
    end

    Setup --> S1 --> Dash
    LogIn --> Mask --> S2 --> BudgetEng --> Dash
    LogIn --> S1
    Dash -->|"연말 [결과보고서 종합] 클릭"| S3 --> Dash
    Dash <--> DB
    Dash --> Export
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 1년 치 활동록·정산 데이터 누적 관리 SPA, GitHub Pages 정적 배포 |
| **스타일링 / 차트** | **Tailwind CSS v4** + `lucide-react` + SVG 차트 | 목별 예산 집행률 게이지, 1인당 협의비 상한 경고 배지, A4 공문 인쇄 |
| **Gemini API 연동** | **`@google/genai` (최신 Interactions API)** | `gemini-3.5-flash-lite` 인라인 영수증 배치 OCR, `code_execution` Zoom·정산 검산, 1M 종합 |
| **전처리 / 저장 / 스키마** | **HTML5 Canvas** + **`idb` (IndexedDB)** + **Zod** | 영수증 카드번호 마스킹, 연간 활동록·사진 로컬 영구 보관(JSON 백업/복원 지원) |
| **`.hwpx` 4종 패키지** | **`jszip`** + 커스텀 **OWPML(KS X 6101) `.hwpx` 빌더** | 계획서·활동록·정산서·결과보고서 4종 `.hwpx` 및 일괄 `.zip` 생성 |
| **테스트** | **Vitest** + **Playwright** | 1인당 협의비 상한·비율 제한 검산, 영수증 합계 검산, `.hwpx` 4종 ZIP 검증 |

---

## 3. `gemini-3.5-flash-lite` 3단계 전학공 라이프사이클 파이프라인

> [!IMPORTANT]
> **예산 규정 검산 & 1년 데이터 유실 방지 설계**
> * **이중 예산 검산 (`plcBudgetEngine.ts` + `code_execution`)**: 영수증 OCR로 추출한 품목·금액을 TypeScript 순수 함수가 ① **총 지원금 대비 집행액·잔액·집행률(%)**, ② **협의비(다과비) 1인당 상한(`총액 / 참석 인원 > 상한액` 시 즉시 경고)**, ③ **총 지원금 대비 협의비 비중 상한(예: 40% 이하)**을 1원 오차 없이 실시간 검산합니다.
> * **JSON 백업/복원**: 1년간 브라우저 `IndexedDB`에 누적하는 특성상, `[💾 전체 데이터 JSON 백업/불러오기]` 기능을 기본 제공해 PC 교체나 학기 이동 시에도 데이터가 유실되지 않도록 보호합니다.
> * **구형 파라미터 제거**: `temperature`, `top_p`, `top_k`를 제거하고 `generation_config.thinking_level`만 단계별로 제어합니다.

### 3.1. 단계별 API 호출 시퀀스

```mermaid
sequenceDiagram
    autonumber
    actor Leader as 전학공 대표 교사
    participant App as plc-studio 앱
    participant S1 as Stage 1: 계획서·활동록 다듬기<br/>(medium + JSON)
    participant S2 as Stage 2: 영수증 배치 OCR<br/>(minimal / Zoom)
    participant S3 as Stage 3: 연말 결과보고서 종합<br/>(1M + code_execution)

    Leader->>App: 연초 연구 주제·회원 수·총 지원금 입력 → [운영계획서 생성]
    App->>S1: 기본 정보 + 예산 지침 → 공문 표준 운영계획서 JSON 생성
    S1-->>Leader: 탭 1 운영계획서 확인·편집 & .hwpx 저장
    loop 매월 활동 누적 (3월~12월)
        Leader->>App: 월별 협의 메모 + 참석 인원 + 영수증 사진 업로드(카드번호 마스킹)
        App->>S2: 마스킹 영수증 3~5장 배치 OCR (난독 시 code_execution Zoom)
        S2-->>App: 날짜·상호·품목·목 분류·금액 JSON
        App->>App: plcBudgetEngine.ts 1인당 협의비 상한·잔액 즉시 검산 & IndexedDB 저장
    end
    Leader->>App: 연말 [📘 결과보고서 & 정산서 일괄 종합] 클릭
    App->>S3: 연초 계획서 + 1년 누적 활동록 전체 + 검산된 정산 요약(1M 컨텍스트) + code_execution
    S3-->>App: 연간 성과 요약 · 실천 사례 · 예산 집행 총평 · 차년도 제언 JSON
    App-->>Leader: 전학공 4종 .hwpx 일괄 ZIP & 정산 CSV 다운로드 활성화
```

### 3.2. 핵심 Interactions API 요청 코드 스니펫

```typescript
// Stage 2: 전학공 영수증 다건 배치 OCR 및 예산 목 자동 분류 (thinking_level: minimal)
const stage2Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: [
    {
      type: "text",
      text: `아래 ${batch.length}장의 전문적 학습공동체 지출 영수증(카드번호 마스킹 완료)을 판독해 JSON으로 추출해줘.
- receiptDate: YYYY-MM-DD
- merchantName: 상호명
- budgetCategory: "BOOK"(도서구입비) | "REFRESHMENT"(협의비/다과비) | "MATERIAL"(수업·연구재료비) | "LECTURER"(외부강사비) | "OTHER"
- items: [{ name, quantity, unitPrice, lineTotal }]
- totalAmount: 영수증 최종 합계 금액(정수, 원)
- ocrConfidence: "HIGH" | "MEDIUM" | "LOW_CHECK_NEEDED" (금액 합계 불일치나 흐림 시 LOW_CHECK_NEEDED)`,
    },
    ...batch.flatMap((r) => [
      { type: "text" as const, text: `[${r.receiptId} / 연동 활동: ${r.sessionLabel}]` },
      { type: "image" as const, data: r.maskedBase64Jpeg, mime_type: "image/jpeg" as const },
    ]),
  ],
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: receiptOcrBatchJsonSchema,
  },
  generation_config: { thinking_level: "minimal" },
});
```

---

## 4. 출력 엔진 설계 (전학공 `.hwpx` 4종 패키지 & 일괄 ZIP)

`plcHwpxBuilder.ts`는 `JSZip` + OWPML(KS X 6101, `mimetype` 무압축 `STORE`, A4 공문 여백, XML 이스케이프)로 학교 결재·보고에 바로 제출하는 **4종 `.hwpx` 문서**를 생성합니다.

1. **`[📄 1_전학공_운영계획서.hwpx]`**: 목적·방침·회원 명단 표(로컬 실명 결합)·월별 추진 계획 표(`<hp:tbl>`)·예산 집행 계획 표.
2. **`[📝 2_월별_활동록_모음.hwpx]`**: 회차별 일시·장소·참석 인원·협의 주제·주요 논의 내용·실천 과제 표(페이지 나누기 정리).
3. **`[💰 3_지원금_예산정산서.hwpx]`**: 목별 배정액·집행액·잔액·집행률 총괄표 + 일자별 영수증 상세 집행 내역표 + 1인당 협의비 상한 준수 확인 요약.
4. **`[📘 4_연말_운영결과보고서.hwpx]`**: 연간 총 활동 횟수·누적 시간·수업 적용 성과·예산 집행 총평·성찰 및 차년도 발전 방안.
5. **`[📦 4종 전체 일괄 ZIP]`** + **`[📊 에듀파인 정산용 CSV]`**.

---

## 5. UI/UX 화면 구성 명세 및 프로젝트 디렉토리 구조 (`plc-studio/`)

### 화면 레이아웃
* **상단 진행 현황 바**: `총 활동 8회 (18시간)` · `예산 집행률 84.2% (잔액 158,000원)` · `협의비 규정 위반 0건` · `[💾 JSON 백업]` · `[📦 4종 .hwpx ZIP]`
* **4-Tab 워크스페이스**:
  * **탭 1 — 연초 운영계획서**: 공동체명·주제·목별 예산 한도·1인당 협의비 상한 설정 및 공문 미리보기/인라인 편집
  * **탭 2 — 월별 활동록 타임라인**: `[+ 활동 기록 추가]` → 짧은 메모 입력 시 행정 문체 활동록 자동 정리 + 활동 사진 로컬 보관
  * **탭 3 — 영수증 OCR & 예산 정산 대장**: 다건 영수증 마스킹 업로드 → 목별 도넛 차트 + **1인당 협의비 상한 초과 빨간 경보** + 품목 인라인 검산 수정
  * **탭 4 — 연말 결과보고서 스튜디오**: 1년 기록 원클릭 종합 → 인라인 수정 → `.hwpx` / A4 인쇄

### 프로젝트 디렉토리 구조

```text
plc-studio/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, jszip, idb, lucide-react, vitest
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── plc.ts                      # PlcConfig, BudgetRuleLimits, ActivitySessionLog, ParsedReceipt, PlcFinalReport
    ├── schemas/
    │   └── plcSchemas.ts               # Stage 1~3 JSON Schema & Zod 검증기
    ├── services/
    │   ├── privacy/
    │   │   └── receiptCanvasMasker.ts  # 영수증 카드번호·결제자 로컬 Canvas 마스킹 & 1600px 압축
    │   ├── budget/
    │   │   ├── plcBudgetEngine.ts      # 목별 합계·집행률·잔액·1인당 협의비 상한·비율 제한 1원 단위 검산
    │   │   └── settlementCsvExporter.ts # 에듀파인 정산 참고용 UTF-8 BOM CSV
    │   ├── gemini/
    │   │   ├── geminiClient.ts         # @google/genai 래퍼, 429 순차 폴백
    │   │   └── plcPipeline.ts          # Stage 1 계획/활동록 → Stage 2 영수증 OCR/Zoom → Stage 3 연말보고서 1M 종합
    │   ├── hwpx/
    │   │   ├── plcHwpxBuilder.ts       # 전학공 4종 .hwpx & 일괄 ZIP 빌더 (mimetype STORE)
    │   │   ├── xmlEscape.ts
    │   │   └── templates/              # containerXml.ts, contentHpf.ts, headerXml.ts, plan/log/budget/reportSectionXml.ts
    │   └── storage/
    │       └── plcDb.ts                # IndexedDB 연간 활동 누적 저장 & JSON 백업/복원
    ├── hooks/
    │   └── usePlcWorkspace.ts
    ├── components/
    │   ├── PlcHeaderBar.tsx
    │   ├── BackupRestoreModal.tsx      # 1년 데이터 JSON 내보내기/가져오기
    │   └── tabs/
    │       ├── AnnualPlanTab.tsx
    │       ├── ActivityLogsTab.tsx
    │       ├── BudgetSettlementTab.tsx # 영수증 마스킹 OCR + 1인당 협의비 경보 + 목별 차트
    │       └── FinalReportTab.tsx
    └── __tests__/
        ├── plcBudgetEngine.test.ts     # 1인당 협의비 초과, 협의비 40% 비중 초과, 잔액 마이너스 검산 테스트
        └── plcHwpxBuilder.test.ts      # 4종 .hwpx 및 ZIP 구조(mimetype STORE), XML 유효성 테스트
```

---

## 6. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>전학공 설정 · IndexedDB ·<br/>예산 규정 검산기"] --> P2["Phase 2<br/>Stage 1 계획서·활동록 &<br/>JSON 백업/복원"]
    P2 --> P3["Phase 3<br/>영수증 마스킹 &<br/>Stage 2 배치 OCR/Zoom"]
    P3 --> P4["Phase 4<br/>Stage 3 1M 결과보고서 &<br/>4종 .hwpx/ZIP 엔진"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>배포"]
```

* **자동화 검증 (`npx vitest run` / Playwright)**:
  * `plcBudgetEngine`: 참석 6명 협의비 영수증 `36,000원`(1인당 `6,000원` > 상한 `5,000원`) 시 즉시 규정 위반 경고를 띄우고, 총액 대비 협의비 비율 40% 초과 시 경고를 출력하는지 검증.
  * `plcHwpxBuilder`: 4종 `.hwpx` 모두 `mimetype` 무압축 최우선 배치 및 표 열 너비·XML 이스케이프 검증.
* **수동 실사용 검증**: 100만 원 지원금 기준 도서·다과·재료 영수증 10장과 월별 활동 메모 6건을 누적 입력해 ① 영수증 합계·잔액이 1원 오차 없이 일치하는지, ② 한컴 한글에서 4종 `.hwpx` 문서가 모두 오류 없이 열리는지 확인.
