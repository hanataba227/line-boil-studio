import type { Lang } from '../langs'
import { guideJa } from './guide-ja'

/** 자세한 사용법과 자주 묻는 질문의 문구 (분량이 많아 메인 사전과 분리) */
export interface GuideContent {
  /** 자세한 사용법 */
  title: string
  /** 한 번에 하나씩 보여 주는 묶음 */
  tabs: { tips: string; settings: string; keys: string }
  /** [제목, 설명] */
  tips: [string, string][]
  paramsTitle: string
  paramsHead: [string, string, string, string, string]
  /** [이름, 범위, 설명, 낮을 때, 높을 때] */
  paramsRows: [string, string, string, string, string][]
  presetsTitle: string
  /** [떨림, 어울리는 그림, 거리, 물결, 부드러움, 속도, 장수, 방식] */
  presetsHead: [string, string, string, string, string, string, string, string]
  presetTip: string
  /** [쓰는 곳, [키, 하는 일][]] */
  keyGroups: [string, [string, string][]][]
  /** 자주 묻는 질문 */
  faqTitle: string
  faq: [string, string][]
  /** 첫 질문의 답에 붙는 문장: 인터넷이 끊겨도 되는 때에만 / 통계를 켠 빌드에서만 */
  offline: string
  stats: string
}

export const guideKo: GuideContent = {
  title: '자세한 사용법과 단축키',
  tabs: { tips: '기능별 사용법', settings: '떨림 설정', keys: '단축키' },
  tips: [
    ['다시 제작하기', '설정은 그대로 두고 떨림 무늬만 새로 만들어요. 마음에 드는 무늬가 나올 때까지 눌러 보세요.'],
    ['여러 떨림 비교하기', '세부 설정의 "도구"에서 열어요. 떨림 무늬는 같은 설정에 무늬만 다른 4, 6, 9칸을, 떨림 종류는 같은 무늬에 떨림만 다른 칸을 함께 보여 줘요. 칸을 누르면 그 떨림으로 바뀌어요. 내 그림을 넣었으면 여러 칸을 체크해 한꺼번에 받을 수도 있어요.'],
    ['떨지 않을 곳 칠하기', '세부 설정의 "떨림"에서 "떨지 않을 곳"의 "칠하기"를 누르고, 글자나 배경같이 가만히 둘 곳을 칠하세요. 크게 보면서 칠할 수도 있어요. 칠한 곳은 받는 파일에서도 그대로 멈춰 있어요. 새 그림을 넣으면 지워져요.'],
    ['용도 고르기', '세부 설정의 "파일"에서 용도를 고르면 형식, 비율, 크기가 한 번에 맞춰져요. 고른 뒤에 하나씩 바꿔도 돼요. LINE 스티커와 Discord 스티커는 규격이 정해져 있어 투명한 배경과 장수까지 맞춰서 만들어요. 배경을 지운 PNG를 넣으세요. 카카오 이모티콘은 카카오 WebP Animator로 만든 파일만 올릴 수 있어서, 거기에 넣을 PNG를 받아요.'],
    ['형식 고르기', '메신저와 대부분의 사이트에는 GIF, 색이 많거나 투명한 그림에는 APNG, 인스타그램이나 유튜브 쇼츠에는 MP4가 좋아요. MP4는 짧은 반복을 3초 이상 이어 붙여 만들어요.'],
    ['편집 프로그램이나 게임에 쓰기', 'CapCut, Premiere, Clip Studio에서 다른 작업과 합치려면 PNG 프레임을, 게임이나 Aseprite에서 쓰려면 스프라이트 시트를 고르세요. 둘 다 색이 그대로예요. 투명하게 받으려면 배경을 "투명"으로 고르세요. PNG 프레임은 1초에 보여 줄 장수를 떨림의 속도와 똑같이 맞추고 반복해야 해요. 파일이나 폴더 이름에 있는 8fps 같은 숫자가 그 속도예요. CapCut에서는 MP4가 더 편할 수 있어요.'],
    ['비율', '피드에는 1:1, 4:5, 3:4를, 스토리와 쇼츠에는 9:16을, 가로 영상에는 16:9를 고르세요. 작은 그림이 흐려 보이면 크기를 "그림 해상도"로 바꾸세요.'],
    ['배경', '투명을 고르면 PNG의 투명한 곳을 그대로 둬요. "직접 고르기"로 종이색 같은 색을 깔 수도 있어요.'],
    ['여러 장 한꺼번에', '세부 설정의 "도구"에서 열어요. 그림을 넣고 첫 그림으로 설정을 확인한 뒤 시작하세요. 하나씩 받거나 전체를 ZIP으로 받을 수 있고, 실패한 그림만 다시 만들 수 있어요.'],
  ],
  paramsTitle: '설정 항목',
  paramsHead: ['설정', '범위', '설명', '낮을 때', '높을 때'],
  paramsRows: [
    ['움직이는 거리 (변형 강도)', '0.1–5.0', '선이 움직이는 거리. 1.0이면 짧은 변이 1080px인 그림에서 평균 1px', '원래 그림과 비슷한 잔떨림', '크게 흔들림'],
    ['물결 크기 (변형 규모, Scale)', '4–64', '물결 하나의 크기. 그림 크기에 맞춰 함께 커져요', '자글자글하고 촘촘함', '넓고 큰 덩어리로 움직임'],
    ['부드러움 (블러 강도)', '0.01–0.20', '옆에 있는 선이 얼마나 비슷하게 움직이는지', '거칠고 날카로움', '매끈하게 이어짐'],
    ['속도 (FPS)', '1–24', '1초에 보여 주는 그림 수', '느리고 툭툭 끊김', '빠르고 바쁘게 떨림'],
    ['그림 장수 (프레임 수)', '2–12', '돌아가며 보여 주는 그림 수', '파일이 가볍고 단순함', '움직임이 다양하고 파일이 커짐'],
    ['움직이는 방식 (떨림 방식)', '두 가지', '그림이 다음 장으로 넘어가는 모양', '끊어지게: 툭툭 바뀜', '이어지게: 끊김 없이 일렁임'],
  ],
  presetsTitle: '떨림 7종 설정값',
  presetsHead: ['떨림', '어울리는 그림', '거리', '물결', '부드러움', '속도', '장수', '방식'],
  presetTip: '표에는 추천 세기의 값이 나와 있어요. 세기를 올리면 거리가 커져요. 약에서는 물결도 더 작아요.',
  keyGroups: [
    [
      '기본 화면',
      [
        ['Space', '일시정지, 재생'],
        ['R', '다시 제작하기'],
        ['V', '여러 떨림 비교하기 열고 닫기'],
        ['O', '누르고 있으면 원본 보기'],
        ['1–9', '비교하는 중에 칸 고르기'],
        ['Ctrl + V', '그림 붙여넣기'],
        ['Ctrl + Enter', '받기'],
        ['Esc', '만드는 중에 취소, 창 닫기'],
      ],
    ],
    [
      '칠하는 창',
      [
        ['화살표, Enter', '자리 옮기기, 칠하기'],
        ['Shift + 화살표', '이어서 칠하기'],
        ['X', '칠하기와 지우기 바꾸기'],
        ['[ ]', '칠하는 크기 바꾸기'],
        ['Ctrl + Z', '되돌리기'],
      ],
    ],
  ],
  faqTitle: '자주 묻는 질문',
  faq: [
    [
      '그림이 서버에 올라가나요?',
      '아니요. 그림은 지금 보고 있는 브라우저 안에서만 처리하고 어디에도 올리지 않아요. 로그인도 필요 없어요.',
    ],
    [
      'AI로 다시 그리나요?',
      '아니요. 그림 처리에 생성형 AI를 쓰지 않아요. 원래 그림의 선을 조금씩 옮긴 그림을 여러 장 만들어 차례로 보여 줘요.',
    ],
    [
      '어떤 그림이 잘 어울리나요?',
      '선이 또렷한 그림이 좋아요. PNG, JPG, WebP를 20MB까지 넣을 수 있고, 화면에 끌어다 놓거나 붙여넣어도 돼요.',
    ],
    [
      '라인 보일(line boil)이 뭔가요?',
      '손으로 그린 애니메이션에서 같은 그림을 여러 번 다시 그려 선이 일렁이는 효과예요. 이 도구는 그림 한 장을 조금씩 다르게 움직여 그 느낌을 만들어요.',
    ],
    [
      '배경까지 일렁여서 지저분해요.',
      '떨림 목록에서 "선만 떨기"를 고르거나, 세부 설정의 "떨림"에서 "선만 떨기"를 켜세요. 어두운 배경은 멈춰 있고 그 위의 연한 색 선은 움직여요. 어디까지 선으로 볼지는 "연한 선까지"로 조절해요. 그래도 움직이는 곳은 "떨지 않을 곳"에서 칠해 멈추세요.',
    ],
    [
      '파일 용량을 줄이고 싶어요.',
      '크기를 50% 이하로 줄이거나 그림 장수를 줄여 보세요. APNG는 "용량 줄이기 (256색)"를 켜면 보통 몇 배 작아져요.',
    ],
    [
      '이 떨림을 다른 사람과 공유할 수 있나요?',
      '세부 설정의 "도구"에서 "설정 링크 복사"를 누르세요. 그 주소로 열면 설정과 떨림 무늬가 똑같이 적용돼요. 그림과 칠한 곳은 링크에 들어가지 않아요.',
    ],
  ],
  offline: '직접 확인하려면 지금 인터넷을 끊어 보세요. 그래도 그대로 만들고 받을 수 있어요.',
  stats: '방문 수, 들어온 경로, 화면 크기, 어떤 기능을 썼는지를 쿠키 없이 세요. 그림이나 파일 이름은 보내지 않아요.',
}

export const guideEn: GuideContent = {
  title: 'Guide and shortcuts',
  tabs: { tips: 'How-tos', settings: 'Wobble settings', keys: 'Shortcuts' },
  tips: [
    ['Remake', 'Keeps your settings and makes a new wobble pattern. Press it until you like what you see.'],
    ['Compare wobbles', 'Open it from "Tools" under "More settings". Patterns shows 4, 6 or 9 cells with the same settings; Wobbles shows each wobble with the same pattern. Click a cell to switch to it. With your own image added, you can also tick several and get them together.'],
    ['Keep parts still', 'In "Wobble" under "More settings", press "Paint" next to "Keep still" and paint what should not move, such as text or the background. You can zoom in while you paint. Painted areas stay still in the file you get, too. Adding a new image clears the paint.'],
    ['Choosing a purpose', 'Pick a purpose in "File" under "More settings" and the format, ratio and size are set together. You can still change each one afterwards. LINE and Discord stickers follow fixed rules, so the transparent background and number of drawings are set for you too. Add a PNG with the background removed. Kakao only accepts files made with its own WebP Animator, so for Kakao you get the PNGs to put into it.'],
    ['Choosing a format', 'GIF for messengers and most sites, APNG for colorful or transparent art, MP4 for Instagram or YouTube Shorts. MP4 repeats the short loop for at least 3 seconds.'],
    ['Editors and games', 'Choose PNG frames to combine the result with other work in CapCut, Premiere or Clip Studio, and a sprite sheet for games or Aseprite. Both keep full color. For transparency, set the background to "Transparent". Play PNG frames at the same speed as the wobble and loop them; the number in the file or folder name, such as 8fps, is that speed. In CapCut, MP4 may be easier.'],
    ['Ratio', 'Use 1:1, 4:5 or 3:4 for feeds, 9:16 for stories and shorts, and 16:9 for landscape video. If a small drawing looks soft, set the size to "Image resolution".'],
    ['Background', 'Transparent keeps the transparent areas of a PNG. Pick "Custom" to use any color, such as a paper tone.'],
    ['Many images at once', 'Open it from "Tools" under "More settings". Add images, check the settings on the first one, then start. Get them one by one or all as a ZIP, and retry only the failed ones.'],
  ],
  paramsTitle: 'Settings',
  paramsHead: ['Setting', 'Range', 'What it does', 'Low', 'High'],
  paramsRows: [
    ['Distance (Strength)', '0.1–5.0', 'How far lines move. 1.0 is 1px on average in an image 1080px on its short side', 'A light shimmer, close to the original', 'Big swings'],
    ['Wave size (Scale)', '4–64', 'Size of each ripple, scaled with the image', 'Fine and crinkly', 'Broad, blobby movement'],
    ['Softness (Blur)', '0.01–0.20', 'How alike neighboring lines move', 'Rough and sharp', 'Smoothly connected'],
    ['Speed (FPS)', '1–24', 'Drawings shown per second', 'Slow and choppy', 'Fast and busy'],
    ['Drawings (Frames)', '2–12', 'How many drawings take turns', 'Light, simple files', 'Richer motion, larger files'],
    ['Motion (Boil style)', '2 options', 'How one drawing changes into the next', 'Jittery: snaps between drawings', 'Smooth: flows without a break'],
  ],
  presetsTitle: 'Values of the 7 wobbles',
  presetsHead: ['Wobble', 'Best for', 'Distance', 'Wave', 'Softness', 'Speed', 'Drawings', 'Motion'],
  presetTip: 'The table shows the suggested strength. Higher strength moves lines farther. Low also uses smaller waves.',
  keyGroups: [
    [
      'Main screen',
      [
        ['Space', 'Pause or play'],
        ['R', 'Remake'],
        ['V', 'Open or close Compare wobbles'],
        ['O', 'Hold to see the original'],
        ['1–9', 'Choose a cell while comparing'],
        ['Ctrl + V', 'Paste an image'],
        ['Ctrl + Enter', 'Get your file'],
        ['Esc', 'Cancel while making, close a window'],
      ],
    ],
    [
      'Painting window',
      [
        ['Arrow keys, Enter', 'Move the brush and paint'],
        ['Shift + arrow keys', 'Paint a line'],
        ['X', 'Switch between Paint and Erase'],
        ['[ ]', 'Change the brush size'],
        ['Ctrl + Z', 'Undo'],
      ],
    ],
  ],
  faqTitle: 'FAQ',
  faq: [
    [
      'Is my image uploaded to a server?',
      'No. Your image is processed inside this browser and never uploaded anywhere. No sign-in required.',
    ],
    [
      'Does AI redraw my image?',
      'No. Generative AI is not used on your image. The tool shifts the lines of your drawing a little on each copy and plays the copies in turn.',
    ],
    [
      'Which images work best?',
      'Drawings with clear lines. PNG, JPG and WebP up to 20MB work, and you can also drop an image anywhere or paste it.',
    ],
    [
      'What is line boil?',
      'In hand-drawn animation, the same drawing is traced several times so its lines shimmer. This tool moves one image a little differently each time to recreate that look.',
    ],
    [
      'The background wobbles too and looks messy.',
      'Choose "Lines only" from the wobble list, or turn on "Lines only" under "More settings" > "Wobble". Light lines on a dark background count as lines too. "Include fainter lines" controls what counts as a line. If something still moves, paint over it with "Keep still".',
    ],
    [
      'How can I make the file smaller?',
      'Reduce the size to 50% or less, or use fewer drawings. For APNG, "Smaller file (256 colors)" usually shrinks it several times.',
    ],
    [
      'Can I share this wobble with someone?',
      'Press "Copy settings link" under "More settings" > "Tools". The link opens with the same settings and wobble pattern. Your image and painted areas are not in the link.',
    ],
  ],
  offline: 'To check for yourself, turn off your internet now. You can still make and save files.',
  stats: 'We count visits, where they came from, screen size and which features are used, without cookies. Your images and file names are never sent.',
}

export const guides: Record<Lang, GuideContent> = { ko: guideKo, en: guideEn, ja: guideJa }
