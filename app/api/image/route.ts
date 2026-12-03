import { ApiError, GoogleGenAI } from "@google/genai";
import { IMAGE_EXTENSIONS, MAX_MESSAGE_LENGTH } from "../../chat-config";

export const maxDuration = 60;

const maxImageBytes = 4 * 1024 * 1024;

export async function POST(request: Request) {
  const body: { prompt?: unknown } | null = await request.json().catch(() => null);
  if (typeof body?.prompt !== "string" || !body.prompt.trim() || body.prompt.length > MAX_MESSAGE_LENGTH) {
    return Response.json({ error: "Describe the image you want to create." }, { status: 400 });
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.NETLIFY_AI_GATEWAY_KEY,
      httpOptions: { baseUrl: process.env.NETLIFY_AI_GATEWAY_URL?.replace(/\/$/, ""), timeout: 50_000 },
    });

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-image",
      contents: body.prompt.trim(),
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

    return new Response(Uint8Array.from(bytes), {
      headers: {
        "Content-Type": image.mimeType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    if (!request.signal.aborted) console.error("KaydenGPT image request failed", status ?? "unavailable");
    return Response.json({ error: "KaydenGPT couldn’t create an image right now." }, { status: status === 429 ? 429 : 502 });
  }
}
