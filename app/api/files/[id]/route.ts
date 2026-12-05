import { filesStore, isId } from "../../../../lib/server";

const SAFE_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) return new Response("Not found", { status: 404 });

  const result = await filesStore().getWithMetadata(id, { type: "arrayBuffer" });
  if (!result) return new Response("Not found", { status: 404 });

  const mime = String(result.metadata?.mime ?? "");
  const contentType = SAFE_IMAGE_TYPES.has(mime) ? mime : mime === "application/pdf" ? "application/pdf" : "text/plain; charset=utf-8";

  return new Response(result.data, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
