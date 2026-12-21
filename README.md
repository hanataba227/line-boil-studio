# 🎨 Line Boil Studio

<table>
  <tr>
    <td align="center"><img src="public/example_input.jpg" width="360" alt="원본 이미지"></td>
    <td align="center"><img src="public/example_output.gif" width="360" alt="Line Boil GIF"></td>
  </tr>
  <tr>
    <th align="center">원본 이미지</th>
    <th align="center">Line Boil GIF</th>
  </tr>
</table>

이미지 한 장을 업로드하면 **Line Boil(선 떨림)** 효과를 적용한 GIF·APNG·MP4를 만들어 주는 웹 도구입니다.
모든 이미지 처리가 브라우저에서 수행되어 서버에 이미지가 전송되지 않습니다. 로그인도 필요 없습니다.

---

## ✨ 주요 기능

- PNG / JPG / WebP 업로드 (드래그앤드롭 · 클릭 · **Ctrl+V 붙여넣기**)
- **실시간 미리보기** — WebGL2(GPU)로 즉시 반영, 미지원 기기는 Web Worker(CPU)로 자동 전환
  - **🔍 확대**: 같은 패턴을 원본 해상도로 렌더해 드래그로 세부 확인
  - **누르고 있으면 원본 비교**, 재생/일시정지
- **🎲 다시 섞기** — 같은 설정으로 떨림 패턴만 새로 뽑기 (시드 기반, 재현 가능)
- 떨림 방식 **끊어지게 / 부드럽게**(끊김 없이 순환), **선만 떨기**(배경·면은 고정) + 민감도
- 출력 포맷 **GIF / APNG / MP4**
  - APNG: 풀컬러 + 부드러운 투명, "용량 줄이기(256색)" 옵션
  - MP4: SNS 업로드용, 3초 이상 반복 영상 (WebCodecs 지원 브라우저)
- 배경 **흰색 / 투명**, 가장자리 여백, 출력 크기 **원본·75%·50%·25%·300 DPI 환산**, 메모리 경고
- **여러 장 한꺼번에 (ZIP)** — 현재 설정으로 최대 30장 일괄 처리
- **설정 링크 복사** — 설정과 떨림 패턴을 주소에 담아 공유, 설정은 자동 저장
- 프리셋 3종 + 내 프리셋 만들기 · 이름 변경 · JSON 내보내기/가져오기
- 모바일 **공유하기**(Web Share), 단축키(Space · R · Ctrl+Enter · Esc)
- **한국어 / English** 페이지, **PWA**(홈 화면 설치 · 오프라인 동작)
- 진행률 · 생성 취소, 모든 무거운 작업은 Web Worker에서 스트리밍 처리

---

## 🌐 바로 사용하기

**[hanataba227.github.io/line-boil-studio](https://hanataba227.github.io/line-boil-studio/)** · [English](https://hanataba227.github.io/line-boil-studio/en/)

---

## 🎛️ 파라미터 설명

| 파라미터              | 범위        | 설명                                      | 낮을 때                   | 높을 때                       |
| --------------------- | ----------- | ----------------------------------------- | ------------------------- | ----------------------------- |
| **프레임 수**         | 2 – 12      | GIF를 구성하는 정지 프레임의 수           | 변화가 적고 파일이 가벼움 | 움직임이 풍부하고 파일이 커짐 |
| **FPS**               | 1 – 24      | 초당 표시되는 프레임 수 (재생 속도)       | 느리고 끊기는 느낌        | 빠르고 부드러운 떨림          |
| **변형 강도**         | 0.1 – 5.0   | 픽셀이 최대 몇 px 이동하는지 결정         | 미세한 떨림, 원본과 유사  | 크게 흔들리는 왜곡 효과       |
| **변형 규모 (Scale)** | 4 – 64      | 변위 노이즈의 공간적 크기                 | 자글자글한 세밀한 노이즈  | 넓고 부드러운 덩어리 변형     |
| **블러 강도 (Blur)**  | 0.01 – 0.20 | 변위 노이즈에 적용하는 가우시안 블러 비율 | 경계가 날카롭고 거친 변형 | 변형 경계가 매끄럽게 이어짐   |

### 프리셋 기본값

| 프리셋            | 프레임 수 | FPS | 변형 강도 | 변형 규모 | 블러 강도 |
| ----------------- | --------- | --- | --------- | --------- | --------- |
| Preset 1 — Subtle | 3         | 8   | 1.0       | 32        | 0.02      |
| Preset 2 — Soft   | 3         | 8   | 1.0       | 32        | 0.10      |
| Preset 3 — Bold   | 3         | 8   | 2.0       | 16        | 0.10      |

> **추천:** 선화·스케치에는 Subtle, 채색 일러스트에는 Soft, 강조 효과에는 Bold를 시작점으로 삼아보세요.

> 변형 강도·변형 규모는 **원본 해상도 기준 px** 값이에요. 출력 크기를 줄이면 같은 비율로 함께 줄어들어 모양이 유지돼요.

---

## 🗂️ 프로젝트 구조

```
line-boil-studio/
├── index.html · en/index.html     # 한국어 / 영어 엔트리 (Vite 멀티 페이지)
├── vite.config.ts                 # 빌드 + 서비스 워커 생성 플러그인
├── scripts/sw-template.js         # 서비스 워커 (오프라인 캐시)
├── public/                        # 아이콘 · 매니페스트 · robots.txt · sitemap.xml
└── src/
    ├── App.tsx                    # 메인 화면 (한 페이지 + 하단 사용법·FAQ)
    ├── main.tsx                   # 엔트리 (언어 결정 · 분석 · 서비스 워커 등록)
    ├── i18n/                      # 한국어·영어 사전, 사용법 문구
    ├── state/                     # reducer · 설정 저장/공유 링크 · 프리셋 검증
    ├── hooks/useLivePreview.ts    # 실시간 미리보기 (GPU / CPU)
    ├── components/                # 업로드 · 미리보기 · 파라미터 · 출력 · 사이드바 · 사용법
    ├── engine/
    │   ├── rng.ts                 # 시드 난수 (mulberry32)
    │   ├── displacement.ts        # 저해상도 노이즈 필드 (원본 좌표 기준)
    │   ├── gaussian-blur.ts
    │   ├── render.ts              # 프레임 렌더 (bilinear · premultiplied · 선만 떨기 · 순환)
    │   ├── webgl.ts               # 같은 규칙의 WebGL2 셰이더 렌더러
    │   ├── spec.ts                # 파라미터 → 렌더 스펙
    │   ├── job.ts · frames.worker.ts · frame-client.ts  # Worker 작업 (미리보기 · 노이즈 · 인코딩)
    │   ├── apng.ts                # 스트리밍 APNG 인코더
    │   ├── mp4.ts                 # MP4 (WebCodecs + mediabunny, 필요할 때만 로드)
    │   ├── batch.ts               # 여러 장 → ZIP
    │   ├── image.ts · encoder.ts  # 래스터화 · 최종 출력
    └── utils/                     # 출력 크기 · 파일 변환 · 다운로드
```

---

## 🛠️ 기술 스택

| 라이브러리                                          | 용도                           |
| --------------------------------------------------- | ------------------------------ |
| [React 18](https://react.dev) · [Vite](https://vite.dev) · [TypeScript](https://www.typescriptlang.org) | UI · 빌드 |
| [Tailwind CSS](https://tailwindcss.com) · [Radix Slider](https://www.radix-ui.com) | 스타일 · 슬라이더 |
| [gifenc](https://github.com/mattdesl/gifenc)        | GIF 인코딩                     |
| [pako](https://github.com/nodeca/pako)              | APNG 압축 (인코더는 자체 구현) |
| [mediabunny](https://mediabunny.dev)                | MP4 (WebCodecs)                |
| [fflate](https://github.com/101arrowz/fflate)       | ZIP                            |
| [Vitest](https://vitest.dev) · Testing Library      | 테스트                         |
| [GitHub Pages](https://pages.github.com)            | 정적 호스팅                    |

--------------------------------------------- | -------------------------------- |
| [React 18](https://react.dev)                 | UI 프레임워크                    |
| [Vite](https://vite.dev)                      | 빌드 도구                        |
| [TypeScript](https://www.typescriptlang.org)  | 타입 안전성                      |
| [Tailwind CSS](https://tailwindcss.com)       | 스타일링                         |
| [Radix UI](https://www.radix-ui.com)          | 슬라이더 · 토스트 등 UI 컴포넌트 |
| [gif.js](https://jnordberg.github.io/gif.js/) | 클라이언트 사이드 GIF 인코딩     |
| [UPNG.js](https://github.com/photopea/UPNG.js) | APNG 인코딩                      |
| [GitHub Pages](https://pages.github.com)      | 정적 호스팅                      |

---

## 🧑‍💻 개발

```bash
npm ci
npm run dev        # 개발 서버
npm run check      # lint + typecheck + test
npm run build      # 프로덕션 빌드 (dist/)
```

`main`에 push하면 GitHub Actions가 검증 후 GitHub Pages에 배포합니다. PR에서는 검증만 수행합니다.

방문 통계(선택): [GoatCounter](https://www.goatcounter.com) 코드를 저장소 변수 `VITE_GOATCOUNTER_CODE`에 넣으면 쿠키 없는 통계가 켜집니다. 비어 있으면 아무것도 불러오지 않습니다.

---

## 📄 라이선스

MIT
