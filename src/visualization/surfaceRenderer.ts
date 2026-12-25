/**
 * WebGL2 height surface z = u(x, y) of the tissue sheet. A graph of the computed
 * field, not anatomy. Vertices sit at cell centres (decimated only for display
 * on grids above 256 cells) and heights are read from a float texture.
 */
import type { Grid } from '../simulation/grid.ts';
import { lut, type ColorMapName } from './colorMaps.ts';

const VERT = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec2 cell;
uniform sampler2D field; uniform sampler2D tissue;
uniform vec2 size; uniform float height; uniform mat4 mvp; uniform vec2 aspect;
out float val; out float inside; out vec3 normal;
float at(ivec2 c){ c = clamp(c, ivec2(0), ivec2(size)-1); return texelFetch(field, c, 0).r; }
void main(){
  ivec2 c = ivec2(cell);
  val = at(c); inside = texelFetch(tissue, c, 0).r;
  float dx = (at(c+ivec2(1,0))-at(c-ivec2(1,0)))*.5*height*size.x/(2.*aspect.x);
  float dy = (at(c+ivec2(0,1))-at(c-ivec2(0,1)))*.5*height*size.y/(2.*aspect.y);
  normal = normalize(vec3(-dx,-dy,1.));
  vec2 p = ((cell+.5)/size*2.-1.)*aspect;
  gl_Position = mvp*vec4(p, val*height, 1.);
}`;
const FRAG = `#version 300 es
precision highp float;
in float val; in float inside; in vec3 normal; out vec4 color;
uniform sampler2D cmap;
void main(){
  if (inside < .99) discard;
  vec3 base = texture(cmap, vec2(clamp(val,0.,1.)*255./256.+.5/256., .5)).rgb;
  vec3 n = normalize(normal);
  float d = max(dot(n, normalize(vec3(-.45,.35,.8))), 0.);
  color = vec4(base*(.55+.55*d), 1.);
}`;

export interface Camera { yaw: number; pitch: number; distance: number }

export class SurfaceRenderer {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private fieldTex: WebGLTexture;
  private maskTex: WebGLTexture;
  private mapTex: WebGLTexture;
  private count = 0;
  private grid: Grid | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    this.program = gl.createProgram()!;
    gl.attachShader(this.program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(this.program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(this.program);
    const tex = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.fieldTex = tex();
    this.maskTex = tex();
    this.mapTex = tex();
    gl.enable(gl.DEPTH_TEST);
  }

  setGrid(g: Grid, mask: Uint8Array): void {
    const gl = this.gl;
    this.grid = g;
    const stride = Math.ceil(Math.max(g.nx, g.ny) / 256);
    const xs = Array.from({ length: Math.ceil(g.nx / stride) }, (_, i) => Math.min(g.nx - 1, i * stride));
    const ys = Array.from({ length: Math.ceil(g.ny / stride) }, (_, j) => Math.min(g.ny - 1, j * stride));
    const verts = new Float32Array(xs.length * ys.length * 2);
    ys.forEach((y, j) => xs.forEach((x, i) => { verts.set([x, y], 2 * (j * xs.length + i)); }));
    const idx = new Uint32Array((xs.length - 1) * (ys.length - 1) * 6);
    let q = 0;
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i;
      idx.set([a, a + 1, a + xs.length, a + 1, a + xs.length + 1, a + xs.length], q);
      q += 6;
    }
    this.count = idx.length;
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, g.nx, g.ny, 0, gl.RED, gl.FLOAT, Float32Array.from(mask));
  }

  draw(u: Float32Array, map: ColorMapName, cam: Camera): void {
    const { gl, grid: g } = this;
    if (!g) return;
    const { width, height } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.program);
    const loc = (n: string) => gl.getUniformLocation(this.program, n);
    const bind = (unit: number, t: WebGLTexture, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(loc(name), unit);
    };
    bind(0, this.fieldTex, 'field');
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, g.nx, g.ny, 0, gl.RED, gl.FLOAT, u);
    bind(1, this.maskTex, 'tissue');
    bind(2, this.mapTex, 'cmap');
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(lut(map).buffer));
    const m = Math.max(g.nx, g.ny);
    gl.uniform2f(loc('aspect'), g.nx / m, g.ny / m);
    gl.uniform2f(loc('size'), g.nx, g.ny);
    gl.uniform1f(loc('height'), 0.42);
    gl.uniformMatrix4fv(loc('mvp'), false, viewProjection(cam, width / height));
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
  }

  dispose(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

/** Column-major projection × translate × rotateX(pitch) × rotateZ(yaw). */
function viewProjection(c: Camera, aspect: number): Float32Array {
  const [cy, sy, cp, sp] = [Math.cos(c.yaw), Math.sin(c.yaw), Math.cos(c.pitch), Math.sin(c.pitch)];
  // Rotation rows: spin about z, then tilt about x.
  const R = [
    [cy, -sy, 0, 0],
    [cp * sy, cp * cy, sp, -0.12],
    [-sp * sy, -sp * cy, cp, -c.distance],
  ];
  const f = 2.4 / Math.max(1, 1.05 / aspect);
  const [n, far] = [0.1, 20];
  const P = [
    R[0].map((x) => (f / aspect) * x),
    R[1].map((x) => f * x),
    R[2].map((x, k) => ((far + n) / (n - far)) * x + (k === 3 ? (2 * far * n) / (n - far) : 0)),
    R[2].map((x) => -x),
  ];
  const out = new Float32Array(16);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[k * 4 + r] = P[r][k];
  return out;
}
