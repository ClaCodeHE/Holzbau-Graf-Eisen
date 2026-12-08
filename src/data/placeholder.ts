/** Erzeugt bunte Platzhalter-"Fotos" für die Testdaten (keine echten Bilder im Repository). */
export function placeholderPhoto(seed: number, caption: string): string {
  const hue = (seed * 47) % 360;
  const sky = `hsl(${hue}, 60%, 78%)`;
  const ground = `hsl(${(hue + 30) % 360}, 35%, 45%)`;
  const wood = `hsl(28, 55%, ${40 + (seed % 3) * 8}%)`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
<rect width="400" height="300" fill="${sky}"/>
<circle cx="${60 + (seed * 37) % 280}" cy="60" r="28" fill="#fff6" />
<rect y="210" width="400" height="90" fill="${ground}"/>
<path d="M90 210V130l110-70 110 70v80" fill="none" stroke="${wood}" stroke-width="12" stroke-linejoin="round"/>
<path d="M90 130h220M140 210v-80M200 210V60M260 210v-80M140 170h120" stroke="${wood}" stroke-width="8"/>
<text x="200" y="270" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">${caption}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
