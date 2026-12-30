"use client";

import { useEffect, useRef } from "react";

/** 어두운 남색 위로 흐르는 보라 비단 빛. 왼쪽 글자 자리는 어둡게 비워 둔다 */
const FRAG = `
precision highp float;
uniform vec2 r; uniform float t;
// 접힌 천 한 겹: 가장자리는 밝은 선, 한쪽으로만 부드럽게 옅어진다
float fold(float d, float soft, float edge) {
  float body = smoothstep(0.0, 0.012, d) * exp(-d * soft);
  float line = exp(-abs(d) * edge);
  return body * 0.55 + line * 0.75;
}
void main() {
  vec2 p = gl_FragCoord.xy / r;
  float a = r.x / r.y;
  float x = p.x;
  float wide = clamp(a / 1.7, 0.45, 1.0);
  float s = t * 0.16;
  float v = 0.0;
  // 위: 왼쪽에서 내려왔다가 오른쪽 위로 휘어 오르는 겹
  float top = 1.02 - 0.24 * sin(x * 2.7 + 0.35 + sin(s) * 0.12) + 0.62 * pow(x, 3.2);
  v += fold(p.y - top, 5.5, 90.0) * smoothstep(0.02, 0.4, x) * 0.75;
  // 오른쪽: 카드 뒤로 지나가는 큰 물결 두 겹
  float w1 = 0.30 + 0.62 * smoothstep(0.52, 1.08, x) + 0.07 * sin(x * 7.0 - s * 2.2) ;
  v += fold(w1 - p.y, 4.2, 70.0) * smoothstep(0.50, 0.86, x) * 0.95;
  float w2 = 0.62 + 0.30 * sin(x * 4.1 + 2.5 + s * 1.3) + 0.12 * sin(x * 9.0 - s);
  v += fold(p.y - w2, 5.0, 60.0) * smoothstep(0.60, 0.98, x) * 0.6;
  // 아래: 왼쪽 바닥에서 솟아 오른쪽으로 넓어지는 겹
  float b1 = -0.10 + 0.40 * pow(x, 1.25) + 0.05 * sin(x * 6.5 + s * 1.7);
  v += fold(b1 - p.y, 6.5, 80.0) * smoothstep(0.10, 0.45, x) * 0.9;
  float b2 = -0.16 + 0.60 * pow(x, 1.9) + 0.045 * sin(x * 8.5 - s * 1.4 + 1.0);
  v += fold(b2 - p.y, 5.0, 110.0) * smoothstep(0.22, 0.62, x) * 0.7;
  // 천 결: 접힌 방향을 따라 아주 옅은 줄
  v *= 0.92 + 0.08 * sin((p.y * 1.4 - x * 0.7) * 60.0 + sin(x * 5.0 + s) * 4.0);
  v *= wide;
  vec3 base = mix(vec3(0.035, 0.024, 0.115), vec3(0.075, 0.045, 0.23), smoothstep(0.0, 1.1, x * 0.75 + p.y * 0.35));
  vec3 glow = vec3(0.40, 0.17, 0.98) * v + vec3(0.62, 0.42, 1.0) * pow(max(v, 0.0), 2.4) * 0.6;
  vec3 c = base + glow * 0.85;
  // 글자 자리
  c *= 1.0 - 0.45 * exp(-pow((x - 0.24) / 0.26, 2.0) - pow((p.y - 0.52) / 0.30, 2.0)) * step(1.0, a);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export function SilkWaves({ on }: { on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!on || !cv) return;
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
      if (ms - last < 32) return;
      last = ms;
      draw(ms);
    };
    if (!still) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", size);
    };
  }, [on]);
  return <canvas ref={ref} className="ld-silk" data-on={on ? "" : undefined} aria-hidden />;
}
