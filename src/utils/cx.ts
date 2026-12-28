/** 조건에 맞는 클래스만 이어 붙인다 */
export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')
