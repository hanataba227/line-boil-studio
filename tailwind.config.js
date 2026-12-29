/** 색 토큰 값은 src/index.css의 CSS 변수에만 있다. 여기서는 역할 이름만 연결한다. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './en/index.html', './jp/index.html', './404.html', './src/**/*.{ts,tsx}'],
  theme: {
    // 기본 팔레트를 쓰지 않도록 통째로 바꾼다
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      bg: token('bg'),
      glow: token('glow'),
      surface: token('surface'),
      deep: token('deep'),
      line: { DEFAULT: token('line'), strong: token('line-strong') },
      ink: { DEFAULT: token('ink'), body: token('ink-body') },
      primary: { DEFAULT: token('primary'), hover: token('primary-hover') },
      focus: token('focus'),
      danger: token('danger'),
    },
    // 14px보다 작은 글자는 쓰지 않는다. 글자 크기 설정을 따르도록 rem으로 둔다
    fontSize: {
      sm: '0.875rem',
      ui: '0.9375rem',
      base: '1rem',
      list: '1.0625rem',
      cta: '1.125rem',
      title: '1.5rem',
      /** 첫 화면의 이름 */
      hero: ['2.5rem', { lineHeight: '1.15' }],
    },
    // 뒤에 있는 조건이 앞의 조건을 이긴다.
    // 브라우저의 글자 크기를 키우면 좁은 화면 배치로 넘어가게 em으로 둔다 (1em = 16px)
    screens: {
      wide: { raw: '(min-width: 58.8125em)' },
      /** 흔한 노트북 창: 떨림 이름만 두 열 */
      short: { raw: '(min-width: 58.8125em) and (max-height: 48.75em)' },
      /** 세부 설정을 오른쪽에 펼쳐도 세로 그림이 작아지지 않는 화면 */
      roomy: { raw: '(min-width: 80em)' },
      // wide가 아닌 모든 화면. max-width로 적으면 경계의 1px에서 둘 다 맞거나 둘 다 맞지 않을 수 있다
      narrow: { raw: 'not all and (min-width: 58.8125em)' },
      /** 세부 설정이 아래로 펼쳐지는 화면 (roomy의 반대). 작은 미리보기를 위에 붙인다 */
      mini: { raw: '(max-width: 79.99em) and (min-height: 37.5em)' },
      phone: { raw: '(max-width: 30em)' },
      tiny: { raw: '(max-width: 23.75em)' },
      /** 화면을 크게 확대했거나 휴대폰을 가로로 들었을 때 */
      low: { raw: '(max-height: 31.25em)' },
      /** 가로로 든 휴대폰: 칠하는 창의 도구를 오른쪽에 둔다 */
      side: { raw: '(max-height: 31.25em) and (min-width: 37.5em)' },
    },
    extend: {
      borderRadius: { DEFAULT: '10px', art: '4px' },
    },
  },
  plugins: [],
}
