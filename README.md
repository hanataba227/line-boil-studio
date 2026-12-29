# 🎨 Line Boil Studio

**한국어** | [English](README.en.md)

<table>
  <tr>
    <td align="center"><img src=".github/images/vase.png" width="360" alt="화병을 그린 원본 그림"></td>
    <td align="center"><img src=".github/images/vase-boil.gif" width="360" alt="같은 그림의 선이 떨리는 GIF"></td>
  </tr>
  <tr>
    <th align="center">원본 그림</th>
    <th align="center">Line Boil GIF</th>
  </tr>
</table>

그림 한 장을 넣으면 **Line Boil(선 떨림)** 효과를 적용한 GIF, APNG, MP4, 또는 편집 툴에서 쓸 PNG 프레임, 스프라이트 시트를 만들어 주는 웹 도구입니다.
모든 이미지 처리가 브라우저에서 수행되어 서버에 이미지가 전송되지 않습니다. 로그인도 필요 없습니다.

---

## ✨ 주요 기능

- 들어오자마자 샘플 그림이 떨리고, 그림 없이도 모든 떨림과 세기를 눌러 볼 수 있어요
- PNG / JPG / WebP 넣기 (파일 고르기, 화면 어디에나 끌어다 놓기, **Ctrl+V 붙여넣기**)
- 그림 종류별 떨림 7종, 떨림마다 세기 **약, 중, 강**
- **버튼 한 번으로 받기** — 만들자마자 저장되고, 바꾼 것이 없으면 "다시 받기"로 같은 파일을 받아요
- **실시간 미리보기** — WebGL2(GPU)로 바로 반영, 지원하지 않는 기기는 Web Worker(CPU)로 자동 전환
  - 그림이나 O 키를 누르고 있으면 원본, 일시정지, 크게 보고 끌어서 옮기기
  - 넓은 화면에서는 세부 설정이 오른쪽에 따로 펼쳐져 첫 화면이 그대로예요. 좁은 화면에서는 아래로 펼쳐지고 작은 미리보기가 위에 남아요
- **다시 제작하기** — 같은 설정으로 떨림 무늬만 새로 만들기 (시드 기반, 재현 가능)
- **여러 떨림 비교하기** — 여러 결과를 한 화면에서 함께 재생해 고르기
  - 떨림 무늬: 같은 설정, 무늬만 다른 4, 6, 9칸. 체크한 칸은 두고 나머지만 새로 섞기
  - 떨림 종류: 같은 무늬로 기본 떨림 7종 + 최근 내 프리셋 (최대 9칸)
  - 칸을 누르면 적용, 체크한 칸은 한꺼번에 받기 (여럿이면 ZIP)
- 움직이는 방식 **끊어지게 / 이어지게**(끊김 없이 순환), **선만 떨기**(선을 찾아 그 선만 움직이고 배경과 면은 고정)와 연한 선까지 떨게 할지 조절
- **떨지 않을 곳 칠하기** — 글자나 배경처럼 가만히 둘 곳을 직접 칠하기. 칠한 곳은 받는 파일의 모든 장면에서 멈춰 있어요
- **용도 고르기** — 기본, X, 인스타그램 피드, 릴스와 쇼츠, 편집 프로그램. 하나만 고르면 형식, 비율, 크기가 한 번에 맞춰져요
- 형식 **GIF / APNG / MP4**
  - APNG: 원래 색 그대로 + 부드러운 투명, "용량 줄이기 (256색)" 옵션
  - MP4: SNS 업로드용, 3초 이상 반복 영상 (WebCodecs 지원 브라우저)
- 편집용 형식 **PNG 프레임 / 스프라이트 시트**
  - PNG 프레임: 한 장씩 PNG로 만들어 ZIP으로 (`frames.json`에 fps, 장수, 크기). CapCut, Premiere, Clip Studio 같은 툴에서 이미지 시퀀스로 불러오기
  - 스프라이트 시트: 모든 장면을 PNG 한 장에 격자 또는 가로 한 줄로. 게임 엔진, Aseprite용
- 비율 **원본, 1:1, 4:5, 3:4, 9:16, 16:9**: 여백을 채우거나 꽉 채워 자르기, SNS 권장 크기 또는 그림 해상도
- 배경 **흰색 / 투명 / 직접 고른 색**, 가장자리 여백, 크기 **원본, 긴 변 1080px까지, 75%, 50%, 25%, 300 DPI 환산**, 메모리 경고
- **여러 장 한꺼번에** — 지금 설정 그대로, 모두 같은 무늬로 최대 30장
  - 시작하기 전에 대기열에서 빼거나 더 넣고, 첫 파일로 만든 움직이는 미리보기로 설정 확인
  - 파일마다 상태와 진행률, 실패한 이유, 실패한 것만 다시. 취소해도 끝난 결과는 남아요
  - 파일별로 받거나 전체 ZIP (PNG 프레임은 이미지별 폴더로)
- **설정 링크 복사** — 설정과 떨림 무늬를 주소에 담아 공유. 설정은 자동 저장
- 내 프리셋 저장, 이름 바꾸기, 파일로 내보내기/가져오기
- 모바일 **공유하기**(Web Share), 단축키(Space, R, V, O, 1~9, Ctrl+Enter, Esc), 모든 조작을 키보드로
- **한국어 / English / 日本語** 페이지, **PWA**(홈 화면 설치, 오프라인 동작)
- 자세한 사용법과 단축키, 자주 묻는 질문, 개인정보 처리방침, 라이선스, 사이트맵 페이지
- **보안 정책** — 페이지가 다른 서버로 데이터를 보내지 못하게 브라우저가 막아요. 그림을 처리하는 Worker에도 지원하는 브라우저에서 같은 정책이 적용돼요
- 무거운 작업은 모두 Web Worker에서 스트리밍 처리, 진행률과 취소

---

## 🌐 바로 사용하기

**[hanataba227.github.io/line-boil-studio](https://hanataba227.github.io/line-boil-studio/)** | [English](https://hanataba227.github.io/line-boil-studio/en/) | [日本語](https://hanataba227.github.io/line-boil-studio/jp/)

---

## 🎛️ 설정 설명

| 설정                  | 범위        | 설명                                      | 낮을 때                   | 높을 때                       |
| --------------------- | ----------- | ----------------------------------------- | ------------------------- | ----------------------------- |
| **그림 장수** (프레임 수) | 2 – 12      | 돌아가며 보여 주는 그림 수 | 파일이 가볍고 단순함 | 움직임이 다양하고 파일이 커짐 |
| **속도** (FPS)        | 1 – 24      | 1초에 보여 주는 그림 수 | 느리고 툭툭 끊김 | 빠르고 바쁘게 떨림 |
| **움직이는 거리** (변형 강도) | 0.1 – 5.0   | 선이 움직이는 거리 (1.0 = 짧은 변 1080px 그림에서 평균 1px) | 원래 그림과 비슷한 잔떨림 | 크게 흔들림 |
| **물결 크기** (변형 규모, Scale) | 4 – 64      | 물결 하나의 크기 (그림 크기에 맞춰 함께 커짐) | 자글자글하고 촘촘함 | 넓고 큰 덩어리로 움직임 |
| **부드러움** (블러 강도) | 0.01 – 0.20 | 옆에 있는 선이 얼마나 비슷하게 움직이는지 | 거칠고 날카로움 | 매끈하게 이어짐 |

### 떨림 7종의 값

| 떨림 | 어울리는 그림 | 그림 장수 | 속도 | 움직이는 거리 | 물결 크기 | 부드러움 | 움직이는 방식 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 섬세하게 | 선화, 스케치 | 3 | 8 | 1.0 | 32 | 0.02 | 끊어지게 |
| 부드럽게 | 채색 일러스트 | 3 | 8 | 1.0 | 32 | 0.10 | 끊어지게 |
| 강하게 | 강조 효과 | 3 | 8 | 5.0 | 16 | 0.10 | 끊어지게 |
| 선만 떨기 | 채색은 두고 선만 움직이기 | 3 | 8 | 1.2 | 24 | 0.04 | 끊어지게, 선만 (연한 선까지 60%) |
| 흐르듯이 | 몽환적인 분위기, 긴 루프 | 8 | 12 | 3.4 | 32 | 0.08 | 이어지게 |
| 글자와 로고 | 타이틀, 로고, 말풍선 | 3 | 6 | 0.6 | 12 | 0.05 | 끊어지게, 선만 (연한 선까지 50%) |
| 거친 손맛 | 낙서, 크레용 느낌 | 4 | 10 | 3.0 | 8 | 0.02 | 끊어지게 |

떨림마다 세기를 약, 중, 강으로 바꿀 수 있어요. 위 표는 처음 적용되는 추천 단계(강하게, 흐르듯이는 강, 나머지는 중)의 값이에요.

> 떨림을 골라도 형식, 크기, 배경, 여백은 그대로예요.

> 움직이는 거리와 물결 크기는 **그림 크기에 비례**해요. 원본이 800px이든 5000px이든 같은 설정이면 화면에서 같은 세기로 보이고, 출력 크기를 줄여도 모양이 유지돼요. (예전에 만든 설정 링크와 내 프리셋은 예전 계산 그대로 재현돼요.)

> **선만 떨기**는 주변과 밝기나 색이 다른 가느다란 곳을 선으로 봐요. 그래서 어두운 배경 위의 밝은 선도 움직이고, 넓게 칠한 어두운 면은 움직이지 않아요. 연필이나 분필처럼 결이 많은 그림은 예전 방식이 나을 수 있어요. 세부 설정에서 예전 방식으로 바꿀 수 있어요.

---

## 🗂️ 프로젝트 구조

```
line-boil-studio/
├── index.html, en/, jp/           # 한국어 / 영어 / 일본어 엔트리 (Vite 멀티 페이지)
├── privacy/, licenses/, sitemap/  # 안내 페이지 (영어와 일본어는 en/, jp/ 아래), 404.html은 없는 주소
├── vite.config.ts                 # 빌드 + 서비스 워커, 보안 정책, 라이선스 확인 플러그인
├── scripts/                       # 서비스 워커 틀, 화면 글꼴 추리기, 공유 이미지, 아이콘, 라이선스 모으기
├── public/                        # 아이콘, 매니페스트, 공유 이미지, 라이선스, robots.txt, sitemap.xml
└── src/
    ├── App.tsx                    # 상태를 묶고 화면을 배치
    ├── samples.ts, assets/        # 샘플 그림, 화면 글꼴, 라이선스 목록
    ├── main.tsx                   # 엔트리 (언어 결정, 분석, 서비스 워커 등록)
    ├── page.tsx, pages/           # 안내 페이지의 엔트리와 화면
    ├── langs.ts, links.ts         # 언어 목록, 사이트 안팎의 주소
    ├── csp.ts                     # 콘텐츠 보안 정책
    ├── constants/                 # 떨림 7종, 용도
    ├── i18n/                      # 한국어, 영어, 일본어 사전, 사용법과 안내 페이지 문구
    ├── state/                     # reducer, 설정 저장/공유 링크, 프리셋 검증, 비교 화면 상태, 칠한 곳
    ├── hooks/                     # 실시간 미리보기 (GPU / CPU), 받기, 그림 넣기, 단축키, 받은 설정 링크, 내 프리셋, 비교 칸
    ├── components/                # 그림 영역, 떨림 목록, 받기 버튼, 세부 설정, 칠하는 창, 비교, 일괄 처리, 사용법
    ├── engine/
    │   ├── rng.ts                 # 시드 난수 (mulberry32)
    │   ├── displacement.ts        # 저해상도 노이즈 필드 (원본 좌표 기준)
    │   ├── canvas.ts              # 캔버스 비율, 여백, 배경 배치 (미리보기, 출력 공용)
    │   ├── gaussian-blur.ts
    │   ├── render.ts              # 프레임 렌더 (bilinear, premultiplied, 선만 떨기, 순환)
    │   ├── linemap.ts, lines.ts   # 그림에서 선 찾기, 찾은 결과 나눠 쓰기
    │   ├── hold.ts                # 떨지 않을 곳 (칠한 곳) 처리
    │   ├── color-map.ts           # GIF 색 고르기 (멈춘 곳의 색을 모든 장에서 같게)
    │   ├── webgl.ts               # 같은 규칙의 WebGL2 셰이더 렌더러
    │   ├── spec.ts                # 파라미터 → 렌더 스펙
    │   ├── job.ts, frames.worker.ts, frame-client.ts # Worker 작업 (미리보기, 노이즈, 인코딩)
    │   ├── apng.ts                # 스트리밍 APNG 인코더, PNG 한 장 인코더
    │   ├── sprite.ts              # 스프라이트 시트 배치 계산
    │   ├── mp4.ts                 # MP4 (WebCodecs + mediabunny, 필요할 때만 로드)
    │   ├── batch.ts               # 파일 하나씩 생성, 결과 ZIP 묶기
    │   ├── image.ts, encoder.ts   # 래스터화, 최종 출력
    └── utils/                     # 출력 크기, 파일 변환, 다운로드
```

---

## 🛠️ 기술 스택

| 라이브러리 | 용도 |
| --- | --- |
| [React 18](https://react.dev), [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org) | UI, 빌드 |
| [Tailwind CSS](https://tailwindcss.com) | 스타일 |
| [gifenc](https://github.com/mattdesl/gifenc) | GIF 인코딩 |
| [pako](https://github.com/nodeca/pako) | APNG 압축 (인코더는 자체 구현) |
| [mediabunny](https://mediabunny.dev) | MP4 (WebCodecs) |
| [fflate](https://github.com/101arrowz/fflate) | ZIP |
| [Vitest](https://vitest.dev), Testing Library | 테스트 |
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
npm run licenses   # 의존성을 바꾼 뒤 public/licenses.txt와 라이선스 페이지의 목록 다시 만들기
```

`main`에 push하면 GitHub Actions가 검증 후 GitHub Pages에 배포합니다. PR에서는 검증만 수행합니다.

방문 통계(선택): [GoatCounter](https://www.goatcounter.com) 코드를 저장소 변수 `VITE_GOATCOUNTER_CODE`에 넣으면 쿠키 없는 통계가 켜집니다. 비어 있으면 아무것도 불러오지 않습니다.

---

## 📄 라이선스

[MIT](LICENSE). 함께 배포하는 라이브러리와 글꼴의 라이선스는 [public/licenses.txt](public/licenses.txt)에 모았고, 사이트의 [라이선스 페이지](https://hanataba227.github.io/line-boil-studio/licenses/)에서도 볼 수 있습니다.

화면 글꼴 `Line Boil Sans`와 `Line Boil Sans JP`는 [IBM Plex](https://github.com/IBM/plex) Sans KR과 Sans JP에서 쓰는 글자만 추린 것으로, [SIL Open Font License 1.1](public/fonts/OFL.txt)을 따릅니다.
