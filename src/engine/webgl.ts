/**
 * WebGL2 미리보기 렌더러 (A6)
 *
 * CPU renderFrame과 같은 좌표 규칙을 셰이더로 옮겼다.
 * - 노이즈 격자 좌표: nx = x / W * (nw - 1) (픽셀 인덱스 기준, 텍셀 중심 보정 없음)
 * - 노이즈·원본 모두 texelFetch + 수동 bilinear → 드라이버 필터링 차이 없음
 * - 원본은 premultiplied로 올리고, 캔버스도 premultipliedAlpha라 그대로 출력
 * - 선 지도·고정 마스크·가장자리도 CPU와 같은 식 (지도도 texelFetch + 수동 bilinear)
 *
 * 노이즈 필드는 Worker에서 만들어 받고(작은 격자), 변형 강도·선만 떨기·민감도는
 * uniform이라 슬라이더를 움직이면 즉시 다시 그린다.
 */

import type { LineVersion } from '../types'
import type { Rect } from './hold'
import type { Plane } from './linemap'
import { lineScale } from './render'

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uSrc;
uniform highp sampler2D uNoise;
uniform ivec2 uSize;
uniform ivec2 uNoiseSize;
uniform float uAmp;
uniform highp sampler2D uLines;  // 선까지의 거리
uniform highp sampler2D uHold;   // 0 떨림 ~ 1 고정
uniform ivec2 uLinesSize;        // 0이면 쓰지 않는다
uniform ivec2 uHoldSize;
uniform vec4 uPlace;             // 그림이 놓인 자리 x, y, w, h
uniform vec3 uScale;             // lineScale: unit, fall, slack
uniform float uEdge;
uniform bool uBlendLines;        // lineVer 1
uniform float uE0;
uniform float uE1;
out vec4 outColor;

vec4 px(int x, int y) { return texelFetch(uSrc, ivec2(x, y), 0) * 255.0; }
// 배치된 지도 읽기 (render.ts planeReader). 0–1
float plane(highp sampler2D m, ivec2 size, vec2 p) {
  vec2 u = clamp((p + 0.5 - uPlace.xy) / uPlace.zw * vec2(size) - 0.5, vec2(0.0), vec2(size - 1));
  ivec2 a = ivec2(u);
  ivec2 b = min(a + 1, size - 1);
  vec2 t = u - vec2(a);
  return mix(mix(texelFetch(m, a, 0).r, texelFetch(m, ivec2(b.x, a.y), 0).r, t.x),
             mix(texelFetch(m, ivec2(a.x, b.y), 0).r, texelFetch(m, b, 0).r, t.x), t.y);
}
vec2 nz(int x, int y) { return texelFetch(uNoise, ivec2(x, y), 0).rg; }

void main() {
  int W = uSize.x;
  int H = uSize.y;
  int x = int(gl_FragCoord.x);
  int y = H - 1 - int(gl_FragCoord.y); // 화면 위쪽이 0행

  float nx = W > 1 ? float(x) / float(W) * float(uNoiseSize.x - 1) : 0.0;
  float ny = H > 1 ? float(y) / float(H) * float(uNoiseSize.y - 1) : 0.0;
  int nx0 = int(floor(nx));
  int ny0 = int(floor(ny));
  int nx1 = min(uNoiseSize.x - 1, nx0 + 1);
  int ny1 = min(uNoiseSize.y - 1, ny0 + 1);
  float tx = nx - float(nx0);
  float ty = ny - float(ny0);
  vec2 n = mix(mix(nz(nx0, ny0), nz(nx1, ny0), tx), mix(nz(nx0, ny1), nz(nx1, ny1), tx), ty);
  vec2 d = (n - 0.5) * uAmp;

  if (uLinesSize.x > 0) {
    float R = length(d);
    float band = max(2.0 * R, uScale.y);
    float k = clamp((R + band + uScale.z - plane(uLines, uLinesSize, vec2(x, y)) * 255.0 * uScale.x) / band, 0.0, 1.0);
    d *= k * k * (3.0 - 2.0 * k);
  }
  if (uHoldSize.x > 0) d *= 1.0 - plane(uHold, uHoldSize, vec2(x, y));
  if (uEdge > 0.0) d *= min(vec2(1.0), vec2(min(x, W - 1 - x), min(y, H - 1 - y)) / uEdge);

  float cx = clamp(float(x) + d.x, 0.0, float(W - 1));
  float cy = clamp(float(y) + d.y, 0.0, float(H - 1));
  int x0 = int(cx);
  int y0 = int(cy);
  int x1 = min(x0 + 1, W - 1);
  int y1 = min(y0 + 1, H - 1);
  float fx = cx - float(x0);
  float fy = cy - float(y0);
  vec4 c = px(x0, y0) * (1.0 - fx) * (1.0 - fy) + px(x1, y0) * fx * (1.0 - fy)
         + px(x0, y1) * (1.0 - fx) * fy + px(x1, y1) * fx * fy;

  if (uBlendLines) {
    vec4 s = px(x, y);
    vec3 L = vec3(0.299, 0.587, 0.114);
    float darkSrc = (s.a - dot(L, s.rgb)) / 255.0;
    float darkOut = (c.a - dot(L, c.rgb)) / 255.0;
    float m = smoothstep(uE0, uE1, max(darkSrc, darkOut));
    c = mix(s, c, m);
  }
  outColor = c / 255.0;
}
`

export interface GlUniforms {
  /** 렌더 해상도 기준 최대 변위(px) — RenderSpec.strength */
  strength: number
  lineOnly: boolean
  lineVer: LineVersion
  lineThreshold: number
  /** RenderSpec.side, RenderSpec.edge */
  side: number
  edge: number
  /** 그림이 놓인 자리. 선 지도나 고정 마스크를 쓰면 꼭 있어야 한다 */
  place?: Rect
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh)
    gl.deleteShader(sh)
    throw new Error(`shader: ${log}`)
  }
  return sh
}

function texture(gl: WebGL2RenderingContext): WebGLTexture {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return tex
}

export class GlBoilRenderer {
  readonly maxSize: number
  private src: WebGLTexture
  private lines: WebGLTexture
  private hold: WebGLTexture
  private linesSize = { w: 0, h: 0 }
  private holdSize = { w: 0, h: 0 }
  private fields: WebGLTexture[] = []
  private size = { w: 0, h: 0 }
  private noiseSize = { w: 0, h: 0 }
  private loc: Record<string, WebGLUniformLocation | null>
  private lost = false

  /** WebGL2를 쓸 수 없으면 null (CPU 폴백) */
  static create(canvas: HTMLCanvasElement | null): GlBoilRenderer | null {
    if (!canvas || typeof WebGL2RenderingContext === 'undefined') return null
    try {
      const gl = canvas.getContext('webgl2', {
        premultipliedAlpha: true,
        alpha: true,
        antialias: false,
        preserveDrawingBuffer: true,
      })
      return gl ? new GlBoilRenderer(canvas, gl) : null
    } catch {
      return null
    }
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private gl: WebGL2RenderingContext,
  ) {
    const prog = gl.createProgram()!
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`link: ${gl.getProgramInfoLog(prog)}`)
    gl.useProgram(prog)

    // 화면 전체를 덮는 삼각형 하나
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(prog, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    this.loc = Object.fromEntries(
      [
        ...['uSrc', 'uNoise', 'uLines', 'uHold', 'uSize', 'uNoiseSize', 'uLinesSize', 'uHoldSize'],
        ...['uAmp', 'uPlace', 'uScale', 'uEdge', 'uBlendLines', 'uE0', 'uE1'],
      ].map((n) => [n, gl.getUniformLocation(prog, n)]),
    )
    gl.uniform1i(this.loc.uSrc, 0)
    gl.uniform1i(this.loc.uNoise, 1)
    gl.uniform1i(this.loc.uLines, 2)
    gl.uniform1i(this.loc.uHold, 3)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    this.src = texture(gl)
    this.lines = texture(gl)
    this.hold = texture(gl)
    this.maxSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    canvas.addEventListener('webglcontextlost', () => (this.lost = true))
  }

  get ok(): boolean {
    return !this.lost && !this.gl.isContextLost()
  }

  get frameCount(): number {
    return this.fields.length
  }

  get ready(): boolean {
    return this.size.w > 0 && this.fields.length > 0
  }

  /** 렌더 해상도 원본 (투명이면 여기서 premultiply) */
  setSource(img: ImageData): void {
    const { gl } = this
    const d = new Uint8Array(img.data.length)
    const s = img.data
    for (let i = 0; i < s.length; i += 4) {
      const a = s[i + 3]
      if (a === 255) {
        d[i] = s[i]
        d[i + 1] = s[i + 1]
        d[i + 2] = s[i + 2]
      } else {
        const k = a / 255
        d[i] = Math.round(s[i] * k)
        d[i + 1] = Math.round(s[i + 1] * k)
        d[i + 2] = Math.round(s[i + 2] * k)
      }
      d[i + 3] = a
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.src)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, img.width, img.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, d)
    this.size = { w: img.width, h: img.height }
    this.canvas.width = img.width
    this.canvas.height = img.height
    gl.viewport(0, 0, img.width, img.height)
  }

  /** 선 지도. null이면 뺀다 */
  setLines(m: Plane | null): void {
    this.linesSize = this.upload(this.gl.TEXTURE2, this.lines, m)
  }

  /** 고정 마스크. null이면 뺀다. rect를 주면 바뀐 네모(마스크 칸)만 올린다 */
  setHold(m: Plane | null, rect?: Rect): void {
    const { gl } = this
    if (!m || !rect || this.holdSize.w !== m.w || this.holdSize.h !== m.h) {
      this.holdSize = this.upload(gl.TEXTURE3, this.hold, m)
      return
    }
    if (rect.w <= 0 || rect.h <= 0) return
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, this.hold)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, m.w)
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, rect.x)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, rect.y)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, rect.x, rect.y, rect.w, rect.h, gl.RED, gl.UNSIGNED_BYTE, m.data)
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0)
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0)
  }

  private upload(unit: number, tex: WebGLTexture, m: Plane | null): { w: number; h: number } {
    if (!m) return { w: 0, h: 0 }
    const { gl } = this
    gl.activeTexture(unit)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.w, m.h, 0, gl.RED, gl.UNSIGNED_BYTE, m.data)
    return { w: m.w, h: m.h }
  }

  /** 프레임별 노이즈 필드 (dx, dy 인터리브 Float32Array, 길이 w*h*2) */
  setFields(fields: Float32Array[], w: number, h: number): void {
    const { gl } = this
    for (const t of this.fields) gl.deleteTexture(t)
    gl.activeTexture(gl.TEXTURE1)
    this.fields = fields.map((f) => {
      const tex = texture(gl)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, w, h, 0, gl.RG, gl.FLOAT, f)
      return tex
    })
    this.noiseSize = { w, h }
  }

  draw(frame: number, u: GlUniforms): void {
    if (!this.ready || !this.ok) return
    const { gl, loc } = this
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.src)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.fields[frame % this.fields.length])
    gl.uniform2i(loc.uSize, this.size.w, this.size.h)
    gl.uniform2i(loc.uNoiseSize, this.noiseSize.w, this.noiseSize.h)
    gl.uniform1f(loc.uAmp, 2 * u.strength)
    gl.uniform1i(loc.uBlendLines, u.lineOnly && u.lineVer === 1 ? 1 : 0)
    gl.uniform1f(loc.uE0, u.lineThreshold - 0.12)
    gl.uniform1f(loc.uE1, u.lineThreshold + 0.12)
    const { place, side } = u
    const lines = u.lineOnly && u.lineVer === 2 ? this.linesSize : { w: 0, h: 0 }
    if (u.lineOnly && u.lineVer === 2 && lines.w === 0) throw new Error('선 지도가 없습니다.')
    if (lines.w + this.holdSize.w > 0 && !place) throw new Error('지도의 배치가 없습니다.')
    if (place) gl.uniform4f(loc.uPlace, place.x, place.y, place.w, place.h)
    gl.uniform2i(loc.uLinesSize, lines.w, lines.h)
    if (lines.w > 0) {
      const { unit, fall, slack } = lineScale(side, place!, lines)
      gl.uniform3f(loc.uScale, unit, fall, slack)
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, this.lines)
    }
    gl.uniform2i(loc.uHoldSize, this.holdSize.w, this.holdSize.h)
    if (this.holdSize.w > 0) {
      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, this.hold)
    }
    gl.uniform1f(loc.uEdge, u.edge)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** 현재 캔버스 픽셀 읽기 (검증용, 위→아래 행 순서, premultiplied) */
  readPixels(): Uint8Array {
    const { gl } = this
    const { w, h } = this.size
    const raw = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw)
    const out = new Uint8Array(raw.length)
    for (let y = 0; y < h; y++) out.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
    return out
  }

  /** GL 자원 해제 (컨텍스트는 캔버스에 남아 다시 create 가능) */
  dispose(): void {
    const { gl } = this
    for (const t of this.fields) gl.deleteTexture(t)
    gl.deleteTexture(this.src)
    gl.deleteTexture(this.lines)
    gl.deleteTexture(this.hold)
    this.linesSize = this.holdSize = { w: 0, h: 0 }
    this.fields = []
    this.size = { w: 0, h: 0 }
  }
}
