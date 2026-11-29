import fs from "node:fs";
import path from "node:path";

export class ResumeTextError extends Error {}

const MAX_CHARS = 60_000;

const tidy = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    .slice(0, MAX_CHARS);

async function pdfText(buffer: Buffer): Promise<string> {
  // The legacy build runs in Node without a browser worker.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    useSystemFonts: false,
    verbosity: 0, // errors only: text extraction does not need font files
  }).promise;
  try {
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, 20); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let line = "";
      const lines: string[] = [];
      for (const item of content.items as Array<{
        str?: string;
        hasEOL?: boolean;
      }>) {
        line += item.str ?? "";
        if (item.hasEOL) {
          lines.push(line);
          line = "";
        }
      }
      if (line) lines.push(line);
      pages.push(lines.join("\n"));
    }
    return pages.join("\n\n");
  } finally {
    await doc.destroy();
  }
}

async function docxText(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

/**
 * Plain text from an uploaded resume (PDF, DOCX, or TXT). Scanned PDFs with no
 * text layer give an empty result, which is reported rather than saved.
 */
export async function extractResumeText(file: string): Promise<string> {
  const buffer = fs.readFileSync(file);
  const ext = path.extname(file).toLowerCase();
  let text: string;
  try {
    if (ext === ".pdf" || buffer.subarray(0, 5).toString() === "%PDF-")
      text = await pdfText(buffer);
    else if (ext === ".docx" || buffer.subarray(0, 2).toString() === "PK")
      text = await docxText(buffer);
    else if (ext === ".txt" || ext === ".md") text = buffer.toString("utf8");
    else throw new ResumeTextError("Upload a PDF, Word (.docx), or text file.");
  } catch (error) {
    if (error instanceof ResumeTextError) throw error;
    throw new ResumeTextError(
      "That file couldn't be read. Try saving it again as a PDF or .docx.",
    );
  }
  const clean = tidy(text);
  if (clean.length < 40)
    throw new ResumeTextError(
      "No readable text was found. If this is a scanned PDF, export it from Word or Google Docs as a PDF with selectable text.",
    );
  return clean;
}
