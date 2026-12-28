const PATHS = {
  close: 'M5 5l10 10M15 5L5 15',
  download: 'M10 3v10M5.5 9L10 13.5 14.5 9M4 17h12',
  retry: 'M15.5 8A6 6 0 1 0 16 11.5M16 4v4h-4',
  edit: 'M4 16l.8-3.6L13 4.2l2.8 2.8-8.2 8.2L4 16z',
} as const

/** 버튼 안의 작은 그림. 버튼에 aria-label을 따로 단다 */
export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="mx-auto h-5 w-5 fill-none stroke-current stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
