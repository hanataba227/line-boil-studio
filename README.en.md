# 🎨 Line Boil Studio

[한국어](README.md) | **English**

<table>
  <tr>
    <td align="center"><img src=".github/images/vase.png" width="360" alt="The original drawing of a vase"></td>
    <td align="center"><img src=".github/images/vase-boil.gif" width="360" alt="The same drawing as a GIF with wobbling lines"></td>
  </tr>
  <tr>
    <th align="center">Original</th>
    <th align="center">Line boil GIF</th>
  </tr>
</table>

Add a single image and get a GIF, APNG or MP4 with a hand-drawn **line boil** wobble, or PNG frames and a sprite sheet for your editing tools.
Everything runs in your browser: your image is never uploaded to a server, and there is no sign-up.

---

## ✨ Features

- Sample drawings are already moving when you arrive, so you can try every wobble and strength before adding your own
- Add PNG / JPG / WebP (file picker, drop anywhere on the page, **Ctrl+V paste**)
- 7 wobbles by drawing type, each with **Low, Medium, High** strength
- **One button to get your file**: it saves as soon as it is made, and pressing again saves the same file while nothing has changed
- **Live preview**: instant updates with WebGL2 (GPU), with an automatic Web Worker (CPU) fallback on unsupported devices
  - Press and hold the drawing or the O key to see the original, pause, zoom in and drag to pan
  - On wide screens, more settings open in a panel on the right and the first screen stays as it is. On narrow screens they open below, with a small preview kept on top
- **Remake**: keep the settings and make a new wobble pattern (seeded and reproducible)
- **Compare wobbles**: play several results side by side and pick one
  - Patterns: 4, 6 or 9 cells with the same settings and different patterns. Ticked cells stay while the rest shuffle
  - Wobbles: the 7 built-in wobbles plus your most recent presets with the same pattern (up to 9 cells)
  - Click a cell to apply it; tick cells to get them all at once (a ZIP for more than one)
- Motion **Jittery / Smooth** (seamless loop), **Lines only** (finds the lines and moves just those; backgrounds and fills stay still) with a slider for including fainter lines
- **Keep still**: paint the parts that should not move, such as text or the background. They stay still in every drawing of the file you get
- **Pick a purpose**: Default, X, Instagram feed, Reels & Shorts, LINE sticker, Discord sticker, Kakao emoticon, Video editor. One choice sets the format, ratio and size together. A GIF for X that goes over 5MB is reduced automatically so the app accepts it
  - Stickers are small, so weaker wobbles move more to stay visible
  - LINE sticker: a transparent APNG within 320×270 and 1MB. A loop of 1 second (2 or 4 for slow wobbles) repeats to fill 4 seconds. If your drawing has a background, you are told beforehand
  - Discord sticker: a transparent 320×320 APNG within 512KB and 5 seconds
  - Kakao emoticon: up to 24 transparent 360×360 PNGs in a ZIP. Kakao only accepts files made with its own [WebP Animator](https://emoticonstudio.kakao.com/webp-animator), so unzip them, add them there and set the frame time shown on screen
- Formats **GIF / APNG / MP4**
  - APNG: original colors with smooth transparency, plus a "Smaller file (256 colors)" option
  - MP4: for social media, looped to at least 3 seconds (browsers with WebCodecs)
- Formats for editing: **PNG frames / Sprite sheet**
  - PNG frames: one PNG per drawing in a ZIP, with `frames.json` (fps, frame count, size). Import as an image sequence in tools like CapCut, Premiere or Clip Studio
  - Sprite sheet: every drawing on one PNG, as a grid or a single row. For game engines and Aseprite
- Ratio **original, 1:1, 4:5, 3:4, 9:16, 16:9**: add padding or crop to fill, at social media size or image resolution
- **White / transparent / custom color** background, edge padding, size **100%, long side up to 1080px, 75%, 50%, 25%, 300 DPI**, memory warning
- **Many images at once**: up to 30 images with the current settings and the same pattern
  - Review the queue before starting: remove or add files, and check the settings on an animated preview of the first file
  - Per-file status and progress, failure reasons, retry failed files only; cancelling keeps finished results
  - Get files one by one or all as a ZIP (PNG frames go into one folder per image)
- **Copy settings link**: share your settings and wobble pattern in the URL; settings are saved automatically
- Your own presets: save, rename, export / import as a file
- **Share** on mobile (Web Share), keyboard shortcuts (Space, R, V, O, 1–9, Ctrl+Enter, Esc), everything reachable by keyboard
- **Korean / English / Japanese** pages, **PWA** (install to home screen, works offline)
- Guide and shortcuts, FAQ, privacy policy, licenses and sitemap pages
- **Security policy**: the browser stops the page from sending data to other servers. In browsers that support it, the same policy covers the worker that processes your image
- All heavy work streams through a Web Worker, with progress and cancel

---

## 🌐 Try it

**[hanataba227.github.io/line-boil-studio/en/](https://hanataba227.github.io/line-boil-studio/en/)** | [한국어](https://hanataba227.github.io/line-boil-studio/) | [日本語](https://hanataba227.github.io/line-boil-studio/jp/)

---

## 🎛️ Settings

| Setting | Range | What it does | Low | High |
| --- | --- | --- | --- | --- |
| **Drawings** (Frames) | 2 – 12 | Number of still frames in the loop | Less motion, smaller file | Richer motion, larger file |
| **Speed** (FPS) | 1 – 24 | Frames shown per second (playback speed) | Slow, choppy | Fast, lively wobble |
| **Distance** (Strength) | 0.1 – 5.0 | How far lines move (1.0 = 1px on average in an image 1080px on its short side) | Subtle, close to the original | Strong, wavy distortion |
| **Wave size** (Scale) | 4 – 64 | Size of each ripple, scaled with the image | Fine, busy ripples | Broad, sweeping waves |
| **Softness** (Blur) | 0.01 – 0.20 | How alike neighboring lines move | Rough and sharp | Smoothly connected |

### Values of the 7 wobbles

| Wobble | Best for | Drawings | Speed | Distance | Wave size | Softness | Motion |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Subtle | Line art & sketches | 3 | 8 | 1.0 | 32 | 0.02 | Jittery |
| Soft | Colored illustrations | 3 | 8 | 1.0 | 32 | 0.10 | Jittery |
| Bold | Strong emphasis | 3 | 8 | 5.0 | 16 | 0.10 | Jittery |
| Lines only | Only the lines move, fills stay still | 3 | 8 | 1.2 | 24 | 0.04 | Jittery, lines only (fainter lines 60%) |
| Flow | Dreamy mood, longer loop | 8 | 12 | 3.4 | 32 | 0.08 | Smooth |
| Text & logo | Titles, logos, speech bubbles | 3 | 6 | 0.6 | 12 | 0.05 | Jittery, lines only (fainter lines 50%) |
| Rough | Doodles, crayon feel | 4 | 10 | 3.0 | 8 | 0.02 | Jittery |

Every wobble has three strength levels: Low, Medium and High. The table shows the recommended level you start with (High for Bold and Flow, Medium for the rest).

> Picking a wobble keeps your format, size, background and padding.

> Distance and Wave size are **relative to the image size**. The same settings look equally strong whether the original is 800px or 5000px, and shrinking the output keeps the look. (Settings links and custom presets made earlier still use the older calculation and reproduce the same result.)

> **Lines only** treats thin areas that differ in brightness or color from their surroundings as lines. Light lines on a dark background move, and large dark fills stay still. For heavily textured art such as pencil or chalk, the old way may look better; you can switch to it in the settings.

---

## 🗂️ Project structure

```
line-boil-studio/
├── index.html, en/, jp/           # Korean / English / Japanese entries (Vite multi-page)
├── privacy/, licenses/, sitemap/  # Info pages (English and Japanese under en/ and jp/); 404.html for unknown addresses
├── vite.config.ts                 # Build + service worker, security policy and license check plugins
├── scripts/                       # Service worker template, UI font subsetting, share images, icons, license notices
├── public/                        # Icons, manifests, share images, license notices, robots.txt, sitemap.xml
└── src/
    ├── App.tsx                    # Ties the state together and lays out the screen
    ├── samples.ts, assets/        # Sample drawings, UI font, license list
    ├── page.tsx, pages/           # Entry and screen of the info pages
    ├── links.ts                   # Addresses inside and outside the site
    ├── csp.ts                     # Content Security Policy
    ├── constants/                 # The 7 wobbles, places to use the result
    ├── i18n/                      # Korean, English and Japanese dictionaries, guide and info page text
    ├── state/                     # Reducer, saved settings / share links, preset validation, compare state, painted areas
    ├── hooks/                     # Live preview (GPU / CPU), export, image input, shortcuts, received settings links, presets, compare cells
    ├── components/                # Stage, wobble list, get button, settings, painting screen, compare, batch, guide
    ├── engine/                    # Noise, line detection, rendering, WebGL2, Worker jobs, GIF/APNG/MP4/PNG encoders, sprite sheets, batch ZIP
    └── utils/                     # Output size, file conversion, download
```

---

## 🛠️ Tech stack

| Library | Used for |
| --- | --- |
| [React 18](https://react.dev), [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org) | UI, build |
| [Tailwind CSS](https://tailwindcss.com) | Styling |
| [gifenc](https://github.com/mattdesl/gifenc) | GIF encoding |
| [pako](https://github.com/nodeca/pako) | APNG compression (the encoder itself is custom) |
| [mediabunny](https://mediabunny.dev) | MP4 (WebCodecs) |
| [fflate](https://github.com/101arrowz/fflate) | ZIP |
| [Vitest](https://vitest.dev), Testing Library | Tests |
| [GitHub Pages](https://pages.github.com) | Static hosting |

---

## 🧑‍💻 Development

```bash
npm ci
npm run dev        # Dev server
npm run check      # Lint + typecheck + tests
npm run build      # Production build (dist/)
npm run licenses   # Rebuild public/licenses.txt and the licenses page list after changing dependencies
```

Pushing to `main` runs checks in GitHub Actions and deploys to GitHub Pages. Pull requests are checked but not deployed.

Analytics (optional): set the repository variable `VITE_GOATCOUNTER_CODE` to a [GoatCounter](https://www.goatcounter.com) code to enable cookie-free stats. If it is empty, nothing is loaded.

---

## 📜 Changelog

[CHANGELOG.md](CHANGELOG.md) (Korean)

---

## 📄 License

[MIT](LICENSE). Licenses of the bundled libraries and fonts are collected in [public/licenses.txt](public/licenses.txt) and shown on the site's [licenses page](https://hanataba227.github.io/line-boil-studio/en/licenses/).

The UI fonts `Line Boil Sans` and `Line Boil Sans JP` are subsets of [IBM Plex](https://github.com/IBM/plex) Sans KR and Sans JP and are licensed under the [SIL Open Font License 1.1](public/fonts/OFL.txt).
