// Zero-dependency styled multi-page PDF 1.4 generator for BCP BSIT Study Reviewers

function escapePdfText(str) {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function wrapText(text, maxChars = 84) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a clean, multi-page styled PDF reviewer.
 * @param {object} doc
 * @param {string} doc.title
 * @param {string} doc.courseCode
 * @param {string} doc.subjectName
 * @param {number} doc.yearLevel
 * @param {number} doc.semester
 * @param {string} doc.resourceType
 * @param {string} doc.authorLine
 * @param {string} doc.overview
 * @param {Array<{heading: string, points: string[]}>} doc.sections
 * @param {{title: string, lines: string[]}} [doc.codeBlock]
 * @param {Array<{q: string, a: string}>} [doc.quiz]
 */
function generateReviewerPdf(doc) {
  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN_X = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;
  const BOTTOM_Y = 58;

  const pages = [];
  let ops = [];
  let y = PAGE_H;

  function startNewPage(isFirst = false) {
    if (ops.length > 0) {
      pages.push(ops);
    }
    ops = [];
    if (isFirst) {
      // Branded EduShare Deep Navy Header Banner + Orange Accent Bar
      ops.push('0.059 0.169 0.357 rg'); // #0F2B5B
      ops.push(`0 ${PAGE_H - 106} ${PAGE_W} 106 re f`);
      ops.push('0.961 0.620 0.043 rg'); // #F59E0B warm orange accent stripe
      ops.push(`0 ${PAGE_H - 110} ${PAGE_W} 4 re f`);

      // Top Tagline (Vibrant Cyan)
      ops.push('0.490 0.827 0.988 rg');
      ops.push('BT /F2 9 Tf 48 764 Td (EDUSHARE  |  BESTLINK COLLEGE OF THE PHILIPPINES  -  BSIT LEARNING REPOSITORY) Tj ET');

      // Title (wrapped max 2 lines)
      const titleLines = wrapText(doc.title, 54).slice(0, 2);
      ops.push('1 1 1 rg');
      titleLines.forEach((line, idx) => {
        ops.push(`BT /F2 16 Tf 48 ${740 - idx * 20} Td (${escapePdfText(line)}) Tj ET`);
      });

      // Course Meta Pill Bar
      ops.push('0.945 0.961 0.976 rg'); // slate-100
      ops.push(`${MARGIN_X} ${PAGE_H - 144} ${CONTENT_W} 28 re f`);
      ops.push('0.82 0.87 0.91 RG 0.6 w');
      ops.push(`${MARGIN_X} ${PAGE_H - 144} ${CONTENT_W} 28 re S`);

      const metaText = `${doc.courseCode}: ${doc.subjectName}  |  Year ${doc.yearLevel}, Sem ${doc.semester}  |  ${doc.resourceType.toUpperCase()}`;
      ops.push('0.118 0.161 0.231 rg');
      ops.push(`BT /F2 9.5 Tf ${MARGIN_X + 10} ${PAGE_H - 134} Td (${escapePdfText(metaText.slice(0, 92))}) Tj ET`);

      // Author / Alignment line
      ops.push('0.39 0.45 0.54 rg');
      ops.push(`BT /F1 8.5 Tf ${MARGIN_X} ${PAGE_H - 160} Td (${escapePdfText(doc.authorLine)}) Tj ET`);

      y = PAGE_H - 182;
    } else {
      // Continuation subtle header (EduShare Deep Navy)
      ops.push('0.059 0.169 0.357 rg');
      ops.push(`0 ${PAGE_H - 36} ${PAGE_W} 36 re f`);
      ops.push('0.961 0.620 0.043 rg');
      ops.push(`0 ${PAGE_H - 39} ${PAGE_W} 3 re f`);
      ops.push('1 1 1 rg');
      ops.push(`BT /F2 9.5 Tf 48 ${PAGE_H - 22} Td (${escapePdfText(`${doc.courseCode} - ${doc.title}`.slice(0, 86))}) Tj ET`);
      y = PAGE_H - 62;
    }
  }

  function ensureSpace(neededHeight) {
    if (y - neededHeight < BOTTOM_Y) {
      startNewPage(false);
    }
  }

  function drawSectionHeading(text) {
    ensureSpace(34);
    ops.push('0.059 0.231 0.478 rg'); // EduShare Navy-Blue
    ops.push(`BT /F2 11.5 Tf ${MARGIN_X} ${y} Td (${escapePdfText(text)}) Tj ET`);
    y -= 6;
    ops.push('0.729 0.902 0.992 RG 0.8 w'); // Sky-200 divider
    ops.push(`${MARGIN_X} ${y} m ${PAGE_W - MARGIN_X} ${y} l S`);
    y -= 15;
  }

  function drawParagraph(text, indent = 0, font = '/F1', size = 10, color = '0.15 0.20 0.28') {
    const maxChars = Math.floor((CONTENT_W - indent) / (size * 0.53));
    const lines = wrapText(text, maxChars);
    for (const line of lines) {
      ensureSpace(15);
      ops.push(`${color} rg`);
      ops.push(`BT ${font} ${size} Tf ${MARGIN_X + indent} ${y} Td (${escapePdfText(line)}) Tj ET`);
      y -= 14.5;
    }
  }

  function drawBullet(text) {
    const lines = wrapText(text, 80);
    lines.forEach((line, idx) => {
      ensureSpace(15);
      ops.push('0.15 0.20 0.28 rg');
      if (idx === 0) {
        ops.push('0.008 0.518 0.780 rg'); // EduShare Cyan bullet
        ops.push(`BT /F2 10 Tf ${MARGIN_X + 4} ${y} Td (-) Tj ET`);
        ops.push('0.15 0.20 0.28 rg');
      }
      ops.push(`BT /F1 10 Tf ${MARGIN_X + 16} ${y} Td (${escapePdfText(line)}) Tj ET`);
      y -= 14.5;
    });
    y -= 2;
  }

  function drawCodeBox(title, codeLines) {
    const boxHeight = 26 + codeLines.length * 13 + 10;
    ensureSpace(boxHeight + 10);

    // Header strip
    ops.push('0.118 0.161 0.231 rg');
    ops.push(`${MARGIN_X} ${y - 20} ${CONTENT_W} 20 re f`);
    ops.push('0.90 0.96 0.98 rg');
    ops.push(`BT /F2 9 Tf ${MARGIN_X + 10} ${y - 13} Td (${escapePdfText(title)}) Tj ET`);

    // Code body background
    const bodyH = codeLines.length * 13 + 12;
    ops.push('0.955 0.968 0.980 rg');
    ops.push(`${MARGIN_X} ${y - 20 - bodyH} ${CONTENT_W} ${bodyH} re f`);
    ops.push('0.82 0.87 0.91 RG 0.6 w');
    ops.push(`${MARGIN_X} ${y - 20 - bodyH} ${CONTENT_W} ${bodyH + 20} re S`);

    let cy = y - 34;
    ops.push('0.09 0.14 0.22 rg');
    for (const rawLine of codeLines) {
      const clipped = String(rawLine).slice(0, 86);
      ops.push(`BT /F3 8.8 Tf ${MARGIN_X + 10} ${cy} Td (${escapePdfText(clipped)}) Tj ET`);
      cy -= 13;
    }

    y -= boxHeight + 12;
  }

  // Build Page 1+
  startNewPage(true);

  if (doc.overview) {
    drawSectionHeading('1. Overview & Study Scope');
    drawParagraph(doc.overview);
    y -= 8;
  }

  let secNum = 2;
  for (const sec of doc.sections || []) {
    drawSectionHeading(`${secNum}. ${sec.heading}`);
    for (const pt of sec.points || []) {
      drawBullet(pt);
    }
    y -= 6;
    secNum += 1;
  }

  if (doc.codeBlock && doc.codeBlock.lines?.length) {
    drawSectionHeading(`${secNum}. Worked Example / Practical Reference`);
    drawCodeBox(doc.codeBlock.title, doc.codeBlock.lines);
    secNum += 1;
  }

  if (doc.quiz && doc.quiz.length) {
    drawSectionHeading(`${secNum}. Quick Self-Check Practice & Answer Key`);
    doc.quiz.forEach((item, idx) => {
      drawParagraph(`Q${idx + 1}. ${item.q}`, 0, '/F2', 9.8, '0.118 0.161 0.231');
      drawParagraph(`Answer: ${item.a}`, 14, '/F1', 9.5, '0.008 0.518 0.780');
      y -= 4;
    });
  }

  pages.push(ops);

  // Add footer with page numbers to every page
  const totalPages = pages.length;
  pages.forEach((pageOps, idx) => {
    pageOps.push('0.85 0.88 0.91 RG 0.5 w');
    pageOps.push(`${MARGIN_X} 42 m ${PAGE_W - MARGIN_X} 42 l S`);
    pageOps.push('0.45 0.51 0.59 rg');
    pageOps.push(
      `BT /F1 8 Tf ${MARGIN_X} 28 Td (EduShare BCP BSIT  |  UN SDG 4 Open Educational Resource  |  Free for Offline Study) Tj ET`
    );
    pageOps.push(
      `BT /F2 8 Tf ${PAGE_W - MARGIN_X - 48} 28 Td (Page ${idx + 1} of ${totalPages}) Tj ET`
    );
  });

  // Assemble PDF objects
  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Courier
  // Then for each page i: (6 + 2*i) = Page obj, (7 + 2*i) = Content stream obj
  const objects = [];
  const pageObjIds = [];
  for (let i = 0; i < totalPages; i++) {
    pageObjIds.push(6 + i * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>\nendobj\n`
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');
  objects.push('5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n');

  pages.forEach((pageOps, i) => {
    const pageId = 6 + i * 2;
    const contentId = 7 + i * 2;
    const stream = pageOps.join('\n');
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  });

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

module.exports = { generateReviewerPdf };
