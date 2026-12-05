import mammoth from "mammoth";
import { MAX_UPLOAD_BYTES, type Attachment } from "../../chat-config";
import { filesStore } from "../../../lib/server";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|xml|yaml|yml|html?|css|js|jsx|ts|tsx|py|java|c|cc|cpp|h|hpp|cs|go|rs|rb|php|swift|kt|sql|sh|log|ini|toml|env\.example)$/i;
const MAX_TEXT_CHARS = 120_000;

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) {
    return Response.json({ error: "Choose a file to upload." }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json({ error: "Files can be up to 4 MB." }, { status: 413 });
  }

  const name = (file.name || "file").slice(0, 200);
  const type = file.type.toLowerCase();
  const id = crypto.randomUUID();
  const store = filesStore();
  let attachment: Attachment;

  try {
    if (IMAGE_TYPES.has(type)) {
      await store.set(id, await file.arrayBuffer(), { metadata: { kind: "image", mime: type, name } });
      attachment = { id, kind: "image", name, mime: type, size: file.size };
    } else if (type === "application/pdf" || /\.pdf$/i.test(name)) {
      await store.set(id, await file.arrayBuffer(), { metadata: { kind: "pdf", mime: "application/pdf", name } });
      attachment = { id, kind: "pdf", name, mime: "application/pdf", size: file.size };
    } else if (type === DOCX || /\.docx$/i.test(name)) {
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
      if (!value.trim()) return Response.json({ error: "That document doesn't contain readable text." }, { status: 422 });
      const text = value.slice(0, MAX_TEXT_CHARS);
      await store.set(id, text, { metadata: { kind: "text", mime: "text/plain", name } });
      attachment = { id, kind: "text", name, mime: DOCX, size: file.size };
    } else if (type.startsWith("text/") || type === "application/json" || TEXT_EXTENSIONS.test(name)) {
      const text = (await file.text()).slice(0, MAX_TEXT_CHARS);
      if (!text.trim()) return Response.json({ error: "That file is empty." }, { status: 422 });
      await store.set(id, text, { metadata: { kind: "text", mime: "text/plain", name } });
      attachment = { id, kind: "text", name, mime: type || "text/plain", size: file.size };
    } else {
      return Response.json({ error: "Upload an image, PDF, Word document, or text file." }, { status: 415 });
    }
  } catch (error) {
    console.error("KaydenGPT upload failed", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "That file couldn't be uploaded. Try again." }, { status: 500 });
  }

  return Response.json(attachment, { status: 201 });
}
