function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 250);
}

function escapeCsvCell(val: unknown): string {
  let str = val === null || val === undefined ? "" : String(val);
  if (typeof val === "string" && /^\s*[=+@-]/.test(str)) str = "'" + str;
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsvReport(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM for clean Excel/Apple Numbers opening
  const csvContent = "\uFEFF" + lines.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerBlobDownload(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

export function downloadJsonBackup(filename: string, payload: unknown) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  triggerBlobDownload(blob, filename.endsWith(".json") ? filename : `${filename}.json`);
}

/**
 * Pure client-side PDF 1.4 binary generator (no window.open / popups required, works inside iframes & iOS Safari).
 * Produces clean multi-page Letter-size PDFs with Tarasco header, summary metrics, and aligned tables.
 */
function sanitizePdfAscii(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function downloadPdfReport(options: {
  filename: string;
  title: string;
  subtitle?: string;
  metrics?: Array<{ label: string; value: string }>;
  columns: Array<{ header: string; widthChars: number; alignRight?: boolean }>;
  rows: Array<Array<string | number | null | undefined>>;
  footerNote?: string;
}) {
  const pageW = 612;
  const pageH = 792;
  const marginX = 36;
  const pagesOps: string[] = [];

  let ops: string[] = [];
  let y = pageH - 42;

  const startNewPage = (isFirst: boolean) => {
    if (ops.length > 0) {
      pagesOps.push(ops.join("\n"));
    }
    ops = [];
    y = pageH - 42;

    // Top crimson accent bar
    ops.push("0.694 0.071 0.149 rg");
    ops.push(`${marginX} ${y + 18} ${pageW - marginX * 2} 3 re f`);

    // Brand header
    ops.push("0.05 0.05 0.05 rg");
    ops.push(`BT /F2 14 Tf ${marginX} ${y} Td (TARASCO BARBER SHOP) Tj ET`);
    ops.push("0.45 0.45 0.45 rg");
    const genStr = sanitizePdfAscii(`Generated ${new Date().toLocaleDateString("en-US")}`);
    ops.push(`BT /F1 8 Tf ${pageW - marginX - 120} ${y + 2} Td (${genStr}) Tj ET`);
    y -= 20;

    if (isFirst) {
      ops.push("0.05 0.05 0.05 rg");
      ops.push(`BT /F2 16 Tf ${marginX} ${y} Td (${sanitizePdfAscii(options.title)}) Tj ET`);
      y -= 15;
      if (options.subtitle) {
        ops.push("0.35 0.35 0.35 rg");
        ops.push(`BT /F1 9 Tf ${marginX} ${y} Td (${sanitizePdfAscii(options.subtitle)}) Tj ET`);
        y -= 16;
      }

      if (options.metrics && options.metrics.length > 0) {
        y -= 4;
        const perRow = 3;
        const boxW = (pageW - marginX * 2 - 16) / perRow;
        for (let i = 0; i < options.metrics.length; i++) {
          const col = i % perRow;
          const row = Math.floor(i / perRow);
          const bx = marginX + col * (boxW + 8);
          const by = y - row * 34;

          ops.push("0.96 0.96 0.96 rg");
          ops.push(`${bx} ${by - 24} ${boxW} 28 re f`);
          ops.push("0.45 0.45 0.45 rg");
          ops.push(
            `BT /F1 7 Tf ${bx + 6} ${by - 8} Td (${sanitizePdfAscii(
              options.metrics[i].label.toUpperCase()
            )}) Tj ET`
          );
          ops.push("0.08 0.08 0.08 rg");
          ops.push(
            `BT /F2 10 Tf ${bx + 6} ${by - 20} Td (${sanitizePdfAscii(
              options.metrics[i].value
            )}) Tj ET`
          );
        }
        const totalMetricRows = Math.ceil(options.metrics.length / perRow);
        y -= totalMetricRows * 34 + 12;
      }
    }

    // Table column headers
    const totalChars = options.columns.reduce((s, c) => s + c.widthChars, 0) || 1;
    const usableW = pageW - marginX * 2;
    ops.push("0.1 0.1 0.1 rg");
    ops.push(`${marginX} ${y - 14} ${usableW} 18 re f`);
    ops.push("1 1 1 rg");

    let cx = marginX + 4;
    for (const col of options.columns) {
      const colW = (col.widthChars / totalChars) * (usableW - 8);
      const label = sanitizePdfAscii(col.header.slice(0, col.widthChars));
      ops.push(`BT /F2 7.5 Tf ${cx.toFixed(1)} ${y - 8} Td (${label}) Tj ET`);
      cx += colW;
    }
    y -= 24;
  };

  startNewPage(true);

  const totalChars = options.columns.reduce((s, c) => s + c.widthChars, 0) || 1;
  const usableW = pageW - marginX * 2;

  options.rows.forEach((row, rIdx) => {
    if (y < 58) {
      startNewPage(false);
    }

    if (rIdx % 2 === 1) {
      ops.push("0.97 0.97 0.97 rg");
      ops.push(`${marginX} ${y - 4} ${usableW} 14 re f`);
    }

    let cx = marginX + 4;
    options.columns.forEach((col, cIdx) => {
      const colW = (col.widthChars / totalChars) * (usableW - 8);
      const rawCell = row[cIdx] === null || row[cIdx] === undefined ? "-" : String(row[cIdx]);
      const clipped =
        rawCell.length > col.widthChars
          ? `${rawCell.slice(0, Math.max(1, col.widthChars - 2))}..`
          : rawCell;
      const safeCell = sanitizePdfAscii(clipped);
      ops.push("0.12 0.12 0.12 rg");
      ops.push(`BT /F3 7.5 Tf ${cx.toFixed(1)} ${y} Td (${safeCell}) Tj ET`);
      cx += colW;
    });

    y -= 14;
  });

  if (options.footerNote) {
    if (y < 52) startNewPage(false);
    y -= 10;
    ops.push("0.45 0.45 0.45 rg");
    ops.push(`BT /F1 8 Tf ${marginX} ${y} Td (${sanitizePdfAscii(options.footerNote)}) Tj ET`);
  }

  pagesOps.push(ops.join("\n"));

  // Assemble valid PDF 1.4 object graph
  // Objects: 1 Catalog, 2 Pages, 3 Font Helvetica (/F1), 4 Font Helvetica-Bold (/F2), 5 Font Courier (/F3), then per-page [Page, Content]
  const objects: string[] = [];
  const pageCount = pagesOps.length;
  const firstPageObjNum = 6;
  const kidsRefs = Array.from({ length: pageCount }, (_, i) => `${firstPageObjNum + i * 2} 0 R`).join(" ");

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj`);
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj");
  objects.push("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj");

  for (let i = 0; i < pageCount; i++) {
    const pageObjNum = firstPageObjNum + i * 2;
    const contentObjNum = pageObjNum + 1;
    const stream = pagesOps[i];
    objects.push(
      `${pageObjNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObjNum} 0 R >>\nendobj`
    );
    objects.push(
      `${contentObjNum} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`
    );
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + "\n";
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const name = options.filename.endsWith(".pdf") ? options.filename : `${options.filename}.pdf`;
  triggerBlobDownload(blob, name);
}
