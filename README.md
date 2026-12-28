# 🎨 Line Boil Studio

**한국어** · [English](README.en.md)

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

이미지 한 장을 업로드하면 **Line Boil(선 떨림)** 효과를 적용한 GIF·APNG·MP4, 또는 편집 툴에서 쓸 PNG 프레임·스프라이트 시트를 만들어 주는 웹 도구입니다.
모든 이미지 처리가 브라우저에서 수행되어 서버에 이미지가 전송되지 않습니다. 로그인도 필요 없습니다.

---

## ✨ 주요 기능

- PNG / JPG / WebP 업로드 (드래그앤드롭 · 클릭 · **Ctrl+V 붙여넣기**)
- **실시간 미리보기** — WebGL2(GPU)로 즉시 반영, 미지원 기기는 Web Worker(CPU)로 자동 전환
  - **🔍 확대**: 같은 패턴을 원본 해상도로 렌더해 드래그로 세부 확인
  - **누르고 있으면 원본 비교**, 재생/일시정지
- **🎲 다시 섞기** — 같은 설정으로 떨림 패턴만 새로 뽑기 (시드 기반, 재현 가능)
- **변형 보기** — 여러 결과를 한 화면에서 함께 재생해 고르기
  - 패턴 비교: 같은 설정, 패턴만 다른 4·6·9칸. "선택 안 한 것 새로 섞기"로 마음에 드는 칸만 남기며 고르기
  - 프리셋 비교: 같은 패턴으로 기본 프리셋 7종 + 최근 내 프리셋 (최대 9칸)
  - 칸을 누르면 적용, 체크한 칸은 현재 출력 설정으로 한꺼번에 받기 (여럿이면 ZIP)
- 떨림 방식 **끊어지게 / 부드럽게**(끊김 없이 순환), **선만 떨기**(배경·면은 고정) + 민감도
- 출력 포맷 **GIF / APNG / MP4**
  - APNG: 풀컬러 + 부드러운 투명, "용량 줄이기(256색)" 옵션
  - MP4: SNS 업로드용, 3초 이상 반복 영상 (WebCodecs 지원 브라우저)
- 프레임 내보내기 **PNG 프레임 / 스프라이트 시트**
  - PNG 프레임: 프레임마다 PNG 한 장씩 ZIP으로 (`frames.json`에 fps·프레임 수·크기). CapCut·Premiere·Clip Studio 같은 툴에서 이미지 시퀀스로 불러오기
  - 스프라이트 시트: 모든 프레임을 PNG 한 장에 격자 또는 가로 한 줄로. 게임 엔진·Aseprite용
- 캔버스 비율 **원본 · 1:1 · 4:5 · 3:4 · 9:16 · 16:9**: 여백을 채우거나 꽉 채워 자르기, SNS 권장 크기 또는 그림 해상도 유지
- 배경 **흰색 / 투명 / 직접 고른 색**, 가장자리 여백, 출력 크기 **원본·75%·50%·25%·300 DPI 환산**, 메모리 경고
- **여러 장 한꺼번에** — 현재 설정·같은 패턴으로 최대 30장 일괄 처리
  - 처리 전 대기열(썸네일·크기)에서 빼거나 더 넣기, 첫 파일로 만든 움직이는 미리보기로 설정 확인
  - 파일마다 상태·진행률, 실패하면 이유 표시, 실패만 다시 처리, 취소해도 끝난 결과는 유지
  - 파일별 받기 또는 전체 ZIP (PNG 프레임은 이미지별 폴더로)
- **설정 링크 복사** — 설정과 떨림 패턴을 주소에 담아 공유, 설정은 자동 저장
- 그림 종류별 프리셋 7종 — 내 그림으로 만든 썸네일, 마우스를 올리면(모바일은 길게 누르면) 움직임 미리보기
- 내 프리셋 만들기 · 이름 변경 · JSON 내보내기/가져오기 (떨림 방식까지 저장)
- 모바일 **공유하기**(Web Share), 단축키(Space · R · V · 1~9 · Ctrl+Enter · Esc)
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
| **변형 강도**         | 0.1 – 5.0   | 선이 움직이는 거리 (1.0 = 짧은 변 1080px 그림에서 평균 1px) | 미세한 떨림, 원본과 유사  | 크게 흔들리는 왜곡 효과       |
| **변형 규모 (Scale)** | 4 – 64      | 물결 하나의 크기 (그림 크기에 맞춰 함께 커짐) | 자글자글한 세밀한 노이즈  | 넓고 부드러운 덩어리 변형     |
| **블러 강도 (Blur)**  | 0.01 – 0.20 | 변위 노이즈에 적용하는 가우시안 블러 비율 | 경계가 날카롭고 거친 변형 | 변형 경계가 매끄럽게 이어짐   |

### 프리셋 기본값

| 프리셋 | 어울리는 그림 | 프레임 수 | FPS | 변형 강도 | 변형 규모 | 블러 강도 | 떨림 방식 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 섬세하게 | 선화·스케치 | 3 | 8 | 1.0 | 32 | 0.02 | 끊어지게 |
| 부드럽게 | 채색 일러스트 | 3 | 8 | 1.0 | 32 | 0.10 | 끊어지게 |
| 강하게 | 강조 효과 | 3 | 8 | 5.0 | 16 | 0.10 | 끊어지게 |
| 선만 떨기 | 채색은 두고 선만 움직이기 | 3 | 8 | 1.2 | 24 | 0.04 | 끊어지게 · 선만 (민감도 0.6) |
| 흐르듯이 | 몽환적인 분위기, 긴 루프 | 8 | 12 | 3.4 | 32 | 0.08 | 부드럽게 |
| 글자·로고 | 타이틀, 로고, 말풍선 | 3 | 6 | 0.6 | 12 | 0.05 | 끊어지게 · 선만 (민감도 0.5) |
| 거친 손맛 | 낙서, 크레용 느낌 | 4 | 10 | 3.0 | 8 | 0.02 | 끊어지게 |

프리셋마다 세기를 약·중·강으로 바꿀 수 있어요. 위 표는 처음 적용되는 추천 단계(강하게·흐르듯이는 강, 나머지는 중)의 값이에요.

> 프리셋은 효과 값과 떨림 방식만 바꾸고, 출력 포맷·크기·배경·여백은 그대로 둬요.

> 변형 강도·변형 규모는 **그림 크기에 비례**해요. 원본이 800px이든 5000px이든 같은 설정이면 화면에서 같은 세기로 보이고, 출력 크기를 줄여도 모양이 유지돼요. (예전에 만든 설정 링크와 내 프리셋은 예전 계산 그대로 재현돼요.)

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
    ├── state/                     # reducer · 설정 저장/공유 링크 · 프리셋 검증 · 변형 보기 상태
    ├── hooks/                     # 실시간 미리보기 (GPU / CPU) · 프리셋 썸네일 · 변형 칸 렌더
    ├── components/                # 업로드 · 미리보기 · 변형 그리드 · 파라미터 · 출력 · 사이드바 · 사용법
    ├── engine/
    │   ├── rng.ts                 # 시드 난수 (mulberry32)
    │   ├── displacement.ts        # 저해상도 노이즈 필드 (원본 좌표 기준)
    │   ├── canvas.ts              # 캔버스 비율·여백·배경 배치 (미리보기·출력 공용)
    │   ├── gaussian-blur.ts
    │   ├── render.ts              # 프레임 렌더 (bilinear · premultiplied · 선만 떨기 · 순환)
    │   ├── webgl.ts               # 같은 규칙의 WebGL2 셰이더 렌더러
    │   ├── spec.ts                # 파라미터 → 렌더 스펙
    │   ├── job.ts · frames.worker.ts · frame-client.ts  # Worker 작업 (미리보기 · 노이즈 · 인코딩)
    │   ├── apng.ts                # 스트리밍 APNG 인코더 · PNG 한 장 인코더
    │   ├── sprite.ts              # 스프라이트 시트 배치 계산
    │   ├── mp4.ts                 # MP4 (WebCodecs + mediabunny, 필요할 때만 로드)
    │   ├── batch.ts               # 파일 하나씩 생성 · 결과 ZIP 묶기
    │   ├── image.ts · encoder.ts  # 래스터화 · 최종 출력
    └── utils/                     # 출력 크기 · 파일 변환 · 다운로드
```

---

## 🛠️ 기술 스택

| 라이브러리 | 용도 |
| --- | --- |
| [React 18](https://react.dev) · [Vite](https://vite.dev) · [TypeScript](https://www.typescriptlang.org) | UI · 빌드 |
| [Tailwind CSS](https://tailwindcss.com) · [Radix Slider](https://www.radix-ui.com) | 스타일 · 슬라이더 |
| [gifenc](https://github.com/mattdesl/gifenc) | GIF 인코딩 |
| [pako](https://github.com/nodeca/pako) | APNG 압축 (인코더는 자체 구현) |
| [mediabunny](https://mediabunny.dev) | MP4 (WebCodecs) |
| [fflate](https://github.com/101arrowz/fflate) | ZIP |
| [Vitest](https://vitest.dev) · Testing Library | 테스트 |
| [GitHub Pages](https://pages.github.com) | 정적 호스팅 |

---

## 📜 변경 기록

[CHANGELOG.md](CHANGELOG.md)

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
