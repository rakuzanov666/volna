import React, { useEffect, useRef, useState } from 'react';

const VERT_SRC = `
  attribute vec2 a_position;
  attribute vec2 a_texCoord;
  varying vec2 v_texCoord;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
    v_texCoord = a_texCoord;
  }
`;

const BLUR_FRAG = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform vec2 u_resolution;
  uniform float u_offset;
  varying vec2 v_texCoord;
  void main() {
    highp vec2 texelSize = 1.0 / u_resolution;
    highp vec4 color = vec4(0.0);
    color += texture2D(u_texture, v_texCoord + vec2(-u_offset, -u_offset) * texelSize);
    color += texture2D(u_texture, v_texCoord + vec2(u_offset, -u_offset) * texelSize);
    color += texture2D(u_texture, v_texCoord + vec2(-u_offset, u_offset) * texelSize);
    color += texture2D(u_texture, v_texCoord + vec2(u_offset, u_offset) * texelSize);
    gl_FragColor = color * 0.25;
  }
`;

const BLEND_FRAG = `
  precision highp float;
  uniform sampler2D u_texture1;
  uniform sampler2D u_texture2;
  uniform float u_blend;
  varying vec2 v_texCoord;
  void main() {
    gl_FragColor = mix(texture2D(u_texture1, v_texCoord), texture2D(u_texture2, v_texCoord), u_blend);
  }
`;

const WARP_FRAG = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform float u_time;
  uniform float u_intensity;
  varying vec2 v_texCoord;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
    vec2 uv = v_texCoord;
    float t = u_time * 0.05;
    vec2 center = uv - 0.5;
    float centerWeight = 1.0 - smoothstep(0.0, 0.7, length(center));
    float n1 = snoise(uv * 0.35 + vec2(t, t * 0.7));
    float n2 = snoise(uv * 0.35 + vec2(-t * 0.8, t * 0.5) + vec2(50.0, 50.0));
    float n3 = snoise(uv * 0.9 + vec2(t * 1.2, -t) + vec2(100.0, 0.0));
    float n4 = snoise(uv * 0.9 + vec2(-t, t * 1.1) + vec2(0.0, 100.0));
    vec2 warp = vec2(n1 * 0.65 + n3 * 0.35, n2 * 0.65 + n4 * 0.35) * centerWeight;
    vec2 warpedUV = clamp(uv + warp * u_intensity, 0.0, 1.0);
    gl_FragColor = texture2D(u_texture, warpedUV);
  }
`;

const OUT_FRAG = `
  precision highp float;
  uniform sampler2D u_texture;
  uniform float u_saturation;
  uniform float u_dithering;
  uniform float u_time;
  uniform vec2 u_resolution;
  varying vec2 v_texCoord;

  highp float hash(highp vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec4 color = texture2D(u_texture, v_texCoord);
    vec2 center = v_texCoord - 0.5;
    float vignette = 1.0 - dot(center, center) * 0.3;
    color.rgb *= vignette;
    float gray = dot(color.rgb, vec3(0.299, 0.587, 0.114));
    color.rgb = mix(vec3(gray), color.rgb, u_saturation);
    highp vec2 pixelPos = floor(v_texCoord * u_resolution);
    highp float noise = hash(vec3(pixelPos, floor(u_time * 60.0)));
    color.rgb += (noise - 0.5) * u_dithering;
    gl_FragColor = color;
  }
`;

interface FBO {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

class KawarpGL {
  private gl: WebGLRenderingContext;
  private blurProg: WebGLProgram;
  private blendProg: WebGLProgram;
  private warpProg: WebGLProgram;
  private outProg: WebGLProgram;
  private posBuf: WebGLBuffer;
  private uvBuf: WebGLBuffer;
  private srcTex: WebGLTexture;
  private blur1: FBO;
  private blur2: FBO;
  private curAlbum: FBO;
  private nextAlbum: FBO;
  private warpFbo: FBO;
  private hasImage = false;
  private transitioning = false;
  private transStart = 0;
  private accumTime = 0;
  private lastTs = performance.now();
  private speed = 1;
  public targetSpeed = 1;
  public disposed = false;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;

    this.blurProg = this.mkProg(VERT_SRC, BLUR_FRAG);
    this.blendProg = this.mkProg(VERT_SRC, BLEND_FRAG);
    this.warpProg = this.mkProg(VERT_SRC, WARP_FRAG);
    this.outProg = this.mkProg(VERT_SRC, OUT_FRAG);

    this.posBuf = this.mkBuf(new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]));
    this.uvBuf = this.mkBuf(new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]));
    this.srcTex = this.mkTex();
    this.blur1 = this.mkFbo(128, 128);
    this.blur2 = this.mkFbo(128, 128);
    this.curAlbum = this.mkFbo(128, 128);
    this.nextAlbum = this.mkFbo(128, 128);
    this.warpFbo = this.mkFbo(320, 180);
  }

  private mkShader(type: number, src: string): WebGLShader {
    const s = this.gl.createShader(type)!;
    this.gl.shaderSource(s, src);
    this.gl.compileShader(s);
    if (!this.gl.getShaderParameter(s, this.gl.COMPILE_STATUS)) {
      const info = this.gl.getShaderInfoLog(s);
      this.gl.deleteShader(s);
      throw new Error(info || 'shader err');
    }
    return s;
  }

  private mkProg(vs: string, fs: string): WebGLProgram {
    const p = this.gl.createProgram()!;
    const v = this.mkShader(this.gl.VERTEX_SHADER, vs);
    const f = this.mkShader(this.gl.FRAGMENT_SHADER, fs);
    this.gl.attachShader(p, v);
    this.gl.attachShader(p, f);
    this.gl.linkProgram(p);
    this.gl.deleteShader(v);
    this.gl.deleteShader(f);
    return p;
  }

  private mkBuf(arr: Float32Array): WebGLBuffer {
    const b = this.gl.createBuffer()!;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, b);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, arr, this.gl.STATIC_DRAW);
    return b;
  }

  private mkTex(): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  private mkFbo(w: number, h: number): FBO {
    const gl = this.gl;
    const tex = this.mkTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  private bindQuad(prog: WebGLProgram) {
    const gl = this.gl;
    const pLoc = gl.getAttribLocation(prog, 'a_position');
    const tLoc = gl.getAttribLocation(prog, 'a_texCoord');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuf);
    gl.enableVertexAttribArray(pLoc);
    gl.vertexAttribPointer(pLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuf);
    gl.enableVertexAttribArray(tLoc);
    gl.vertexAttribPointer(tLoc, 2, gl.FLOAT, false, 0, 0);
  }

  async loadImage(url: string) {
    if (!url || this.disposed) return;
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    if (this.disposed) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    if (!this.hasImage) {
      this.blurInto(this.nextAlbum);
      this.blurInto(this.curAlbum);
      this.hasImage = true;
      this.transitioning = false;
    } else {
      const tmp = this.curAlbum;
      this.curAlbum = this.nextAlbum;
      this.nextAlbum = tmp;
      this.blurInto(this.nextAlbum);
      this.transitioning = true;
      this.transStart = performance.now();
    }
  }

  private blurInto(dest: FBO) {
    const gl = this.gl;
    gl.useProgram(this.blurProg);
    this.bindQuad(this.blurProg);
    gl.uniform2f(gl.getUniformLocation(this.blurProg, 'u_resolution'), 128, 128);
    gl.uniform1i(gl.getUniformLocation(this.blurProg, 'u_texture'), 0);

    let readTex = this.srcTex;
    let a = this.blur1;
    let b = this.blur2;
    for (let pass = 0; pass < 8; pass++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fb);
      gl.viewport(0, 0, 128, 128);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, readTex);
      gl.uniform1f(gl.getUniformLocation(this.blurProg, 'u_offset'), pass + 0.5);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      readTex = a.tex;
      const swap = a;
      a = b;
      b = swap;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, dest.fb);
    gl.viewport(0, 0, 128, 128);
    gl.bindTexture(gl.TEXTURE_2D, readTex);
    gl.uniform1f(gl.getUniformLocation(this.blurProg, 'u_offset'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  step(now: number) {
    if (this.disposed || !this.hasImage) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTs) / 1000));
    this.lastTs = now;
    this.speed += (this.targetSpeed - this.speed) * 0.05;
    this.accumTime += dt * this.speed;

    const gl = this.gl;
    const w = Math.max(1, this.canvas.width);
    const h = Math.max(1, this.canvas.height);
    if (this.warpFbo.w !== w || this.warpFbo.h !== h) {
      gl.deleteFramebuffer(this.warpFbo.fb);
      gl.deleteTexture(this.warpFbo.tex);
      this.warpFbo = this.mkFbo(w, h);
    }

    let baseTex = this.nextAlbum.tex;
    if (this.transitioning) {
      const p = Math.min(1, (now - this.transStart) / 900);
      if (p >= 1) {
        this.transitioning = false;
      } else {
        gl.useProgram(this.blendProg);
        this.bindQuad(this.blendProg);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.blur1.fb);
        gl.viewport(0, 0, 128, 128);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.curAlbum.tex);
        gl.uniform1i(gl.getUniformLocation(this.blendProg, 'u_texture1'), 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.nextAlbum.tex);
        gl.uniform1i(gl.getUniformLocation(this.blendProg, 'u_texture2'), 1);
        gl.uniform1f(
          gl.getUniformLocation(this.blendProg, 'u_blend'),
          0.5 - 0.5 * Math.cos(p * Math.PI)
        );
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        baseTex = this.blur1.tex;
      }
    }

    gl.useProgram(this.warpProg);
    this.bindQuad(this.warpProg);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.warpFbo.fb);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, baseTex);
    gl.uniform1i(gl.getUniformLocation(this.warpProg, 'u_texture'), 0);
    gl.uniform1f(gl.getUniformLocation(this.warpProg, 'u_time'), this.accumTime);
    gl.uniform1f(gl.getUniformLocation(this.warpProg, 'u_intensity'), 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.useProgram(this.outProg);
    this.bindQuad(this.outProg);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.warpFbo.tex);
    gl.uniform1i(gl.getUniformLocation(this.outProg, 'u_texture'), 0);
    gl.uniform1f(gl.getUniformLocation(this.outProg, 'u_saturation'), 1.5);
    gl.uniform1f(gl.getUniformLocation(this.outProg, 'u_dithering'), 0.008);
    gl.uniform1f(gl.getUniformLocation(this.outProg, 'u_time'), this.accumTime);
    gl.uniform2f(gl.getUniformLocation(this.outProg, 'u_resolution'), w, h);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    this.disposed = true;
  }
}

interface KawarpCanvasProps {
  coverUrl: string;
  isPlaying: boolean;
}

export const KawarpCanvas: React.FC<KawarpCanvasProps> = ({ coverUrl, isPlaying }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<KawarpGL | null>(null);
  const [fallback, setFallback] = useState<boolean>(false);
  const [imageReady, setImageReady] = useState<boolean>(false);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;

    const resize = () => {
      // Render fluid warp at clean 0.45x resolution — silky smooth & virtually 0 GPU load!
      cv.width = Math.max(240, Math.round(window.innerWidth * 0.45));
      cv.height = Math.max(160, Math.round(window.innerHeight * 0.45));
    };
    resize();
    window.addEventListener('resize', resize);

    let engine: KawarpGL;
    try {
      engine = new KawarpGL(cv);
      engineRef.current = engine;
    } catch {
      setFallback(true);
      window.removeEventListener('resize', resize);
      return;
    }

    let raf = 0;
    const loop = (now: number) => {
      engine.step(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!coverUrl) {
      setImageReady(false);
      setFallback(true);
      return;
    }
    if (engineRef.current) {
      setImageReady(false);
      engineRef.current
        .loadImage(coverUrl)
        .then(() => {
          setFallback(false);
          setImageReady(true);
        })
        .catch(() => {
          setImageReady(false);
          setFallback(true);
        });
    }
  }, [coverUrl]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.targetSpeed = isPlaying ? 1.0 : 0.12;
    }
  }, [isPlaying]);

  return (
    <>
      <div
        className="spicy-dynamic-bg fallback"
        style={{
          backgroundImage: coverUrl ? `url("${coverUrl}")` : undefined,
          backgroundColor: 'transparent',
          backgroundBlendMode: 'normal',
          opacity: fallback || !imageReady ? 1 : 0,
          transition: 'opacity 0.55s ease',
        }}
      />
      <div
        className="spicy-oklch-backdrop"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(circle at 28% 30%, oklch(0.36 0.15 var(--h, 275) / 0.85), transparent 65%), radial-gradient(circle at 75% 70%, oklch(0.24 0.12 calc(var(--h, 275) + 45) / 0.85), #0a0910)',
          opacity: fallback || !imageReady ? (coverUrl ? 0.52 : 1) : 0,
          transition: 'opacity 0.55s ease',
        }}
      />
      {!fallback && (
        <canvas
          ref={canvasRef}
          className="spicy-dynamic-bg"
          style={{
            opacity: imageReady ? 1 : 0,
            transition: 'opacity 0.55s ease',
          }}
        />
      )}
    </>
  );
};
