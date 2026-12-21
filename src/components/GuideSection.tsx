import { BookOpen, SlidersHorizontal, Palette, Code2, MessageSquarePlus, HelpCircle } from 'lucide-react'

const FAQ: [string, string][] = [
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
]

/** 메인 페이지 하단 사용법·FAQ 섹션 */
export default function GuideSection() {
  const basePath = import.meta.env.BASE_URL

  return (
    <section id="guide" aria-label="사용법" className="scroll-mt-14 border-t border-gray-200 bg-white">
      <div className="max-w-3xl mx-auto px-4 py-12 space-y-12">

        {/* 섹션 1: 앱 소개 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">소개</h2>
          </div>
          <div className="space-y-3 text-sm leading-relaxed text-gray-700">
            <p>
              이미지 한 장을 업로드하면 Line Boil(선 떨림) 효과를 적용한 GIF를 자동으로
              생성해 주는 웹 도구입니다.
            </p>
          </div>

          {/* 예시 이미지 */}
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-500 border-b border-gray-200">
                입력 이미지
              </div>
              <img
                src={`${basePath}example_input.jpg`}
                alt="Line Boil 효과 적용 전 원본 이미지"
                className="w-full h-auto"
              />
            </div>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-500 border-b border-gray-200">
                출력 GIF
              </div>
              <img
                src={`${basePath}example_output.gif`}
                alt="Line Boil 효과가 적용된 출력 GIF"
                className="w-full h-auto"
              />
            </div>
          </div>
        </section>

        {/* 섹션 2: 파라미터 설명 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <SlidersHorizontal className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">파라미터 설명</h2>
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  <th className="px-3 py-2 font-semibold border-b border-gray-200 whitespace-nowrap">파라미터</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200 whitespace-nowrap">범위</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">설명</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">낮을 때</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">높을 때</th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium whitespace-nowrap">프레임 수</td>
                  <td className="px-3 py-2 whitespace-nowrap">2–12</td>
                  <td className="px-3 py-2">GIF를 구성하는 정지 프레임의 수</td>
                  <td className="px-3 py-2">변화가 적고 파일이 가벼움</td>
                  <td className="px-3 py-2">움직임이 풍부하고 파일이 커짐</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium whitespace-nowrap">FPS</td>
                  <td className="px-3 py-2 whitespace-nowrap">1–24</td>
                  <td className="px-3 py-2">초당 표시되는 프레임 수 (재생 속도)</td>
                  <td className="px-3 py-2">느리고 끊기는 느낌</td>
                  <td className="px-3 py-2">빠르고 부드러운 떨림</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium whitespace-nowrap">변형 강도</td>
                  <td className="px-3 py-2 whitespace-nowrap">0.1–5.0</td>
                  <td className="px-3 py-2">픽셀이 최대 몇 px 이동하는지 결정</td>
                  <td className="px-3 py-2">미세한 떨림, 원본과 유사</td>
                  <td className="px-3 py-2">크게 흔들리는 왜곡 효과</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium whitespace-nowrap">변형 규모 (Scale)</td>
                  <td className="px-3 py-2 whitespace-nowrap">4–64</td>
                  <td className="px-3 py-2">변위 노이즈의 공간적 크기</td>
                  <td className="px-3 py-2">자글자글한 세밀한 노이즈</td>
                  <td className="px-3 py-2">넓고 부드러운 덩어리 변형</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-medium whitespace-nowrap">블러 강도 (Blur)</td>
                  <td className="px-3 py-2 whitespace-nowrap">0.01–0.20</td>
                  <td className="px-3 py-2">변위 노이즈에 적용하는 가우시안 블러 비율</td>
                  <td className="px-3 py-2">경계가 날카롭고 거친 변형</td>
                  <td className="px-3 py-2">변형 경계가 매끄럽게 이어짐</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 섹션 3: 프리셋 기본값 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Palette className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">프리셋 기본값</h2>
          </div>
          <div className="overflow-x-auto border border-gray-200 rounded-lg">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-left">
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">프리셋</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">프레임 수</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">FPS</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">변형 강도</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">변형 규모</th>
                  <th className="px-3 py-2 font-semibold border-b border-gray-200">블러 강도</th>
                </tr>
              </thead>
              <tbody className="text-gray-700">
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium">Subtle</td>
                  <td className="px-3 py-2">3</td>
                  <td className="px-3 py-2">8</td>
                  <td className="px-3 py-2">1.0</td>
                  <td className="px-3 py-2">32</td>
                  <td className="px-3 py-2">0.02</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="px-3 py-2 font-medium">Soft</td>
                  <td className="px-3 py-2">3</td>
                  <td className="px-3 py-2">8</td>
                  <td className="px-3 py-2">1.0</td>
                  <td className="px-3 py-2">32</td>
                  <td className="px-3 py-2">0.10</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-medium">Bold</td>
                  <td className="px-3 py-2">3</td>
                  <td className="px-3 py-2">8</td>
                  <td className="px-3 py-2">2.0</td>
                  <td className="px-3 py-2">16</td>
                  <td className="px-3 py-2">0.10</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200 text-sm text-gray-600">
            <span className="font-medium" style={{ color: '#6C63FF' }}>Tip</span>{' '}
            선화/스케치에는 Subtle, 채색 일러스트에는 Soft, 강조 효과에는 Bold를 시작점으로 삼아보세요.
          </div>
        </section>

        {/* 섹션 4: 출력 설정 */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Palette className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">출력 설정 & 팁</h2>
          </div>
          <ul className="space-y-2 text-sm text-gray-600 list-disc pl-5">
                <li>
                  <span className="font-medium text-gray-800">실시간 미리보기</span> — 이미지를 올리거나 값을 바꾸면 축소 해상도로 바로 재생돼요. 최종 결과와 같은 모양이에요.
                </li>
                <li>
                  <span className="font-medium text-gray-800">🎲 다시 섞기</span> — 설정은 그대로 두고 떨림 패턴만 새로 뽑아요. 마음에 드는 패턴이 나올 때까지 눌러보세요.
                </li>
                <li>
                  <span className="font-medium text-gray-800">GIF / APNG</span> — GIF는 어디서나 재생되지만 256색이에요. APNG는 풀컬러에 부드러운 투명을 지원하지만 용량이 커요.
                </li>
                <li>
                  <span className="font-medium text-gray-800">배경</span> — 투명을 고르면 PNG의 투명 영역을 유지해요. 깔끔한 투명 가장자리가 필요하면 APNG를 쓰세요.
                </li>
                <li>
                  <span className="font-medium text-gray-800">출력 크기</span> — 원본·75%·50%·25% 중 고를 수 있어요. 크기를 줄이면 생성이 빨라지고 파일이 가벼워져요. EXIF DPI 정보가 있는 사진은 300 DPI 환산도 가능해요.
                </li>
                <li>
                  <span className="font-medium text-gray-800">단축키</span> — Space 재생/정지 · R 다시 섞기 · Ctrl(⌘)+Enter 생성 · Esc 생성 취소. 미리보기를 누르고 있으면 원본과 비교돼요.
                </li>
                <li>
                  <span className="font-medium text-gray-800">붙여넣기</span> — 캡처한 이미지를 Ctrl+V(⌘+V)로 바로 붙여넣을 수 있어요.
                </li>
          </ul>
        </section>

        {/* 섹션 5: FAQ */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <HelpCircle className="w-5 h-5" style={{ color: '#6C63FF' }} />
            <h2 className="text-xl font-bold">자주 묻는 질문</h2>
          </div>
          <div className="space-y-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group border border-gray-200 rounded-lg px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium text-gray-800 list-none flex justify-between">
                  {q}
                  <span className="text-gray-400 group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-2 text-sm text-gray-600 leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 하단: GitHub + 건의함 */}
        <section className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-gray-200">
          <a
            href="https://github.com/hanataba227/line-boil-studio"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            <Code2 className="w-5 h-5 shrink-0" style={{ color: '#6C63FF' }} />
            <div>
              <div className="text-sm font-medium">GitHub</div>
              <div className="text-xs text-gray-500">소스 코드 및 프로젝트</div>
            </div>
          </a>
          <a
            href="https://forms.gle/KSacKqNWgkF7i1RVA"
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center gap-3 p-4 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            <MessageSquarePlus className="w-5 h-5 shrink-0" style={{ color: '#6C63FF' }} />
            <div>
              <div className="text-sm font-medium">건의함</div>
              <div className="text-xs text-gray-500">건의사항 및 오류 제보</div>
            </div>
          </a>
        </section>
      </div>
    </section>
  )
}
