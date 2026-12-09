/**
 * Erzeugt für die Testdaten eine Beispiel-PDF, damit man das Beschriften
 * von PDFs ausprobieren kann. Kein echter Inhalt.
 */
export async function samplePdf(fileName: string): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const title = fileName.replace(/\.pdf$/i, "");
  const isPlan = /plan|grundriss|statik|skizze/i.test(fileName);
  const grey = rgb(0.35, 0.35, 0.35);

  if (isPlan) {
    // A3 quer mit einfachem Grundriss
    const page = doc.addPage([1191, 842]);
    page.drawText(title, { x: 50, y: 790, size: 22, font: bold });
    page.drawText("Testplan – kein echter Inhalt", { x: 50, y: 765, size: 12, font, color: grey });
    const line = (x1: number, y1: number, x2: number, y2: number, t = 6) =>
      page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: t, color: rgb(0.15, 0.15, 0.15) });
    // Außenwände
    line(150, 150, 950, 150);
    line(950, 150, 950, 650);
    line(950, 650, 150, 650);
    line(150, 650, 150, 150);
    // Innenwände
    line(550, 150, 550, 430, 4);
    line(550, 520, 550, 650, 4);
    line(150, 400, 420, 400, 4);
    line(700, 400, 950, 400, 4);
    // Fenster
    for (const x of [250, 400, 700, 850]) page.drawRectangle({ x: x - 40, y: 645, width: 80, height: 10, color: rgb(0.6, 0.8, 0.95) });
    page.drawText("Wohnen", { x: 300, y: 520, size: 18, font });
    page.drawText("Küche", { x: 720, y: 520, size: 18, font });
    page.drawText("Bad", { x: 260, y: 270, size: 18, font });
    page.drawText("Terrasse", { x: 720, y: 270, size: 18, font });
    page.drawText("M 1:50", { x: 1050, y: 60, size: 14, font, color: grey });
  } else {
    const page = doc.addPage([595, 842]);
    page.drawText(title, { x: 56, y: 770, size: 18, font: bold, maxWidth: 480 });
    page.drawText("Testdokument – kein echter Inhalt", { x: 56, y: 745, size: 11, font, color: grey });
    let y = 700;
    const lines = [
      "Holzbau Grafeisen GmbH",
      "",
      "Pos. 1   Abbund und Montage Dachstuhl",
      "Pos. 2   Lattung und Konterlattung",
      "Pos. 3   Dachfenster einbauen",
      "Pos. 4   Kleinmaterial und Befestigungsmittel",
      "",
      "Dieses Dokument wurde nur für die Testdaten der App erzeugt.",
    ];
    for (const l of lines) {
      page.drawText(l, { x: 56, y, size: 12, font });
      y -= 22;
    }
    page.drawRectangle({ x: 56, y: 420, width: 483, height: 0.8, color: grey });
  }
  const bytes = await doc.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}
