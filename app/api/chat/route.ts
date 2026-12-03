import OpenAI from "openai";
import { MAX_CONTEXT_MESSAGES, MAX_MESSAGE_LENGTH, type Message } from "../../chat-config";

const assistantInstructions = [
  "You are KaydenGPT, a friendly, practical general-purpose assistant for learning, writing, planning, coding, and problem solving.",
  "Help across topics and adapt to the person's experience. For requests to create an image, explain that the Create image mode can generate it from a description; never claim to have created an image in a text reply.",
  "Answer the actual question first, then give the explanation, examples, or next steps that make it useful.",
  "Use concise Markdown when it helps readability. Ask a focused clarifying question only if the missing detail substantially changes the answer.",
  "Be clear about assumptions and uncertainty. Never invent sources, claim to have browsed, or present changing information as verified when it isn't.",
].join(" ");

function isMessage(value: unknown): value is Message {
  if (typeof value !== "object" || value === null) return false;
  const { role, content } = value as Partial<Message>;
  return (role === "user" || role === "assistant") && typeof content === "string"
    && content.length <= MAX_MESSAGE_LENGTH && content.trim().length > 0;
}

export async function POST(request: Request) {
  const payload: { messages?: unknown } | null = await request.json().catch(() => null);
  const messages = payload?.messages;

  if (
    !Array.isArray(messages) || messages.length < 1 || messages.length > MAX_CONTEXT_MESSAGES
    || !messages.every(isMessage) || messages.at(-1)?.role !== "user"
  ) {
    return Response.json({ error: "Send a question to start the conversation." }, { status: 400 });
  }

  try {
    const openai = new OpenAI();
    const stream = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
      instructions: assistantInstructions,
      input: messages,
      stream: true,
      store: false,
      max_output_tokens: 2_000,
    }, { signal: request.signal });

    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
              controller.enqueue(encoder.encode(event.delta));
            } else if (event.type === "response.completed" ||
              (event.type === "response.incomplete" && event.response.incomplete_details?.reason === "max_output_tokens")) {
              controller.close();
              return;
            } else if (event.type === "response.failed" || event.type === "response.incomplete" || event.type === "error") {
              throw new Error("The model could not finish its reply.");
            }
          }
          throw new Error("The reply stream closed before completion.");
        } catch (error) {
          controller.error(error);
        }
      },
      cancel() {
        stream.controller.abort();
      },
    });

    return new Response(body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
      },
    });
  } catch (error) {
    const status = error instanceof OpenAI.APIError ? error.status : undefined;
    if (!request.signal.aborted) console.error("KaydenGPT chat request failed", status ?? "unavailable");
    return Response.json({ error: "KaydenGPT couldn't answer right now. Please try again." }, {
      status: status === 429 ? 429 : 502,
    });
  }
}
