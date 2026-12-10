// A minimal, reproducible text PDF. It contains fictional labels only.
export function syntheticPdf(lines: string[], pages = 1) {
  const stream = "BT /F1 16 Tf 40 760 Td " + lines.map((line, index) =>
    (index ? "0 -26 Td " : "") + "(" + line.replace(/[\\()]/g, "\\$&") + ") Tj").join("\n") + " ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [" + Array.from({ length: pages }, (_, i) => (4 + i) + " 0 R").join(" ") + "] /Count " + pages + " >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...Array.from({ length: pages }, () => "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (4 + pages) + " 0 R >>"),
    "<< /Length " + Buffer.byteLength(stream) + " >>\nstream\n" + stream + "\nendstream",
  ];
  let file = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(file));
    file += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  }
  const xref = Buffer.byteLength(file);
  file += "xref\n0 " + offsets.length + "\n0000000000 65535 f \n" + offsets.slice(1).map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  return Buffer.from(file + "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
}

