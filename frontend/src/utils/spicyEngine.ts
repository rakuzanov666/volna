/**
 * Exact 1:1 port of SP Lyrics (SpicyRenderer) NaturalCubicSpline,
 * Second-Order Damped Spring, and Spline Keyframe Curves.
 */

export class NaturalCubicSpline {
  private readonly xs: number[];
  private readonly ys: number[];
  private readonly ks: Float64Array;

  constructor(points: Array<[number, number]>) {
    this.xs = points.map((p) => p[0]);
    this.ys = points.map((p) => p[1]);
    this.ks = this.getNaturalKs(new Float64Array(this.xs.length));
  }

  private getNaturalKs(ks: Float64Array): Float64Array {
    const n = this.xs.length - 1;
    const A: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(n + 2).fill(0));

    for (let i = 1; i < n; i++) {
      const dxPrev = this.xs[i] - this.xs[i - 1];
      const dxNext = this.xs[i + 1] - this.xs[i];
      A[i][i - 1] = 1 / dxPrev;
      A[i][i] = 2 * (1 / dxPrev + 1 / dxNext);
      A[i][i + 1] = 1 / dxNext;
      A[i][n + 1] =
        3 *
        ((this.ys[i] - this.ys[i - 1]) / (dxPrev * dxPrev) +
          (this.ys[i + 1] - this.ys[i]) / (dxNext * dxNext));
    }

    const dx0 = this.xs[1] - this.xs[0];
    A[0][0] = 2 / dx0;
    A[0][1] = 1 / dx0;
    A[0][n + 1] = (3 * (this.ys[1] - this.ys[0])) / (dx0 * dx0);

    const dxN = this.xs[n] - this.xs[n - 1];
    A[n][n - 1] = 1 / dxN;
    A[n][n] = 2 / dxN;
    A[n][n + 1] = (3 * (this.ys[n] - this.ys[n - 1])) / (dxN * dxN);

    return this.solve(A, ks);
  }

  private solve(A: number[][], x: Float64Array): Float64Array {
    const m = A.length;
    let h = 0;
    let k = 0;
    while (h < m && k <= m) {
      let iMax = 0;
      let maxVal = -Infinity;
      for (let i = h; i < m; i++) {
        const v = Math.abs(A[i][k]);
        if (v > maxVal) {
          iMax = i;
          maxVal = v;
        }
      }
      if (A[iMax][k] === 0) {
        k++;
      } else {
        const tmp = A[h];
        A[h] = A[iMax];
        A[iMax] = tmp;
        for (let i = h + 1; i < m; i++) {
          const f = A[i][k] / A[h][k];
          A[i][k] = 0;
          for (let j = k + 1; j <= m; j++) {
            A[i][j] -= A[h][j] * f;
          }
        }
        h++;
        k++;
      }
    }
    for (let i = m - 1; i >= 0; i--) {
      let v = 0;
      if (A[i][i]) v = A[i][m] / A[i][i];
      x[i] = v;
      for (let j = i - 1; j >= 0; j--) {
        A[j][m] -= A[j][i] * v;
        A[j][i] = 0;
      }
    }
    return x;
  }

  private getIndexBefore(target: number): number {
    let low = 0;
    let high = this.xs.length;
    let mid = 0;
    while (low < high) {
      mid = Math.floor((low + high) / 2);
      if (this.xs[mid] < target && mid !== low) low = mid;
      else if (this.xs[mid] >= target && mid !== high) high = mid;
      else high = low;
    }
    return low + 1;
  }

  public at(xRaw: number): number {
    const x = Math.max(this.xs[0], Math.min(this.xs[this.xs.length - 1], xRaw));
    const i = Math.min(this.xs.length - 1, Math.max(1, this.getIndexBefore(x)));
    const dx = this.xs[i] - this.xs[i - 1];
    const t = (x - this.xs[i - 1]) / dx;
    const a = this.ks[i - 1] * dx - (this.ys[i] - this.ys[i - 1]);
    const b = -this.ks[i] * dx + (this.ys[i] - this.ys[i - 1]);
    return (1 - t) * this.ys[i - 1] + t * this.ys[i] + t * (1 - t) * (a * (1 - t) + b * t);
  }
}

export class SpicySpring {
  public p: number;
  public v = 0;
  public g: number;

  constructor(initial: number, private readonly f: number, private readonly d: number) {
    this.p = initial;
    this.g = initial;
  }

  public setImmediate(val: number): void {
    this.p = val;
    this.g = val;
    this.v = 0;
  }

  public step(dt: number, goal: number): number {
    this.g = goal;
    if (dt <= 0) return this.p;
    if (Math.abs(this.p - goal) < 1e-4 && Math.abs(this.v) < 1e-4) {
      this.p = goal;
      this.v = 0;
      return this.p;
    }
    const stepDt = Math.min(0.05, dt);
    const w = this.f * 2 * Math.PI;
    const d = this.d;
    const x = this.p - this.g;

    if (d < 1) {
      const e = Math.exp(-d * w * stepDt);
      const s = Math.sqrt(1 - d * d);
      const c = Math.cos(stepDt * w * s);
      const sn = Math.sin(stepDt * w * s);
      const u = s > 1e-5 ? sn / s : stepDt * w;
      const dv = w * s > 1e-5 ? sn / (w * s) : stepDt;
      this.p = (x * (c + u * d) + this.v * dv) * e + this.g;
      this.v = (this.v * (c - u * d) - u * w * x) * e;
    } else {
      const e = Math.exp(-w * stepDt);
      const o = stepDt * e;
      this.p = x * (e + o * w) + this.v * o + this.g;
      this.v = this.v * (e - o * w) - x * o * w * w;
    }
    return this.p;
  }
}

// Exact SP Lyrics (SpicyRenderer) spline curves
export const WordScaleSpline = new NaturalCubicSpline([
  [0, 0.95],
  [0.7, 1.0505],
  [1, 1.0],
]);

export const LetterScaleSpline = new NaturalCubicSpline([
  [0, 0.95],
  [0.7, 1.175],
  [1, 1.0],
]);

export const WordYOffsetSpline = new NaturalCubicSpline([
  [0, 0.01],
  [0.9, -0.016667],
  [1, 0],
]);

export const LetterYOffsetSpline = new NaturalCubicSpline([
  [0, 0.01],
  [0.82, -0.036],
  [1, -0.012],
]);

export const GlowSpline = new NaturalCubicSpline([
  [0, 0],
  [0.15, 1],
  [0.6, 1],
  [1, 0],
]);

export const DotScaleSpline = new NaturalCubicSpline([
  [0, 0.75],
  [0.7, 1.05],
  [1, 1.0],
]);

export const DotYOffsetSpline = new NaturalCubicSpline([
  [0, 0],
  [0.9, -0.12],
  [1, 0],
]);

export const DotOpacitySpline = new NaturalCubicSpline([
  [0, 0.35],
  [0.6, 1.0],
  [1, 1.0],
]);

export const SP_WORD_PARAMS = {
  scaleF: 0.78,
  scaleD: 0.72,
  yF: 1.22,
  yD: 0.56,
  glowF: 0.96,
  glowD: 0.68,
} as const;

export const SP_LETTER_PARAMS = {
  scaleF: 0.64,
  scaleD: 0.70,
  yF: 1.08,
  yD: 0.55,
  glowF: 0.85,
  glowD: 0.64,
} as const;

export const sinEaseOut = (t: number): number => Math.sin(Math.max(0, Math.min(1, t)) * (Math.PI / 2));
