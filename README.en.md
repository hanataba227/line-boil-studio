# 🎨 Line Boil Studio

[한국어](README.md) · **English**

<table>
  <tr>
    <td align="center"><img src="public/example_input.jpg" width="360" alt="Original image"></td>
    <td align="center"><img src="public/example_output.gif" width="360" alt="Line boil GIF"></td>
  </tr>
  <tr>
    <th align="center">Original</th>
    <th align="center">Line boil GIF</th>
  </tr>
</table>

Upload a single image and get a GIF, APNG or MP4 with a hand-drawn **line boil** wobble, or PNG frames and a sprite sheet for your editing tools.
Everything runs in your browser: your image is never uploaded to a server, and there is no sign-up.

---

## ✨ Features

- Upload PNG / JPG / WebP (drag and drop · click · **Ctrl+V paste**)
- **Live preview**: instant updates with WebGL2 (GPU), with an automatic Web Worker (CPU) fallback on unsupported devices
  - **🔍 Zoom**: renders the same pattern at full resolution; drag to pan
  - **Hold to compare** with the original, play / pause
- **🎲 Reroll**: keep the settings and draw a new wobble pattern (seeded and reproducible)
- **Variations**: play several results side by side and pick one
  - Compare patterns: 4, 6 or 9 cells with the same settings and different patterns. "Reshuffle unselected" keeps the ones you like
  - Compare presets: the 7 built-in presets plus your most recent custom presets with the same pattern (up to 9 cells)
  - Click a cell to apply it; tick cells to download them with the current output settings (a ZIP for more than one)
- Wobble style **Jittery / Smooth** (seamless loop), **Lines only** (backgrounds and fills stay still) with line sensitivity
- Output formats **GIF / APNG / MP4**
  - APNG: full color with smooth transparency, plus a "Smaller file (256 colors)" option
  - MP4: for social media, looped to at least 3 seconds (browsers with WebCodecs)
- Frame export **PNG frames / Sprite sheet**
  - PNG frames: one PNG per frame in a ZIP, with `frames.json` (fps, frame count, size). Import as an image sequence in tools like CapCut, Premiere or Clip Studio
  - Sprite sheet: every frame on one PNG, as a grid or a single row. For game engines and Aseprite
- Canvas ratio **original · 1:1 · 4:5 · 3:4 · 9:16 · 16:9**: add padding or crop to fill, at social media size or image resolution
- **White / transparent / custom color** background, edge padding, output size **100% · 75% · 50% · 25% · 300 DPI**, memory warning
- **Batch**: process up to 30 images with the current settings and the same pattern
  - Review the queue (thumbnails, sizes) before starting: remove or add files, and check the settings on an animated preview of the first file
  - Per-file status and progress, failure reasons, retry failed files only; cancelling keeps finished results
  - Download files one by one or all as a ZIP (PNG frames go into one folder per image)
- **Copy settings link**: share your settings and wobble pattern in the URL; settings are saved automatically
- 7 built-in presets by drawing type, with thumbnails made from your image; hover (long-press on mobile) to preview the motion
- Your own presets: create, rename, export / import as JSON (wobble style included)
- **Share** on mobile (Web Share), keyboard shortcuts (Space · R · V · 1–9 · Ctrl+Enter · Esc)
- **Korean / English** pages, **PWA** (install to home screen, works offline)
- Progress and cancel; all heavy work streams through a Web Worker

---

## 🌐 Try it

**[hanataba227.github.io/line-boil-studio/en/](https://hanataba227.github.io/line-boil-studio/en/)** · [한국어](https://hanataba227.github.io/line-boil-studio/)

---

## 🎛️ Parameters

| Parameter | Range | What it does | Low | High |
| --- | --- | --- | --- | --- |
| **Frames** | 2 – 12 | Number of still frames in the loop | Less motion, smaller file | Richer motion, larger file |
| **FPS** | 1 – 24 | Frames shown per second (playback speed) | Slow, choppy | Fast, lively wobble |
| **Strength** | 0.1 – 5.0 | How far lines move (1.0 = 1px on average in an image 1080px on its short side) | Subtle, close to the original | Strong, wavy distortion |
| **Scale** | 4 – 64 | Size of each ripple, scaled with the image | Fine, grainy wobble | Broad, blobby warping |
| **Blur** | 0.01 – 0.20 | Gaussian blur applied to the noise | Sharp, rough edges | Smoothly connected warping |

### Built-in presets

| Preset | Best for | Frames | FPS | Strength | Scale | Blur | Wobble |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Subtle | Line art & sketches | 3 | 8 | 1.0 | 32 | 0.02 | Jittery |
| Soft | Colored illustrations | 3 | 8 | 1.0 | 32 | 0.10 | Jittery |
| Bold | Strong emphasis | 3 | 8 | 5.0 | 16 | 0.10 | Jittery |
| Lines only | Only the lines move, fills stay still | 3 | 8 | 1.2 | 24 | 0.04 | Jittery · lines only (sensitivity 0.6) |
| Flow | Dreamy mood, longer loop | 8 | 12 | 3.4 | 32 | 0.08 | Smooth |
| Text & logo | Titles, logos, speech bubbles | 3 | 6 | 0.6 | 12 | 0.05 | Jittery · lines only (sensitivity 0.5) |
| Rough | Doodles, crayon feel | 4 | 10 | 3.0 | 8 | 0.02 | Jittery |

Every preset has three strength levels: Low, Medium and High. The table shows the recommended level you start with (High for Bold and Flow, Medium for the rest).

> Presets change the effect values and wobble style only; output format, size, background and padding stay as they are.

> Strength and Scale are **relative to the image size**. The same settings look equally strong whether the original is 800px or 5000px, and shrinking the output keeps the look. (Settings links and custom presets made earlier still use the older calculation and reproduce the same result.)

---

## 🗂️ Project structure

```
line-boil-studio/
├── index.html · en/index.html     # Korean / English entries (Vite multi-page)
├── vite.config.ts                 # Build + service worker plugin
├── scripts/sw-template.js         # Service worker (offline cache)
├── public/                        # Icons · manifests · robots.txt · sitemap.xml
└── src/
    ├── App.tsx                    # Main screen
    ├── i18n/                      # Korean and English dictionaries
    ├── state/                     # Reducer · saved settings / share links · preset validation · variation state
    ├── hooks/                     # Live preview (GPU / CPU) · preset thumbnails · variation cells
    ├── components/                # Uploader · preview · variation grid · parameters · output · sidebar · guide
    ├── engine/                    # Noise, rendering, WebGL2, Worker jobs, GIF/APNG/MP4/PNG encoders, sprite sheets, batch ZIP
    └── utils/                     # Output size · file conversion · download
```

---

## 🛠️ Tech stack

| Library | Used for |
| --- | --- |
| [React 18](https://react.dev) · [Vite](https://vite.dev) · [TypeScript](https://www.typescriptlang.org) | UI · build |
| [Tailwind CSS](https://tailwindcss.com) · [Radix Slider](https://www.radix-ui.com) | Styling · sliders |
| [gifenc](https://github.com/mattdesl/gifenc) | GIF encoding |
| [pako](https://github.com/nodeca/pako) | APNG compression (the encoder itself is custom) |
| [mediabunny](https://mediabunny.dev) | MP4 (WebCodecs) |
| [fflate](https://github.com/101arrowz/fflate) | ZIP |
| [Vitest](https://vitest.dev) · Testing Library | Tests |
| [GitHub Pages](https://pages.github.com) | Static hosting |

---

## 🧑‍💻 Development

```bash
npm ci
npm run dev        # Dev server
npm run check      # Lint + typecheck + tests
npm run build      # Production build (dist/)
```

Pushing to `main` runs checks in GitHub Actions and deploys to GitHub Pages. Pull requests are checked but not deployed.

Analytics (optional): set the repository variable `VITE_GOATCOUNTER_CODE` to a [GoatCounter](https://www.goatcounter.com) code to enable cookie-free stats. If it is empty, nothing is loaded.

---

## 📜 Changelog

[CHANGELOG.md](CHANGELOG.md) (Korean)

---

## 📄 License

MIT
