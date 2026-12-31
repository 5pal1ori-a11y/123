"use client";

import { useEffect, useRef } from "react";

/** 짙은 초록 비단 위로 민트빛 결과 주황빛이 비스듬히 흐르는 배경. 모든 화면 뒤에 깔린다 */
const FRAG = `
precision highp float;
uniform vec2 r; uniform float t;
// 접힌 천 한 겹: d 가 0 인 곳에 가는 빛줄, 한쪽으로 넓게 옅어지는 면
vec2 fold(float d, float soft) {
  return vec2(smoothstep(0.0, 0.02, d) * exp(-d * soft), exp(-abs(d) * 230.0));
}
void main() {
  vec2 p = gl_FragCoord.xy / r;
  float a = r.x / r.y;
  // 가로가 좁은 화면에서도 같은 기울기로 보이게 맞춘 좌표
  float x = (p.x - 0.5) * max(a, 0.9) / 1.9 + 0.5;
  float y = p.y;
  float s = t * 0.14;
  vec3 mint = vec3(0.47, 0.76, 0.56);
  vec3 rust = vec3(0.70, 0.33, 0.13);
  vec3 c = mix(vec3(0.004, 0.150, 0.095), vec3(0.008, 0.255, 0.165), smoothstep(0.1, 1.0, 0.55 * y + 0.35 * sin(x * 3.0 + 0.6)));

  // 주황 면: 가운데 겹 뒤에서 넓게 번진다
  float o1 = y - (-0.42 + 1.55 * x + 0.10 * sin(x * 4.0 + s));
  c = mix(c, rust, 0.92 * exp(-pow((o1 - 0.13) / 0.125, 2.0)) * smoothstep(-0.05, 0.4, y));
  float o2 = y - (-2.15 + 2.25 * x + 0.06 * sin(x * 5.0 - s));
  c = mix(c, rust, 0.75 * exp(-pow((o2 + 0.02) / 0.11, 2.0)));

  // 왼쪽 겹
  vec2 f = fold((0.08 + 2.05 * x + 1.4 * x * x + 0.03 * sin(s * 1.3)) - y, 3.2);
  c = mix(c, mint, f.x * 0.42 * (1.0 - smoothstep(0.1, 0.9, y)) + f.y * 0.5);
  // 가운데를 가로지르는 큰 겹 (아래에서 솟아 오른쪽 위로 눕는다)
  float k = x - 0.18;
  float mid = -0.03 + 2.45 * k - 1.35 * k * k + 0.025 * sin(x * 6.0 + s * 1.6);
  f = fold(mid - y, 7.5);
  c = mix(c, mint, f.x * 0.85 * (1.0 - smoothstep(0.35, 0.95, y)) + f.y * 0.9);
  c = mix(c, vec3(0.0, 0.10, 0.06), 0.5 * smoothstep(0.0, 0.012, y - mid) * exp(-max(y - mid, 0.0) * 16.0));
  // 오른쪽 위로 올라가는 밝은 겹
  float m = x - 0.46;
  f = fold(y - (-0.03 + 1.42 * m + 1.55 * m * m + 0.02 * sin(x * 5.0 - s * 1.4)), 5.2);
  c = mix(c, mint, f.x * 0.80 * smoothstep(0.15, 0.95, y) + f.y * 0.45);
  // 오른쪽 아래 가는 선
  float n = x - 0.90;
  c = mix(c, mint, exp(-abs(y - (2.1 * n + 3.0 * n * n)) * 260.0) * 0.55 * step(0.9, x));
  c = mix(c, mint, exp(-abs(y - (2.0 * (n - 0.02) + 4.2 * n * n)) * 260.0) * 0.35 * step(0.9, x));

  // 천 결과 글자 자리
  c *= 0.97 + 0.03 * sin((y * 1.2 - x) * 90.0 + sin(x * 6.0 + s) * 3.0);
  c *= 1.0 - 0.34 * exp(-pow((p.x - 0.24) / 0.24, 2.0) - pow((p.y - 0.5) / 0.26, 2.0));
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export function SilkWaves({ dim }: { dim: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const gl = cv.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return;
    const shader = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }"));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("[landing] silk shader", gl.getProgramInfoLog(prog));
      return;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const ur = gl.getUniformLocation(prog, "r");
    const ut = gl.getUniformLocation(prog, "t");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (ms: number) => {
      gl.uniform1f(ut, still ? 4 : ms / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const size = () => {
      // 부드러운 그림이라 화면보다 작게 그려도 티가 나지 않는다
      const k = Math.min(1, 1100 / innerWidth);
      cv.width = Math.round(innerWidth * k);
      cv.height = Math.round(innerHeight * k);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(ur, cv.width, cv.height);
      draw(performance.now());
    };
    size();
    cv.dataset.ready = "";
    addEventListener("resize", size);
    let raf = 0;
    let last = 0;
    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      if (ms - last < 32 || document.hidden) return;
      last = ms;
      draw(ms);
    };
    if (!still) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", size);
    };
  }, []);
  return <canvas ref={ref} className="ld-silk" data-dim={dim ? "" : undefined} aria-hidden />;
}
