import { ApiError, GoogleGenAI } from "@google/genai";
import { IMAGE_EXTENSIONS, MAX_MESSAGE_LENGTH } from "../../chat-config";
import { filesStore, isId } from "../../../lib/server";

export const maxDuration = 60;

const maxImageBytes = 8 * 1024 * 1024;
const REFERENCE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { prompt?: unknown; references?: unknown; previousPrompt?: unknown } | null;
  if (typeof body?.prompt !== "string" || !body.prompt.trim() || body.prompt.length > MAX_MESSAGE_LENGTH) {
    return Response.json({ error: "Describe the image you want to create." }, { status: 400 });
  }
  const referenceIds = Array.isArray(body.references) ? body.references.filter(isId).slice(0, 3) : [];
  const previousPrompt = typeof body.previousPrompt === "string" ? body.previousPrompt.trim().slice(0, 2000) : "";
  const store = filesStore();

  try {
    const parts: { inlineData?: { mimeType: string; data: string }; text?: string }[] = [];
    for (const id of referenceIds) {
      const result = await store.getWithMetadata(id, { type: "arrayBuffer" });
      const mime = String(result?.metadata?.mime ?? "");
      if (result && REFERENCE_TYPES.has(mime)) {
        parts.push({ inlineData: { mimeType: mime, data: Buffer.from(result.data).toString("base64") } });
      }
    }
    const prompt = body.prompt.trim();
    let text = prompt;
    if (parts.length && previousPrompt) {
      text = [
        `The attached image is the one you just created for this description: "${previousPrompt}".`,
        `Now apply the follow-up request below. Edit the image to match it and keep the subject, composition, and style consistent unless the request says otherwise.`,
        `If the request clearly asks for a completely different image, create it fresh instead.`,
        `Follow-up request: ${prompt}`,
      ].join(" ");
    } else if (parts.length) {
      text = `Use the attached image(s) as the reference. Apply this request and keep everything else consistent unless asked otherwise: ${prompt}`;
    }
    parts.push({ text });

    const ai = new GoogleGenAI({
      apiKey: process.env.NETLIFY_AI_GATEWAY_KEY,
      httpOptions: { baseUrl: process.env.NETLIFY_AI_GATEWAY_URL?.replace(/\/$/, ""), timeout: 55_000 },
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: [{ role: "user", parts }],
      config: { responseModalities: ["IMAGE"], abortSignal: request.signal },
    });

    const image = response.candidates?.flatMap((candidate) => candidate.content?.parts ?? [])
      .map((part) => part.inlineData)
      .find((data) => data?.data && IMAGE_EXTENSIONS.has(data.mimeType ?? ""));

    if (!image?.data || !image.mimeType) {
      return Response.json({ error: "No image was produced. Try a different description." }, { status: 422 });
    }

    const bytes = Buffer.from(image.data, "base64");
    if (!bytes.length || bytes.length > maxImageBytes) {
      return Response.json({ error: "This image couldn’t be delivered. Try a simpler description." }, { status: 502 });
    }

    const id = crypto.randomUUID();
    await store.set(id, Uint8Array.from(bytes).buffer, { metadata: { kind: "image", mime: image.mimeType, name: "kaydengpt-image" } });
    return Response.json({ id, mime: image.mimeType }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    if (!request.signal.aborted) console.error("KaydenGPT image request failed", status ?? "unavailable");
    return Response.json({ error: "KaydenGPT couldn’t create an image right now." }, { status: status === 429 ? 429 : 502 });
  }
}
