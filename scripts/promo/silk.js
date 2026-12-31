// 첫 화면(silk-waves.tsx)과 같은 비단 물결. 색만 바꿔서 쓴다
export const FRAG = `
precision highp float;
uniform vec2 r; uniform float t; uniform vec3 mint; uniform vec3 rust; uniform vec3 b0; uniform vec3 b1; uniform vec3 dk;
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
  vec3 c = mix(b0, b1, smoothstep(0.1, 1.0, 0.55 * y + 0.35 * sin(x * 3.0 + 0.6)));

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
  c = mix(c, dk, 0.5 * smoothstep(0.0, 0.012, y - mid) * exp(-max(y - mid, 0.0) * 16.0));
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

const PAL = {
  violet: { mint: [0.66, 0.56, 1.0], rust: [0.20, 0.30, 0.98], b0: [0.045, 0.025, 0.20], b1: [0.115, 0.055, 0.40], dk: [0.02, 0.01, 0.10] },
  green: { mint: [0.47, 0.76, 0.56], rust: [0.70, 0.33, 0.13], b0: [0.004, 0.15, 0.095], b1: [0.008, 0.255, 0.165], dk: [0, 0.1, 0.06] },
};

export function silk(cv, name) {
  const gl = cv.getContext("webgl", { preserveDrawingBuffer: true, alpha: false });
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }"));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "link");
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(p, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.uniform2f(gl.getUniformLocation(p, "r"), cv.width, cv.height);
  gl.uniform1f(gl.getUniformLocation(p, "t"), 3);
  for (const [k, v] of Object.entries(PAL[name])) gl.uniform3f(gl.getUniformLocation(p, k), ...v);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
