/** 하단 사용법·FAQ 섹션 문구 (분량이 많아 메인 사전과 분리) */
export interface GuideContent {
  region: string
  intro: string
  introText: string
  inputLabel: string
  inputAlt: string
  outputLabel: string
  outputAlt: string
  paramsTitle: string
  paramsHead: [string, string, string, string, string]
  /** [이름, 범위, 설명, 낮을 때, 높을 때] */
  paramsRows: [string, string, string, string, string][]
  presetsTitle: string
  /** [프리셋, 어울리는 그림, 프레임, FPS, 강도, 규모, 블러, 떨림 방식] */
  presetsHead: [string, string, string, string, string, string, string, string]
  presetTip: string
  tipsTitle: string
  /** [굵은 제목, 설명] */
  tips: [string, string][]
  faqTitle: string
  faq: [string, string][]
  githubDesc: string
  feedback: string
  feedbackDesc: string
}

export const guideKo: GuideContent = {
  region: '사용법',
  intro: '소개',
  introText:
    '이미지 한 장을 업로드하면 Line Boil(선 떨림) 효과를 적용한 GIF를 자동으로 생성해 주는 웹 도구입니다.',
  inputLabel: '입력 이미지',
  inputAlt: 'Line Boil 효과 적용 전 원본 이미지',
  outputLabel: '출력 GIF',
  outputAlt: 'Line Boil 효과가 적용된 출력 GIF',
  paramsTitle: '파라미터 설명',
  paramsHead: ['파라미터', '범위', '설명', '낮을 때', '높을 때'],
  paramsRows: [
    ['프레임 수', '2–12', 'GIF를 구성하는 정지 프레임의 수', '변화가 적고 파일이 가벼움', '움직임이 풍부하고 파일이 커짐'],
    ['FPS', '1–24', '초당 표시되는 프레임 수 (재생 속도)', '느리고 끊기는 느낌', '빠르고 부드러운 떨림'],
    ['변형 강도', '0.1–5.0', '선이 움직이는 거리. 1.0이면 짧은 변 1080px 그림에서 평균 1px', '미세한 떨림, 원본과 유사', '크게 흔들리는 왜곡 효과'],
    ['변형 규모 (Scale)', '4–64', '물결 하나의 크기. 그림 크기에 맞춰 함께 커짐', '자글자글한 세밀한 노이즈', '넓고 부드러운 덩어리 변형'],
    ['블러 강도 (Blur)', '0.01–0.20', '변위 노이즈에 적용하는 가우시안 블러 비율', '경계가 날카롭고 거친 변형', '변형 경계가 매끄럽게 이어짐'],
  ],
  presetsTitle: '프리셋 기본값',
  presetsHead: ['프리셋', '어울리는 그림', '프레임 수', 'FPS', '변형 강도', '변형 규모', '블러 강도', '떨림 방식'],
  presetTip: '그림 종류에 맞는 프리셋을 고르고 세기를 약·중·강 중에서 골라 보세요. 표에는 추천 단계의 값이 나와 있어요. 프리셋 썸네일에 마우스를 올리면(모바일은 길게 누르면) 움직임을 미리 볼 수 있어요.',
  tipsTitle: '출력 설정 & 팁',
  tips: [
    ['실시간 미리보기', '이미지를 올리거나 값을 바꾸면 축소 해상도로 바로 재생돼요. 최종 결과와 같은 모양이에요.'],
    ['🎲 다시 섞기', '설정은 그대로 두고 떨림 패턴만 새로 뽑아요. 마음에 드는 패턴이 나올 때까지 눌러보세요.'],
    ['변형 보기', '미리보기 오른쪽 위 "변형"을 누르면 여러 결과가 한 화면에서 함께 움직여요. 패턴 비교는 같은 설정에 패턴만 4·6·9개, 프리셋 비교는 같은 패턴에 프리셋별로 보여 줘요. 칸을 누르면 그 결과가 적용되고, 체크한 칸은 한꺼번에 받을 수 있어요.'],
    ['GIF / APNG', 'GIF는 어디서나 재생되지만 256색이에요. APNG는 풀컬러에 부드러운 투명을 지원하지만 용량이 커요.'],
    ['MP4', '인스타그램·유튜브 쇼츠처럼 GIF를 못 올리는 곳에 쓰세요. 짧은 루프를 3초 이상 반복한 영상으로 만들어요. 투명은 지원하지 않아요(지원 브라우저에서만 보여요).'],
    ['PNG 프레임 / 스프라이트 시트', 'CapCut·Premiere·Clip Studio 같은 툴에서 다른 작업과 합치려면 PNG 프레임(ZIP)을, 게임 엔진이나 Aseprite에서 쓰려면 모든 프레임을 한 장에 담은 스프라이트 시트를 고르세요. 둘 다 풀컬러에 투명을 그대로 지켜요.'],
    ['여러 장 한꺼번에', '출력 설정 아래 "여러 장 한꺼번에"를 누르면 대기열이 열려요. 파일을 고르거나 끌어다 놓거나 붙여넣은 뒤, 첫 파일 미리보기로 설정을 확인하고 시작하세요. 모든 파일이 같은 설정·같은 패턴으로 만들어지고, 파일별로 받거나 전체 ZIP으로 받을 수 있어요. 실패한 파일은 이유를 보여 주고 그것만 다시 처리할 수 있어요.'],
    ['캔버스 비율', '피드에는 1:1·4:5·3:4, 스토리·릴스·쇼츠에는 9:16, 가로 영상에는 16:9를 고르세요. 그림 전체를 보여 주려면 여백 채우기, 화면을 꽉 채우려면 자르기를 쓰세요. SNS 권장 크기는 바로 올리기 좋고, 작은 그림이 흐려 보이면 그림 해상도 유지로 바꾸세요.'],
    ['배경', '투명을 고르면 PNG의 투명 영역을 유지해요. 깔끔한 투명 가장자리가 필요하면 APNG를 쓰세요. 직접 고르기로 종이색처럼 원하는 색을 깔 수도 있어요.'],
    ['출력 크기', '원본·75%·50%·25% 중 고를 수 있어요. 크기를 줄이면 생성이 빨라지고 파일이 가벼워져요. EXIF DPI 정보가 있는 사진은 300 DPI 환산도 가능해요.'],
    ['단축키', 'Space 재생/정지 · R 다시 섞기 · V 변형 보기 · 1~9 변형 칸 적용 · Ctrl(⌘)+Enter 생성 · Esc 생성 취소. 미리보기를 누르고 있으면 원본과 비교돼요.'],
    ['붙여넣기', '캡처한 이미지를 Ctrl+V(⌘+V)로 바로 붙여넣을 수 있어요.'],
  ],
  faqTitle: '자주 묻는 질문',
  faq: [
    [
      'Line Boil(라인 보일)이 뭔가요?',
      '손그림 애니메이션에서 같은 그림을 여러 번 다시 그려 선이 미세하게 일렁이는 효과예요. 이 도구는 이미지 한 장을 살짝씩 다르게 비틀어 그 느낌을 만들어요.',
    ],
    [
      '이미지가 서버로 전송되나요?',
      '아니요. 모든 처리는 브라우저 안에서 이루어지고, 이미지는 어디에도 업로드되지 않아요. 로그인도 필요 없어요.',
    ],
    [
      'GIF와 APNG 중 무엇을 골라야 하나요?',
      '카카오톡·메신저·대부분의 사이트에 올릴 거라면 GIF가 무난해요. 색이 많은 그림이나 깔끔한 투명 배경이 필요하면 APNG가 더 예뻐요(용량은 더 커요).',
    ],
    [
      '배경까지 같이 일렁여서 지저분해요.',
      '"선만 떨기"를 켜면 어두운 선 주변만 움직이고 배경과 채색 면은 그대로 둬요. 민감도로 선으로 볼 범위를 조절하세요.',
    ],
    [
      '파일 용량을 줄이고 싶어요.',
      '출력 크기를 50% 이하로 줄이거나 프레임 수를 줄여보세요. APNG는 "용량 줄이기(256색)"를 켜면 보통 몇 배 작아져요.',
    ],
    [
      '마음에 드는 설정을 다른 사람과 공유할 수 있나요?',
      '"설정 링크 복사"를 누르면 현재 설정과 떨림 패턴이 담긴 주소가 복사돼요. 그 주소로 열면 같은 설정이 그대로 적용돼요.',
    ],
  ],
  githubDesc: '소스 코드 및 프로젝트',
  feedback: '건의함',
  feedbackDesc: '건의사항 및 오류 제보',
}

export const guideEn: GuideContent = {
  region: 'How to use',
  intro: 'About',
  introText:
    'Upload a single image and this web tool turns it into an animated GIF with a hand-drawn Line Boil (wiggly line) effect.',
  inputLabel: 'Input image',
  inputAlt: 'Original image before the Line Boil effect',
  outputLabel: 'Output GIF',
  outputAlt: 'Output GIF with the Line Boil effect applied',
  paramsTitle: 'Parameters',
  paramsHead: ['Parameter', 'Range', 'What it does', 'Low', 'High'],
  paramsRows: [
    ['Frames', '2–12', 'Number of still frames in the loop', 'Less variation, smaller file', 'Richer motion, larger file'],
    ['FPS', '1–24', 'Frames shown per second (playback speed)', 'Slow, choppy', 'Fast, fluid wobble'],
    ['Strength', '0.1–5.0', 'How far lines move. 1.0 is 1px on average in an image 1080px on its short side', 'Subtle, close to the original', 'Strong, distorted wobble'],
    ['Scale', '4–64', 'Size of each ripple, scaled with the image', 'Fine, crinkly noise', 'Broad, blobby distortion'],
    ['Blur', '0.01–0.20', 'Gaussian blur ratio applied to the noise', 'Sharp, rough distortion', 'Smoothly blended distortion'],
  ],
  presetsTitle: 'Preset values',
  presetsHead: ['Preset', 'Best for', 'Frames', 'FPS', 'Strength', 'Scale', 'Blur', 'Wobble'],
  presetTip: 'Pick the preset that fits your drawing, then choose a strength level: Low, Medium or High. The table shows the recommended level. Hover over a preset thumbnail (long-press on mobile) to preview its motion.',
  tipsTitle: 'Output & tips',
  tips: [
    ['Live preview', 'Upload an image or change a value and a downscaled preview plays instantly. It looks the same as the final result.'],
    ['🎲 Reroll', 'Keeps your settings and draws a new wobble pattern. Press it until you like what you see.'],
    ['Variations', 'Press "Variations" at the top right of the preview to see several results moving side by side. Compare patterns shows 4, 6 or 9 patterns with the same settings; compare presets shows each preset with the same pattern. Click a cell to apply it, and tick cells to download them together.'],
    ['GIF / APNG', 'GIF plays everywhere but is limited to 256 colors. APNG is full color with smooth transparency, but larger.'],
    ['MP4', 'For places that do not accept GIFs, like Instagram or YouTube Shorts. The short loop is repeated into a video of at least 3 seconds. No transparency (shown only in supported browsers).'],
    ['PNG frames / Sprite sheet', 'To combine the result with other work in tools like CapCut, Premiere or Clip Studio, choose PNG frames (ZIP). For game engines or Aseprite, choose a sprite sheet with every frame on one image. Both are full color and keep transparency.'],
    ['Batch', 'Press "Batch" under the output settings to open the queue. Choose, drop or paste files, check the settings on the preview of the first file, then start. Every file uses the same settings and pattern, and you can download files one by one or all as a ZIP. Failed files show why, and you can retry just those.'],
    ['Canvas ratio', 'Use 1:1, 4:5 or 3:4 for feeds, 9:16 for stories, reels and shorts, and 16:9 for landscape video. Add padding to show the whole drawing, or crop to fill the screen. Social media size is ready to post; if a small drawing looks soft, keep the image resolution instead.'],
    ['Background', 'Transparent keeps the transparent areas of a PNG. Use APNG for clean transparent edges. Pick Custom to use any color, such as a paper tone.'],
    ['Output size', 'Choose original, 75%, 50% or 25%. Smaller sizes render faster and produce lighter files. Photos with EXIF DPI can be sized for 300 DPI.'],
    ['Shortcuts', 'Space play/pause · R reroll · V variations · 1–9 apply a variation · Ctrl(⌘)+Enter generate · Esc cancel. Press and hold the preview to compare with the original.'],
    ['Paste', 'Paste a screenshot directly with Ctrl+V (⌘+V).'],
  ],
  faqTitle: 'FAQ',
  faq: [
    [
      'What is Line Boil?',
      'In hand-drawn animation, the same drawing is traced several times so the lines shimmer slightly. This tool recreates that look by warping one image a little differently on every frame.',
    ],
    [
      'Is my image uploaded to a server?',
      'No. Everything runs inside your browser and your image is never uploaded anywhere. No sign-in required.',
    ],
    [
      'Should I choose GIF or APNG?',
      'GIF is the safe choice for messengers and most websites. For colorful art or clean transparent backgrounds, APNG looks better (but is larger).',
    ],
    [
      'The background wobbles too and looks messy.',
      'Turn on "Lines only" to move only the areas around dark lines while backgrounds and filled areas stay still. Use the sensitivity slider to control what counts as a line.',
    ],
    [
      'How can I make the file smaller?',
      'Reduce the output size to 50% or less, or use fewer frames. For APNG, "Smaller file (256 colors)" usually shrinks it several times.',
    ],
    [
      'Can I share my settings with someone?',
      '"Copy settings link" copies a URL containing your current settings and wobble pattern. Opening it applies the exact same settings.',
    ],
  ],
  githubDesc: 'Source code and project',
  feedback: 'Feedback',
  feedbackDesc: 'Suggestions and bug reports',
}
