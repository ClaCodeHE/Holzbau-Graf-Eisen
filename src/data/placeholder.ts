/**
 * Erzeugt bunte Platzhalter-"Fotos" für die Testdaten (keine echten Bilder im Repository).
 * Das kleine Vorschaubild ist ein SVG. Zum Bearbeiten wird dasselbe Motiv als
 * richtiges JPG gezeichnet, damit es sich wie ein Handyfoto verhält.
 */

const HOUSE = "M90 210V130l110-70 110 70v80";
const BEAMS = "M90 130h220M140 210v-80M200 210V60M260 210v-80M140 170h120";

function colors(seed: number) {
  const hue = (seed * 47) % 360;
  return {
    sky: `hsl(${hue}, 60%, 78%)`,
    ground: `hsl(${(hue + 30) % 360}, 35%, 45%)`,
    wood: `hsl(28, 55%, ${40 + (seed % 3) * 8}%)`,
    sunX: 60 + ((seed * 37) % 280),
  };
}

export function placeholderPhoto(seed: number, caption: string): string {
  const c = colors(seed);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<rect width="400" height="300" fill="${c.sky}"/>
<circle cx="${c.sunX}" cy="60" r="28" fill="#fff6" />
<rect y="210" width="400" height="90" fill="${c.ground}"/>
<path d="${HOUSE}" fill="none" stroke="${c.wood}" stroke-width="12" stroke-linejoin="round"/>
<path d="${BEAMS}" stroke="${c.wood}" stroke-width="8"/>
<text x="200" y="270" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">${caption}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Dasselbe Motiv als JPG in Fotogröße (1600 × 1200). */
export function placeholderPhotoBlob(seed: number, caption: string): Promise<Blob> {
  const c = colors(seed);
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(4, 4);
  ctx.fillStyle = c.sky;
  ctx.fillRect(0, 0, 400, 300);
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.beginPath();
  ctx.arc(c.sunX, 60, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.ground;
  ctx.fillRect(0, 210, 400, 90);
  ctx.strokeStyle = c.wood;
  ctx.lineJoin = "round";
  ctx.lineWidth = 12;
  ctx.stroke(new Path2D(HOUSE));
  ctx.lineWidth = 8;
  ctx.stroke(new Path2D(BEAMS));
  ctx.fillStyle = "#fff";
  ctx.font = "22px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(caption, 200, 270);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Bild konnte nicht erzeugt werden."))), "image/jpeg", 0.9),
  );
}
