// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { extractResumeText, ResumeTextError } from "../src/lib/resumeText.js";
import { structureResume } from "../src/lib/resumeProfile.js";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import type { Config } from "../src/config.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "resume-test-"));
const config: Config = {
  host: "127.0.0.1", port: 3100, databasePath: ":memory:", uploadDir: dir,
  jwtSecret: "test-secret-long-enough", authAllowSignup: true, secureCookies: false,
  corsOrigin: "http://localhost:8080", pipelineCron: "off", pipelineCronTimezone: "Australia/Sydney",
  aiProvider: "xai", openaiBaseUrl: "https://api.openai.com/v1", openaiModel: "test",
  geminiModel: "test", xaiBaseUrl: "https://api.x.ai/v1", xaiModel: "grok-4.3", nodeEnv: "test",
};
afterEach(() => vi.unstubAllGlobals());

/** A minimal one-page PDF with a real text layer. */
function makePdf(lines: string[]): Buffer {
  const content = ["BT", "/F1 12 Tf", "14 TL", "72 720 Td", ...lines.map((l, i) => `${i ? "T* " : ""}(${l.replace(/[()\\]/g, "")}) Tj`), "ET"].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

async function makeDocx(paragraphs: string[]): Promise<Buffer> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("")}</w:body></w:document>`);
  return zip.generateAsync({ type: "nodebuffer" });
}

const RESUME = ["Senior Operations and CRM Leader", "Led a Salesforce consolidation across three business units", "Managed a team of 12 and a $4m budget"];

describe("resume text extraction (G25)", () => {
  it("reads the text layer of a PDF", async () => {
    const file = path.join(dir, "resume.pdf");
    fs.writeFileSync(file, makePdf(RESUME));
    const text = await extractResumeText(file);
    for (const line of RESUME) expect(text).toContain(line);
  });
  it("reads a Word .docx", async () => {
    const file = path.join(dir, "resume.docx");
    fs.writeFileSync(file, await makeDocx(RESUME));
    const text = await extractResumeText(file);
    expect(text).toContain("Led a Salesforce consolidation across three business units");
  });
  it("reads plain text and rejects unreadable or empty files with a clear message", async () => {
    const txt = path.join(dir, "resume.txt");
    fs.writeFileSync(txt, RESUME.join("\n"));
    expect(await extractResumeText(txt)).toContain("Managed a team of 12");
    const blank = path.join(dir, "scan.pdf");
    fs.writeFileSync(blank, makePdf([]));
    await expect(extractResumeText(blank)).rejects.toThrow(/No readable text/);
    const png = path.join(dir, "photo.png");
    fs.writeFileSync(png, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    await expect(extractResumeText(png)).rejects.toBeInstanceOf(ResumeTextError);
    const broken = path.join(dir, "broken.pdf");
    fs.writeFileSync(broken, "%PDF-1.4 not really");
    await expect(extractResumeText(broken)).rejects.toThrow(/couldn't be read/);
  });
});

describe("resume structuring", () => {
  it("keeps the text without AI so upload still works", async () => {
    expect(await structureResume(config, "Some resume text that is long enough to keep")).toMatchObject({ raw_text: "Some resume text that is long enough to keep", skills_technical: [], parsed_with: "text" });
  });
  it("adds AI fields when available, cleaned, and never replaces the real text", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ raw_text: "INVENTED", skills_technical: ["Salesforce", "Salesforce", " "], years_experience: 400, previous_titles: ["Ops Lead"], summary: "Operator." }) } }] }), { status: 200 })));
    const r = await structureResume({ ...config, xaiApiKey: "k" }, "Real text from the file, long enough");
    expect(r).toMatchObject({ raw_text: "Real text from the file, long enough", skills_technical: ["Salesforce"], years_experience: null, previous_titles: ["Ops Lead"], parsed_with: "ai" });
  });
});

describe("POST /api/resume/parse", () => {
  it("reads your uploaded file, refuses other users' files, and works without AI", async () => {
    const db = openDatabase(":memory:");
    const app = createApp({ db, config, agentToken: "agent-secret" });
    const signup = async (email: string) => (await app.request("/api/auth/signup", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password123" }) })).headers.get("set-cookie")!.split(";")[0];
    const a = await signup("a@example.com"), b = await signup("b@example.com");
    const form = new FormData();
    form.append("file", new File([makePdf(RESUME)], "resume.pdf", { type: "application/pdf" }));
    const { path: filePath } = await (await app.request("/api/resume/upload", { method: "POST", headers: { cookie: a }, body: form })).json();
    const parse = (cookie: string, body: unknown) => app.request("/api/resume/parse", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
    const ok = await parse(a, { file_path: filePath });
    expect(ok.status).toBe(200);
    const parsed = await ok.json();
    expect(parsed).toMatchObject({ parsed_with: "text" });
    expect(parsed.raw_text).toContain("Salesforce consolidation");
    expect((await parse(b, { file_path: filePath })).status).toBe(404);
    expect((await parse(a, { text: "too short" })).status).toBe(400);
    const saved = await app.request("/api/resume", { method: "POST", headers: { cookie: a, "content-type": "application/json" }, body: JSON.stringify({ ...parsed, parsed_with: undefined, file_path: filePath, file_name: "resume.pdf", file_type: "application/pdf" }) });
    expect(saved.status).toBe(200);
    expect((await (await app.request("/api/setup-status", { headers: { cookie: a } })).json()).has_resume).toBe(true);
  });
});
