// Embed the rendered card as a single JPEG on a matching landscape page.
// Only the preview pixels are exported. Offsets in the xref table are byte offsets.
export function cardPdf(canvas) {
  const {width, height} = canvas;
  const jpeg = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.96).split(',')[1]), c => c.charCodeAt(0));
  const parts = [];
  const offsets = [0];
  const encoder = new TextEncoder();
  let length = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    parts.push(bytes);
    length += bytes.length;
  }
  function object(body, stream) {
    const id = offsets.length;
    offsets.push(length);
    append(`${id} 0 obj\n<< ${body}`);
    if (stream) {
      append(` /Length ${stream.length} >>\nstream\n`);
      append(stream);
      append('\nendstream');
    } else append(' >>');
    append('\nendobj\n');
  }
  append('%PDF-1.4\n%âãÏÓ\n');
  object('/Type /Catalog /Pages 2 0 R');
  object('/Type /Pages /Kids [3 0 R] /Count 1');
  object('/Type /Page /Parent 2 0 R /MediaBox [0 0 800 450] /Resources << /XObject << /Card 4 0 R >> >> /Contents 5 0 R');
  object(`/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, jpeg);
  object('', encoder.encode('q 800 0 0 450 0 0 cm /Card Do Q'));
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(String(offset).padStart(10,'0') + ' 00000 n \n');
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, {type:'application/pdf'});
}
