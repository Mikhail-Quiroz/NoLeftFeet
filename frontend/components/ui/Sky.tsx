'use client'
// The moving background behind every page: big, soft patches of the palette (Matte Light Red, a
// peachy pink, light and deep Blue Dust) drifting slowly, like wait.speakeasy.run but calmer.
// WebGL into a small canvas the browser scales up, so it is soft and cheap. It sits inside the .sky
// element (app/globals.css), under its paper grain; without WebGL the CSS gradient there shows, and
// with reduced motion it is drawn once and holds still. On the sign-in page the colour stays on the left
// and the right side is plain Blue Dust: its card is already pink and peach.
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'
const FRAG = `
  precision mediump float;
  uniform vec2 res;
  uniform float t;
  uniform float left;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  vec3 patch(vec3 col, vec2 p, vec2 c, float r, vec3 tint, float k) {
    vec2 d = p - c;
    return mix(col, tint, k * exp(-dot(d, d) / (r * r)));
  }
  void main() {
    vec2 uv = gl_FragCoord.xy / res;
    float a = res.x / res.y;
    float sx = mix(1.0, 0.5, left);
    vec2 p = vec2(uv.x * a, uv.y);
    vec2 w = p + 0.16 * vec2(noise(p * 1.4 + vec2(0.0, t * 0.06)) - 0.5, noise(p * 1.4 + vec2(7.3, -t * 0.06)) - 0.5);
    vec3 base = mix(vec3(0.576, 0.682, 0.749), vec3(0.737, 0.804, 0.847), uv.y);
    vec3 col = base;
    col = patch(col, w, vec2(a * sx * (0.22 + 0.20 * sin(t * 0.13)), 0.80 + 0.15 * cos(t * 0.11)), 0.52, vec3(0.831, 0.553, 0.569), 0.72);
    col = patch(col, w, vec2(a * sx * (0.80 + 0.17 * cos(t * 0.12 + 1.0)), 0.26 + 0.18 * sin(t * 0.14)), 0.48, vec3(0.906, 0.749, 0.635), 0.62);
    col = patch(col, w, vec2(a * sx * (0.58 + 0.24 * sin(t * 0.09 + 2.0)), 0.95 + 0.10 * sin(t * 0.16)), 0.42, vec3(0.80, 0.85, 0.88), 0.5);
    col = patch(col, w, vec2(a * sx * (0.12 + 0.14 * cos(t * 0.10 + 3.0)), 0.12 + 0.12 * cos(t * 0.13)), 0.46, vec3(0.53, 0.64, 0.72), 0.45);
    col = patch(col, w, vec2(a * sx * (0.95 + 0.10 * sin(t * 0.08)), 0.78 + 0.14 * cos(t * 0.12 + 1.5)), 0.36, vec3(0.86, 0.64, 0.64), 0.4);
    col = mix(col, base, left * smoothstep(0.42, 0.85, uv.x) * 0.9);
    gl_FragColor = vec4(col, 1.0);
  }`
/** Where the drift starts (the arrangement the user liked) and how fast it goes. */
const FIRST = 40
const SPEED = 1.3

export default function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)
  const left = (usePathname() ?? '').startsWith('/auth')

  useEffect(() => {
    const canvas = ref.current
    const gl = canvas?.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' })
    if (!canvas || !gl) return
    const shader = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s }
    const prog = gl.createProgram()!
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const uRes = gl.getUniformLocation(prog, 'res'), uT = gl.getUniformLocation(prog, 't')
    gl.uniform1f(gl.getUniformLocation(prog, 'left'), left ? 1 : 0)
    canvas.style.opacity = '1'

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    const draw = (now: number) => {
      gl.uniform1f(uT, FIRST + ((now - start) / 1000) * SPEED)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    const size = () => {
      canvas.width = Math.max(48, Math.round(innerWidth / 6))
      canvas.height = Math.max(48, Math.round(innerHeight / 6))
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(uRes, canvas.width, canvas.height)
      draw(performance.now())
    }
    let raf = 0, last = 0
    const frame = (now: number) => {
      if (now - last > 40) { last = now; draw(now) }   // 25 frames a second is plenty for something this slow
      raf = requestAnimationFrame(frame)
    }
    addEventListener('resize', size)
    size()
    if (!still) raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', size) }
  }, [left])

  return (
    <div className="sky" aria-hidden>
      <canvas ref={ref} className="absolute inset-0 block h-full w-full opacity-0 transition-opacity duration-700" />
    </div>
  )
}
