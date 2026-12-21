/** 색 토큰 값은 src/index.css의 CSS 변수에만 있다. 여기서는 역할 이름만 연결한다. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './en/index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: token('brand'),
          hover: token('brand-hover'),
          active: token('brand-active'),
          subtle: token('brand-subtle'),
          muted: token('brand-muted'),
        },
        surface: {
          DEFAULT: token('surface'),
          muted: token('surface-muted'),
          sunken: token('surface-sunken'),
          hover: token('surface-hover'),
          strong: token('surface-strong'),
          stronger: token('surface-stronger'),
          inverse: token('surface-inverse'),
        },
        line: {
          DEFAULT: token('line'),
          strong: token('line-strong'),
          subtle: token('line-subtle'),
        },
        ink: {
          DEFAULT: token('ink'),
          strong: token('ink-strong'),
          secondary: token('ink-secondary'),
          muted: token('ink-muted'),
          subtle: token('ink-subtle'),
          faint: token('ink-faint'),
        },
        warning: token('warning'),
        danger: {
          DEFAULT: token('danger'),
          strong: token('danger-strong'),
          subtle: token('danger-subtle'),
          line: token('danger-line'),
        },
      },
      // 줄 높이는 지정하지 않는다 (부모에서 상속 — 예전 text-[11px]·text-[10px]와 같은 동작)
      fontSize: {
        caption: '11px',
        micro: '10px',
      },
    },
  },
  plugins: [],
}
