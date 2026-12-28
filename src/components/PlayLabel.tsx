import { useT } from '../i18n'

/**
 * "멈추기"와 "움직이기". 두 글자를 겹쳐 두어 바뀌어도 너비가 같다.
 * 너비가 달라지면 휴대폰에서 버튼 줄이 바뀌어 아래 내용이 밀린다.
 */
export function PlayLabel({ playing }: { playing: boolean }) {
  const { pause, play } = useT().stage
  return (
    <span className="grid *:[grid-area:1/1]">
      <span>{playing ? pause : play}</span>
      <span aria-hidden="true" className="invisible">
        {playing ? play : pause}
      </span>
    </span>
  )
}
