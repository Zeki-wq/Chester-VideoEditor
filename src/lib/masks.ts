// Kurgu Pro — Şekil Maskeleme (Circle, Rect, Linear, Split, Star) + Kenar Yumuşatma (Feather)

export type MaskShape = 'none' | 'circle' | 'rectangle' | 'linear' | 'split' | 'star';

export interface MaskConfig {
  shape: MaskShape;
  x: number;           // 0..1 normalize merkez X
  y: number;           // 0..1 normalize merkez Y
  width: number;       // 0..1 normalize genişlik
  height: number;      // 0..1 normalize yükseklik
  rotation: number;    // derece
  feather: number;     // piksel yumuşatma (0..60)
  cornerRadius: number;// 0..100 px
  invert: boolean;
}

export const DEFAULT_MASK: MaskConfig = {
  shape: 'none',
  x: 0.5,
  y: 0.5,
  width: 0.6,
  height: 0.6,
  rotation: 0,
  feather: 0,
  cornerRadius: 16,
  invert: false,
};

function traceMaskPath(ctx: CanvasRenderingContext2D, mask: MaskConfig, w: number, h: number): void {
  const cx = mask.x * w;
  const cy = mask.y * h;
  const mw = mask.width * w;
  const mh = mask.height * h;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((mask.rotation * Math.PI) / 180);
  ctx.beginPath();

  switch (mask.shape) {
    case 'circle':
      ctx.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2);
      break;
    case 'rectangle':
      ctx.roundRect(-mw / 2, -mh / 2, mw, mh, mask.cornerRadius);
      break;
    case 'linear':
      ctx.rect(-w * 2, -h * 2, w * 4, h * 2);
      break;
    case 'split':
      ctx.rect(-w * 2, -mh / 2, w * 4, mh);
      break;
    case 'star': {
      const spikes = 5;
      const outerR = Math.min(mw, mh) / 2;
      const innerR = outerR * 0.45;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'none':
      break;
  }
  ctx.restore();
}

/**
 * Kaynak tuvali seçili maskeye göre kırparak hedef Canvas 2D bağlamına çizer.
 */
export function applyMaskToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  mask: MaskConfig,
  w: number,
  h: number
): void {
  if (!mask || mask.shape === 'none') {
    ctx.drawImage(source, 0, 0, w, h);
    return;
  }

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) {
    ctx.drawImage(source, 0, 0, w, h);
    return;
  }

  octx.drawImage(source, 0, 0, w, h);
  octx.globalCompositeOperation = mask.invert ? 'destination-out' : 'destination-in';
  if (mask.feather > 0) {
    octx.filter = `blur(${mask.feather}px)`;
  }
  traceMaskPath(octx, mask, w, h);
  octx.fillStyle = '#ffffff';
  octx.fill();
  octx.filter = 'none';

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(off, 0, 0, w, h);
}
