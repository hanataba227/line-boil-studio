/** 안내 페이지(개인정보 처리방침, 라이선스, 사이트맵, 없는 주소)의 문구 */

import type { Lang } from '../langs'
import { pagesJa } from './pages-ja'

/** 링크가 가리키는 곳. 주소는 src/links.ts에 있다 */
export type LinkKey =
  | 'home'
  | 'guide'
  | 'faq'
  | 'privacy'
  | 'licenses'
  | 'sitemap'
  | 'licensesTxt'
  | 'github'
  | 'issues'
  | 'githubPrivacy'
  | 'goatcounterPrivacy'

/** 문단 한 조각: 글자 또는 [글자, 링크] */
export type Part = string | [text: string, to: LinkKey]
export type Paragraph = Part[]

export interface Section {
  title: string
  body: Paragraph[]
}

export interface PagesContent {
  privacy: {
    title: string
    date: string
    lead: string
    sections: Section[]
    /** 통계를 켠 빌드와 끈 빌드에서 서로 다른 내용 */
    statsTitle: string
    statsOn: Paragraph[]
    statsOff: Paragraph[]
    /** 통계 다음에 오는 내용 */
    more: Section[]
  }
  licenses: {
    title: string
    sections: Section[]
    softwareTitle: string
    softwareHead: [string, string, string]
    softwareNote: Paragraph
    fontsTitle: string
    fonts: Paragraph
  }
  sitemap: {
    title: string
    /** 마지막 묶음 앞에는 다른 언어로 가는 링크가 붙는다 (pages/Page.tsx) */
    groups: { title: string; links: [text: string, to: LinkKey][] }[]
  }
  notFound: { title: string; body: string; home: string }
}

export const pagesKo: PagesContent = {
  privacy: {
    title: '개인정보 처리방침',
    date: '시행일 2026년 12월 29일',
    lead: 'Line Boil Studio는 회원 가입과 로그인이 없으며, 이름이나 이메일 같은 개인정보를 수집하지 않습니다.',
    sections: [
      {
        title: '그림과 만든 파일',
        body: [['넣은 그림과 만든 파일은 사용 중인 브라우저 안에서만 처리합니다. 서버로 보내거나 저장하지 않습니다.']],
      },
      {
        title: '브라우저에 저장하는 정보',
        body: [
          ['마지막으로 쓴 설정과 내 프리셋은 브라우저의 로컬 저장소에 저장합니다. 인터넷이 끊겨도 사이트가 열리도록 사이트 파일도 브라우저에 저장합니다.'],
          ['두 가지 모두 사용 중인 기기에만 남고, 브라우저 설정에서 이 사이트의 데이터를 지우면 삭제됩니다. 쿠키는 쓰지 않습니다.'],
        ],
      },
    ],
    statsTitle: '방문 통계',
    statsOn: [
      ['방문 통계는 GoatCounter로 집계합니다. 집계하는 항목은 방문한 페이지, 들어온 경로, 브라우저와 운영체제의 종류, 언어, 화면 너비, IP 주소로 추정한 국가, 사용한 기능의 이름입니다.'],
      ['GoatCounter는 쿠키를 쓰지 않고 IP 주소를 저장하지 않습니다. 그림과 파일 이름은 보내지 않습니다. 자세한 내용은 ', ['GoatCounter 개인정보 처리방침', 'goatcounterPrivacy'], '에 있습니다.'],
    ],
    statsOff: [['방문 통계를 수집하지 않습니다.']],
    more: [
      {
        title: '호스팅',
        body: [['이 사이트는 GitHub Pages로 제공합니다. GitHub는 보안을 위해 방문자의 IP 주소를 기록하며, 이 기록은 ', ['GitHub 개인정보 처리방침', 'githubPrivacy'], '에 따라 관리됩니다.']],
      },
      {
        title: '문의',
        body: [['개인정보에 관한 문의는 ', ['깃허브 저장소의 이슈', 'issues'], '로 남겨 주세요.']],
      },
      {
        title: '방침 변경',
        body: [['이 방침을 바꾸면 시행일과 함께 이 페이지에 올립니다.']],
      },
    ],
  },
  licenses: {
    title: '라이선스',
    sections: [
      {
        title: '사이트 코드',
        body: [['Line Boil Studio의 소스 코드는 MIT 라이선스이며 ', ['깃허브', 'github'], '에서 볼 수 있습니다.']],
      },
      {
        title: '넣은 그림과 만든 파일',
        body: [['이 사이트는 그림을 받지 않으므로 넣은 그림과 만든 파일에 대한 권리를 갖지 않습니다. 권리는 원래 그림의 권리자에게 그대로 있습니다.']],
      },
    ],
    softwareTitle: '함께 배포하는 오픈소스',
    softwareHead: ['이름', '버전', '라이선스'],
    softwareNote: ['라이선스 전문은 ', ['licenses.txt', 'licensesTxt'], '에 있습니다.'],
    fontsTitle: '글꼴',
    fonts: ['화면 글꼴 Line Boil Sans와 Line Boil Sans JP는 IBM Plex Sans KR과 IBM Plex Sans JP에서 화면에 쓰는 글자만 추린 것으로, SIL Open Font License 1.1을 따릅니다.'],
  },
  sitemap: {
    title: '사이트맵',
    groups: [
      {
        title: '만들기',
        links: [
          ['Line Boil Studio 홈', 'home'],
          ['자세한 사용법과 단축키', 'guide'],
          ['자주 묻는 질문', 'faq'],
        ],
      },
      {
        title: '사이트 정보',
        links: [
          ['개인정보 처리방침', 'privacy'],
          ['라이선스', 'licenses'],
          ['라이선스 전문 (licenses.txt)', 'licensesTxt'],
        ],
      },
      {
        title: '관련 링크',
        links: [
          ['깃허브 저장소', 'github'],
        ],
      },
    ],
  },
  notFound: {
    title: '페이지를 찾을 수 없습니다',
    body: '주소가 바뀌었거나 없는 페이지입니다.',
    home: 'Line Boil Studio 홈으로',
  },
}

export const pagesEn: PagesContent = {
  privacy: {
    title: 'Privacy policy',
    date: 'Effective December 29, 2026',
    lead: 'Line Boil Studio has no accounts or sign-in and does not collect personal information such as your name or email address.',
    sections: [
      {
        title: 'Your images and files',
        body: [['Images you add and files you make are processed inside your browser. They are not sent to or stored on a server.']],
      },
      {
        title: 'Data stored in your browser',
        body: [
          ["Your last settings and your presets are saved in the browser's local storage. The site's files are also saved in the browser so that it opens without an internet connection."],
          ["Both stay on your device and are removed when you clear this site's data in your browser settings. The site does not use cookies."],
        ],
      },
    ],
    statsTitle: 'Visit statistics',
    statsOn: [
      ['Visits are counted with GoatCounter. It records the page visited, the referrer, the browser and operating system, the language, the screen width, the country estimated from the IP address, and the names of the features used.'],
      ['GoatCounter does not use cookies and does not store IP addresses. Images and file names are never sent. See the ', ['GoatCounter privacy policy', 'goatcounterPrivacy'], ' for details.'],
    ],
    statsOff: [['The site does not collect visit statistics.']],
    more: [
      {
        title: 'Hosting',
        body: [["The site is served by GitHub Pages. GitHub logs visitors' IP addresses for security purposes and handles them under the ", ['GitHub privacy statement', 'githubPrivacy'], '.']],
      },
      {
        title: 'Contact',
        body: [['For privacy questions, open an ', ['issue on the GitHub repository', 'issues'], '.']],
      },
      {
        title: 'Changes',
        body: [['Changes to this policy are posted on this page with a new effective date.']],
      },
    ],
  },
  licenses: {
    title: 'Licenses',
    sections: [
      {
        title: 'Site code',
        body: [['The source code of Line Boil Studio is under the MIT License and is available on ', ['GitHub', 'github'], '.']],
      },
      {
        title: 'Your images and files',
        body: [['The site never receives your images, so it holds no rights to the images you add or the files you make. Those rights stay with the owner of the original drawing.']],
      },
    ],
    softwareTitle: 'Open-source software',
    softwareHead: ['Name', 'Version', 'License'],
    softwareNote: ['The full license texts are in ', ['licenses.txt', 'licensesTxt'], '.'],
    fontsTitle: 'Fonts',
    fonts: ['The interface fonts, Line Boil Sans and Line Boil Sans JP, are subsets of IBM Plex Sans KR and IBM Plex Sans JP and are licensed under the SIL Open Font License 1.1.'],
  },
  sitemap: {
    title: 'Sitemap',
    groups: [
      {
        title: 'Tool',
        links: [
          ['Line Boil Studio home', 'home'],
          ['Guide and shortcuts', 'guide'],
          ['FAQ', 'faq'],
        ],
      },
      {
        title: 'Site information',
        links: [
          ['Privacy policy', 'privacy'],
          ['Licenses', 'licenses'],
          ['Full license texts (licenses.txt)', 'licensesTxt'],
        ],
      },
      {
        title: 'Related links',
        links: [
          ['GitHub repository', 'github'],
        ],
      },
    ],
  },
  notFound: {
    title: 'Page not found',
    body: 'The address has changed or the page does not exist.',
    home: 'Go to Line Boil Studio',
  },
}

export const pages: Record<Lang, PagesContent> = { ko: pagesKo, en: pagesEn, ja: pagesJa }
