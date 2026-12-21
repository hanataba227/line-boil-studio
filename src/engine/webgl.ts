/**
 * WebGL2 미리보기 렌더러 (A6)
 *
 * CPU renderFrame과 같은 좌표 규칙을 셰이더로 옮겼다.
 * - 노이즈 격자 좌표: nx = x / W * (nw - 1) (픽셀 인덱스 기준, 텍셀 중심 보정 없음)
 * - 노이즈·원본 모두 texelFetch + 수동 bilinear → 드라이버 필터링 차이 없음
 * - 원본은 premultiplied로 올리고, 캔버스도 premultipliedAlpha라 그대로 출력
 * - lineOnly 마스크도 CPU와 같은 식
 *
 * 노이즈 필드는 Worker에서 만들어 받고(작은 격자), 변형 강도·선만 떨기·민감도는
 * uniform이라 슬라이더를 움직이면 즉시 다시 그린다.
 */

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
uniform bool uLineOnly;
uniform float uE0;
uniform float uE1;
out vec4 outColor;

vec4 px(int x, int y) { return texelFetch(uSrc, ivec2(x, y), 0) * 255.0; }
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

  if (uLineOnly) {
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
  lineThreshold: number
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
      ['uSrc', 'uNoise', 'uSize', 'uNoiseSize', 'uAmp', 'uLineOnly', 'uE0', 'uE1'].map((n) => [
        n,
        gl.getUniformLocation(prog, n),
      ]),
    )
    gl.uniform1i(this.loc.uSrc, 0)
    gl.uniform1i(this.loc.uNoise, 1)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    this.src = texture(gl)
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
    gl.uniform1i(loc.uLineOnly, u.lineOnly ? 1 : 0)
    gl.uniform1f(loc.uE0, u.lineThreshold - 0.12)
    gl.uniform1f(loc.uE1, u.lineThreshold + 0.12)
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
    this.fields = []
    this.size = { w: 0, h: 0 }
  }
}
