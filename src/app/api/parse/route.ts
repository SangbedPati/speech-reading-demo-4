import { NextRequest, NextResponse } from "next/server";
import mammoth from "mammoth";

export const runtime = "nodejs";
export const maxDuration = 60;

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
      // PDF parsing should be performed client-side using `pdfjs-dist`.
      // Return a clear error so the frontend can fall back to client parsing.
      return NextResponse.json(
        { error: "PDF parsing is not supported on the server. Parse PDFs in the browser." },
        { status: 422 }
      );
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
