/**
 * Perceptual OKLab / OKLCH cover hue & chroma extractor
 * Matches the exact MD3 OKLCH tonal system (--h, --c)
 */

export interface HueChroma {
  h: number;
  c: number;
}

function rgbToOklch(r: number, g: number, b: number): { L: number; h: number; c: number } {
  const lin = (v: number) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    L,
    h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360,
    c: Math.hypot(a, bb),
  };
}

export function setDocumentHueChroma(h: number, c: number = 1): void {
  const st = document.documentElement.style;
  st.setProperty('--h', String(Math.round(h)));
  st.setProperty('--c', c.toFixed(3));
}

const coverHueCache = new Map<string, HueChroma>();

export async function extractOklchFromCover(
  coverUrl: string,
  fallbackHue: number = 295
): Promise<HueChroma> {
  if (!coverUrl) {
    return { h: fallbackHue, c: 1 };
  }
  const cached = coverHueCache.get(coverUrl);
  if (cached) return cached;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = 32;
        cv.height = 32;
        const x = cv.getContext('2d', { willReadFrequently: true });
        if (!x) {
          resolve({ h: fallbackHue, c: 1 });
          return;
        }
        x.drawImage(img, 0, 0, 32, 32);
        const px = x.getImageData(0, 0, 32, 32).data;
        const NUM_BINS = 24;
        const bins = new Array<number>(NUM_BINS).fill(0);
        const binSin = new Array<number>(NUM_BINS).fill(0);
        const binCos = new Array<number>(NUM_BINS).fill(0);
        let tot = 0;
        let colorfulCount = 0;
        let colorfulChromaSum = 0;
        const totalPixels = 32 * 32;

        for (let i = 0; i < px.length; i += 4) {
          const { L, h, c } = rgbToOklch(px[i], px[i + 1], px[i + 2]);
          tot += c;
          // Ignore near-black, near-white, and warm/cool gray JPEG noise
          if (c >= 0.045 && L > 0.07 && L < 0.96) {
            colorfulCount++;
            colorfulChromaSum += c;
            const bIdx = Math.floor(h / (360 / NUM_BINS)) % NUM_BINS;
            const w = c * c;
            const rad = (h * Math.PI) / 180;
            bins[bIdx] += w;
            binSin[bIdx] += Math.sin(rad) * w;
            binCos[bIdx] += Math.cos(rad) * w;
          }
        }

        const avg = tot / totalPixels;
        const colorfulRatio = colorfulCount / totalPixels;
        let res: HueChroma;
        if (colorfulRatio < 0.06 || avg < 0.032) {
          // Grayscale / B&W / near-monochrome cover -> pure neutral monochrome palette
          res = { h: fallbackHue, c: 0 };
        } else {
          const bestBin = bins.indexOf(Math.max(...bins));
          const prevBin = (bestBin - 1 + NUM_BINS) % NUM_BINS;
          const nextBin = (bestBin + 1) % NUM_BINS;
          const sSum = binSin[prevBin] + binSin[bestBin] + binSin[nextBin];
          const cSum = binCos[prevBin] + binCos[bestBin] + binCos[nextBin];
          const exactHue = ((Math.atan2(sSum, cSum) * 180) / Math.PI + 360) % 360;
          const colorfulAvg = colorfulChromaSum / colorfulCount;
          res = {
            h: exactHue,
            c: Math.min(1, Math.max(0.28, (colorfulAvg - 0.035) / 0.11)),
          };
        }
        coverHueCache.set(coverUrl, res);
        resolve(res);
      } catch {
        resolve({ h: fallbackHue, c: 1 });
      }
    };
    img.onerror = () => resolve({ h: fallbackHue, c: 1 });
    img.src = coverUrl;
  });
}

export function triggerHeartBurst(btn: HTMLElement | null): void {
  if (!btn) return;
  btn.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.32)' }, { transform: 'scale(1)' }],
    { duration: 320, easing: 'ease-out' }
  );
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = btn.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const heartPath =
    'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
  for (let i = 0; i < 10; i++) {
    const sz = 10 + Math.random() * 14;
    const el = document.createElement('span');
    el.innerHTML = `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="currentColor"><path d="${heartPath}"/></svg>`;
    Object.assign(el.style, {
      position: 'fixed',
      left: `${cx - sz / 2}px`,
      top: `${cy - sz / 2}px`,
      color: 'var(--pri)',
      pointerEvents: 'none',
      zIndex: '120',
    });
    document.body.append(el);
    const dx = (Math.random() - 0.5) * 130;
    const dy = -(50 + Math.random() * 90);
    const rot = (Math.random() - 0.5) * 80;
    el.animate(
      [
        { transform: 'translate(0,0) scale(.4) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) scale(1.1) rotate(${rot}deg)`, opacity: 0 },
      ],
      {
        duration: 800 + Math.random() * 600,
        easing: 'cubic-bezier(.2,.7,.3,1)',
        fill: 'forwards',
      }
    ).onfinish = () => el.remove();
  }
}
