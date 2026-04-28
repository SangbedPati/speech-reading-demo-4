import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";

export const runtime = "nodejs";
export const maxDuration = 60;

async function parsePdf(buffer: Buffer): Promise<string> {
  // Dynamic import of pdfjs-dist legacy build for Node.js
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data: uint8,
    isEvalSupported: false,
    useSystemFonts: true,
  } as any);
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item: unknown) => {
        if (typeof item === "object" && item !== null && "str" in item) {
          return (item as { str: string }).str;
        }
        return "";
      })
      .filter(Boolean);
    pageTexts.push(strings.join(" "));
  }
  return pageTexts.join("\n\n");
}

async function parseDocx(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const name = file.name.toLowerCase();
    const type = file.type.toLowerCase();

    let text = "";
    if (name.endsWith(".pdf") || type === "application/pdf") {
      text = await parsePdf(buffer);
    } else if (
      name.endsWith(".docx") ||
      name.endsWith(".doc") ||
      type.includes("wordprocessingml") ||
      type === "application/msword"
    ) {
      text = await parseDocx(buffer);
    } else if (name.endsWith(".txt") || type.startsWith("text/")) {
      text = buffer.toString("utf-8");
    } else {
      // Best-effort fallback: try as text
      text = buffer.toString("utf-8");
    }

    // Normalize whitespace
    text = text.replace(/\r\n/g, "\n").replace(/\u00a0/g, " ").trim();

    return NextResponse.json({ text });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to parse file";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
