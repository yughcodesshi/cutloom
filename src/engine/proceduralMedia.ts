import type { ProceduralVisualId } from '../types/editor';

// Renders high-craft, filmic motion scenes directly to Canvas 2D so the built-in
// demo project and starter clips feel genuinely cinematic without external dependencies.
export function renderProceduralFrame(
  ctx: CanvasRenderingContext2D,
  id: ProceduralVisualId,
  width: number,
  height: number,
  timeSec: number
): void {
  const t = Math.max(0, timeSec);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);

  ctx.save();

  switch (id) {
    case 'golden-horizon': {
      // Deep dusk sky gradient transitioning into warm amber sunset horizon over layered ridges
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#0f1626');
      sky.addColorStop(0.38, '#2b334e');
      sky.addColorStop(0.62, '#a35648');
      sky.addColorStop(0.76, '#e09257');
      sky.addColorStop(1, '#1a1412');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Slow drifting low sun orb
      const sunX = cx + Math.sin(t * 0.22) * width * 0.06;
      const sunY = height * 0.62 - Math.sin(t * 0.16) * height * 0.03;
      const sunGlow = ctx.createRadialGradient(
        sunX,
        sunY,
        minDim * 0.02,
        sunX,
        sunY,
        minDim * 0.45
      );
      sunGlow.addColorStop(0, 'rgba(255, 224, 178, 0.96)');
      sunGlow.addColorStop(0.18, 'rgba(242, 162, 95, 0.55)');
      sunGlow.addColorStop(0.5, 'rgba(214, 96, 62, 0.18)');
      sunGlow.addColorStop(1, 'rgba(214, 96, 62, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, width, height);

      // Crisp solar disc
      ctx.beginPath();
      ctx.arc(sunX, sunY, minDim * 0.085, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe9c6';
      ctx.fill();

      // Parallax atmospheric mist bands
      for (let m = 0; m < 3; m++) {
        const y = height * (0.56 + m * 0.06);
        const shift = ((t * (14 + m * 9)) % (width * 0.6)) - width * 0.3;
        const grad = ctx.createLinearGradient(shift, y, shift + width * 1.4, y);
        grad.addColorStop(0, 'rgba(255, 210, 170, 0)');
        grad.addColorStop(0.5, `rgba(255, 210, 170, ${0.09 - m * 0.02})`);
        grad.addColorStop(1, 'rgba(255, 210, 170, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y - height * 0.04, width, height * 0.08);
      }

      // Layered mountain silhouettes drifting gently
      const layers = [
        { y: 0.66, amp: 0.065, freq: 2.2, speed: 0.12, color: '#3b282b' },
        { y: 0.74, amp: 0.055, freq: 3.1, speed: 0.22, color: '#241a1d' },
        { y: 0.83, amp: 0.04, freq: 4.3, speed: 0.34, color: '#131012' },
      ];
      layers.forEach((layer, idx) => {
        ctx.beginPath();
        ctx.moveTo(0, height);
        const steps = 64;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const ridge =
            Math.sin(u * Math.PI * layer.freq + t * layer.speed + idx * 1.9) *
              0.6 +
            Math.sin(u * Math.PI * (layer.freq * 2.1) - t * layer.speed * 0.6 + idx) *
              0.4;
          const y = height * (layer.y + ridge * layer.amp);
          ctx.lineTo(u * width, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = layer.color;
        ctx.fill();
      });

      // Warm reflection shimmer line
      ctx.fillStyle = 'rgba(255, 215, 165, 0.22)';
      ctx.fillRect(cx - width * 0.16, height * 0.77, width * 0.32, 2);
      break;
    }

    case 'prism-cards': {
      // Studio tabletop architectural light study: layered matte frosted planes & amber light beam
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#10141a');
      bg.addColorStop(0.55, '#19222b');
      bg.addColorStop(1, '#0e1114');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Soft warm diagonal spotlight
      const spotX = width * (0.28 + 0.12 * Math.sin(t * 0.45));
      const spot = ctx.createRadialGradient(
        spotX,
        height * 0.24,
        0,
        spotX,
        height * 0.24,
        minDim * 0.85
      );
      spot.addColorStop(0, 'rgba(244, 152, 92, 0.34)');
      spot.addColorStop(0.42, 'rgba(89, 152, 173, 0.18)');
      spot.addColorStop(1, 'rgba(16, 20, 26, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);

      // Three rotating architectural light frames
      for (let i = 0; i < 4; i++) {
        const phase = t * 0.35 + i * 0.72;
        const cardW = minDim * (0.48 - i * 0.05);
        const cardH = cardW * 1.24;
        const ox = cx + Math.cos(phase) * minDim * 0.14 + (i - 1.5) * minDim * 0.08;
        const oy = cy + Math.sin(phase * 0.8) * minDim * 0.06;

        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate((i - 1.5) * 0.12 + Math.sin(t * 0.4 + i) * 0.06);

        ctx.fillStyle =
          i === 2
            ? 'rgba(239, 91, 58, 0.22)'
            : i % 2 === 0
            ? 'rgba(235, 240, 244, 0.06)'
            : 'rgba(92, 164, 184, 0.12)';
        ctx.strokeStyle =
          i === 2 ? 'rgba(239, 91, 58, 0.55)' : 'rgba(237, 237, 239, 0.18)';
        ctx.lineWidth = Math.max(1.5, minDim * 0.0025);

        roundRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, minDim * 0.025);
        ctx.fill();
        ctx.stroke();

        // Subtle inner horizon bar
        ctx.fillStyle =
          i === 2 ? 'rgba(246, 200, 76, 0.48)' : 'rgba(237, 237, 239, 0.12)';
        ctx.fillRect(-cardW * 0.34, cardH * 0.24, cardW * 0.68, minDim * 0.006);
        ctx.restore();
      }
      break;
    }

    case 'terracotta-grain': {
      // Minimalist warm cinema sun-aperture plate with deep shadows
      const bg = ctx.createRadialGradient(
        cx,
        cy * 0.82,
        minDim * 0.05,
        cx,
        cy,
        minDim * 0.9
      );
      bg.addColorStop(0, '#c85b3a');
      bg.addColorStop(0.36, '#7a3126');
      bg.addColorStop(0.76, '#231312');
      bg.addColorStop(1, '#0e0a0a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Concentric slow-breathing aperture arcs
      const count = 6;
      for (let i = 0; i < count; i++) {
        const radius =
          minDim * (0.14 + i * 0.085 + 0.015 * Math.sin(t * 0.7 - i * 0.6));
        ctx.beginPath();
        ctx.arc(
          cx + Math.cos(t * 0.25 + i) * minDim * 0.02,
          cy + Math.sin(t * 0.2 + i) * minDim * 0.015,
          radius,
          0,
          Math.PI * 2
        );
        ctx.strokeStyle = `rgba(248, 224, 198, ${0.28 - i * 0.036})`;
        ctx.lineWidth = Math.max(1.2, minDim * 0.0022);
        ctx.stroke();
      }

      // Rotating shutter spoke
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.2);
      const bladeW = minDim * 0.44;
      ctx.fillStyle = 'rgba(255, 232, 200, 0.14)';
      ctx.fillRect(-bladeW / 2, -1.5, bladeW, 3);
      ctx.restore();

      // Warm floating dust motes
      for (let d = 0; d < 28; d++) {
        const angle = d * 2.399 + t * 0.08;
        const dist = (0.1 + ((d * 0.19) % 0.45)) * minDim;
        const dx = cx + Math.cos(angle) * dist + Math.sin(t * 0.5 + d) * 18;
        const dy = cy + Math.sin(angle * 0.9) * dist * 0.75 - ((t * 12 + d * 17) % (height * 0.4));
        const r = minDim * (0.002 + (d % 3) * 0.0014);
        ctx.beginPath();
        ctx.arc(dx, ((dy % height) + height) % height, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 226, 190, 0.35)';
        ctx.fill();
      }
      break;
    }

    case 'noir-grid': {
      // Crisp monochrome architectural optical test slate
      ctx.fillStyle = '#121214';
      ctx.fillRect(0, 0, width, height);

      // Moving soft key light across slate
      const lx = width * (0.5 + 0.34 * Math.sin(t * 0.55));
      const ly = height * (0.45 + 0.22 * Math.cos(t * 0.35));
      const key = ctx.createRadialGradient(lx, ly, 0, lx, ly, minDim * 0.7);
      key.addColorStop(0, 'rgba(240, 240, 235, 0.18)');
      key.addColorStop(1, 'rgba(18, 18, 20, 0)');
      ctx.fillStyle = key;
      ctx.fillRect(0, 0, width, height);

      // Precision optical rule lines
      const step = Math.round(minDim / 9);
      ctx.strokeStyle = 'rgba(237, 237, 239, 0.07)';
      ctx.lineWidth = 1;
      const offsetX = ((t * 18) % step);
      for (let x = offsetX; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Rotating crosshair focus ring
      const ringR = minDim * 0.24;
      ctx.strokeStyle = 'rgba(237, 237, 239, 0.48)';
      ctx.lineWidth = Math.max(1.5, minDim * 0.0025);
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ef5b3a';
      ctx.beginPath();
      ctx.arc(cx, cy, ringR * 0.76, t * 0.9, t * 0.9 + Math.PI * 0.55);
      ctx.stroke();

      // Cardinal ticks
      const tickLen = minDim * 0.06;
      ctx.strokeStyle = 'rgba(237, 237, 239, 0.65)';
      ctx.beginPath();
      ctx.moveTo(cx - ringR - tickLen, cy);
      ctx.lineTo(cx - ringR + tickLen * 0.4, cy);
      ctx.moveTo(cx + ringR - tickLen * 0.4, cy);
      ctx.lineTo(cx + ringR + tickLen, cy);
      ctx.moveTo(cx, cy - ringR - tickLen);
      ctx.lineTo(cx, cy - ringR + tickLen * 0.4);
      ctx.moveTo(cx, cy + ringR - tickLen * 0.4);
      ctx.lineTo(cx, cy + ringR + tickLen);
      ctx.stroke();

      // Crisp focus readout
      ctx.fillStyle = 'rgba(237, 237, 239, 0.72)';
      ctx.font = `500 ${Math.max(12, Math.round(minDim * 0.022))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(
        `F2.0  ·  1/48S  ·  ISO ${400 + Math.round(Math.sin(t) * 20) * 10}`,
        cx,
        height * 0.88
      );
      break;
    }

    case 'aurora-studio': {
      // Coastal dusk deep teal & muted peach horizon waves
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, '#0a1920');
      bg.addColorStop(0.5, '#13313d');
      bg.addColorStop(1, '#101417');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const ribbons = [
        { y: 0.36, color: 'rgba(67, 158, 162, 0.35)', amp: 0.08, speed: 0.6 },
        { y: 0.5, color: 'rgba(229, 134, 96, 0.24)', amp: 0.06, speed: 0.42 },
        { y: 0.65, color: 'rgba(54, 118, 130, 0.28)', amp: 0.07, speed: 0.51 },
      ];
      ribbons.forEach((rb, idx) => {
        ctx.beginPath();
        ctx.moveTo(0, height);
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const wave =
            Math.sin(u * Math.PI * 2.4 + t * rb.speed + idx * 1.4) *
              height *
              rb.amp +
            Math.cos(u * Math.PI * 4.2 - t * rb.speed * 0.5) *
              height *
              rb.amp *
              0.35;
          ctx.lineTo(u * width, height * rb.y + wave);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fillStyle = rb.color;
        ctx.fill();
      });

      // Soft horizon vignette highlight
      const glow = ctx.createRadialGradient(
        cx + Math.cos(t * 0.3) * width * 0.14,
        height * 0.48,
        0,
        cx,
        height * 0.48,
        minDim * 0.6
      );
      glow.addColorStop(0, 'rgba(244, 214, 186, 0.16)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      break;
    }

    case 'kinetic-dots': {
      // Rhythmic typographic studio pulse matrix in graphite + signal coral
      ctx.fillStyle = '#141416';
      ctx.fillRect(0, 0, width, height);

      const cols = 13;
      const rows = 7;
      const cellX = width / (cols + 1);
      const cellY = height / (rows + 1);

      for (let r = 1; r <= rows; r++) {
        for (let c = 1; c <= cols; c++) {
          const px = c * cellX;
          const py = r * cellY;
          const dist = Math.hypot(px - cx, py - cy) / minDim;
          const wave = Math.sin(dist * 7 - t * 3.4);
          const scale = 0.25 + 0.75 * Math.max(0, wave);
          const radius = Math.min(cellX, cellY) * 0.22 * scale;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.5, radius), 0, Math.PI * 2);
          ctx.fillStyle =
            wave > 0.72
              ? `rgba(239, 91, 58, ${0.4 + wave * 0.55})`
              : `rgba(237, 237, 239, ${0.12 + scale * 0.42})`;
          ctx.fill();
        }
      }
      break;
    }
  }

  ctx.restore();
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const thumbCache = new Map<ProceduralVisualId, string>();

export function getProceduralThumbnail(id: ProceduralVisualId): string {
  const cached = thumbCache.get(id);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 135;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    renderProceduralFrame(ctx, id, 240, 135, 1.8);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    thumbCache.set(id, dataUrl);
    return dataUrl;
  }
  return '';
}
