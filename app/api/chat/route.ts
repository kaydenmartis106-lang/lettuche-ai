import OpenAI from "openai";
import { desc, eq } from "drizzle-orm";
import { db } from "../../../db";
import { memories } from "../../../db/schema";
import {
  LANGUAGES, MAX_CONTEXT_MESSAGES, MODELS, TOOLS, type ChatOptions, type Message, type ModelChoice, type Source, type StreamEvent,
  type ToolId, type UserSettings,
} from "../../chat-config";
import { cleanMessage, currentUser, filesStore, loadSettings, type CurrentUser } from "../../../lib/server";

export const maxDuration = 60;

const MODEL_CONFIG: Record<ModelChoice, { model: string; effort: "low" | "medium" | "high"; maxTokens: number }> = {
  fast: { model: "gpt-5.4-mini", effort: "low", maxTokens: 4_000 },
  smart: { model: "gpt-5.5", effort: "low", maxTokens: 6_000 },
  reason: { model: "gpt-5.5", effort: "high", maxTokens: 12_000 },
};

const MAX_MODEL_ATTACHMENTS = 6;
const MAX_MEMORIES = 100;

const baseInstructions = [
  "You are KaydenGPT, a warm, sharp, and genuinely helpful AI assistant for learning, writing, planning, coding, math, research, and creative work.",
  "Answer the actual question first, then add the explanation, examples, or next steps that make it useful. Match length to the request: brief for simple questions, thorough for complex ones.",
  "Use clean Markdown: short paragraphs, headings only for long answers, bullet lists where they help, tables for comparisons, and fenced code blocks with a language tag for code. Write math clearly using plain text or code blocks.",
  "When the person shares images, describe and analyze what is actually visible. When they share documents, ground your answer in the document and quote or reference relevant parts.",
  "You can search the web. Use web search for current events, prices, recent releases, or anything time-sensitive, and cite the pages you used. Never invent sources or claim to have browsed when you haven't.",
  "You can't create images in a text reply. If asked to create, draw, or edit an image, tell the person to switch to Create image mode in the composer, and offer a polished prompt they could use.",
  "Ask a focused clarifying question only when a missing detail would substantially change the answer. Be honest about uncertainty.",
].join(" ");

const toolInstructions: Record<ToolId, (language?: string) => string> = {
  calculate: () => "Tool mode: Calculate. Solve the math precisely. Show the key steps, check the result, and put the final answer in bold on its own line. Handle unit conversions, percentages, finance, statistics, and algebra.",
  code: () => "Tool mode: Code. Act as an expert software engineer. Write correct, idiomatic, production-quality code in fenced blocks with language tags. Explain briefly, point out bugs and edge cases, and prefer complete runnable examples.",
  translate: (language) => `Tool mode: Translate. Translate the person's text into ${language || "English"}. Output only the translation first, preserving meaning, tone, and formatting. After it, add a short note only if there are idioms or ambiguities worth mentioning.`,
  write: () => "Tool mode: Write. Act as a skilled editor and writer. Produce a polished draft that fits the requested tone and audience. If improving existing text, return the improved version first, then a few bullet points on what changed.",
  summarize: () => "Tool mode: Summarize. Give a one-sentence overview, then the key points as bullets, then any action items or conclusions. Keep it tight and faithful to the source.",
};

type InputPart =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail: "auto" }
  | { type: "input_file"; filename: string; file_data: string };
type InputItem = { role: "user"; content: InputPart[] } | { role: "assistant"; content: string };

async function buildInput(history: Message[]): Promise<InputItem[]> {
  // Re-send the most recent attachments so follow-up questions about a file still work.
  const included = new Set<string>();
  for (const message of [...history].reverse()) {
    for (const attachment of message.attachments ?? []) {
      if (included.size < MAX_MODEL_ATTACHMENTS) included.add(attachment.id);
    }
  }

  const store = filesStore();
  const items: InputItem[] = [];
  for (const message of history) {
    if (message.role === "assistant") {
      const text = message.image ? `[I generated an image for this request: ${message.image.description}]` : message.content;
      if (text.trim()) items.push({ role: "assistant", content: text });
      continue;
    }
    const parts: InputPart[] = [];
    for (const attachment of message.attachments ?? []) {
      if (!included.has(attachment.id)) {
        parts.push({ type: "input_text", text: `[Earlier attachment: ${attachment.name}]` });
        continue;
      }
      if (attachment.kind === "text") {
        const text = await store.get(attachment.id, { type: "text" });
        if (text) parts.push({ type: "input_text", text: `Attached file "${attachment.name}":\n\n${text}` });
      } else {
        const data = await store.get(attachment.id, { type: "arrayBuffer" });
        if (!data) continue;
        const base64 = Buffer.from(data).toString("base64");
        if (attachment.kind === "image") {
          parts.push({ type: "input_image", image_url: `data:${attachment.mime};base64,${base64}`, detail: "auto" });
        } else {
          parts.push({ type: "input_file", filename: attachment.name, file_data: `data:application/pdf;base64,${base64}` });
        }
      }
    }
    let text = message.content;
    if (message.mode === "image") text = `[Image request] ${text}`;
    if (!text.trim()) text = "Please look at the attached file(s).";
    parts.push({ type: "input_text", text });
    items.push({ role: "user", content: parts });
  }
  return items;
}

function buildInstructions(settings: UserSettings, userMemories: string[], user: CurrentUser | null, options: ChatOptions) {
  const lines = [baseInstructions, `Today's date is ${new Date().toDateString()}.`];
  const name = settings.displayName || user?.name;
  if (name) lines.push(`The person's name is ${name}.`);
  if (settings.customInstructions) lines.push(`The person's custom instructions (follow them unless they conflict with safety):\n${settings.customInstructions}`);
  if (userMemories.length) {
    lines.push(`Things you remember about this person from earlier conversations (use them naturally when relevant, don't list them back unprompted):\n- ${userMemories.join("\n- ")}`);
  }
  if (options.tool) lines.push(toolInstructions[options.tool](options.language));
  if (options.webSearch) lines.push("The person turned on web search for this message: search the web and cite your sources.");
  return lines.join("\n\n");
}

function parseOptions(value: unknown): ChatOptions {
  const raw = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  return {
    model: MODELS.some((m) => m.id === raw.model) ? raw.model as ModelChoice : undefined,
    webSearch: raw.webSearch === true,
    tool: TOOLS.some((t) => t.id === raw.tool) ? raw.tool as ToolId : undefined,
    language: typeof raw.language === "string" && LANGUAGES.includes(raw.language) ? raw.language : undefined,
    generateTitle: raw.generateTitle === true,
    guestProfile: typeof raw.guestProfile === "object" && raw.guestProfile !== null ? {
      displayName: String((raw.guestProfile as Record<string, unknown>).displayName ?? "").slice(0, 80) || undefined,
      customInstructions: String((raw.guestProfile as Record<string, unknown>).customInstructions ?? "").slice(0, 3000) || undefined,
    } : undefined,
  };
}

async function makeTitle(openai: OpenAI, question: string, answer: string) {
  try {
    const response = await openai.responses.create({
      model: "gpt-5.4-nano",
      instructions: "Write a short, specific title (2-6 words) for this conversation. Reply with the title only: no quotes, no trailing punctuation.",
      input: `User: ${question.slice(0, 1500)}\n\nAssistant: ${answer.slice(0, 1500)}`,
      reasoning: { effort: "low" },
      max_output_tokens: 400,
      store: false,
    });
    return response.output_text.trim().replace(/^["'“]+|["'”.]+$/g, "").slice(0, 80);
  } catch {
    return "";
  }
}

async function rememberFacts(openai: OpenAI, userId: string, question: string, existing: string[]) {
  try {
    const response = await openai.responses.create({
      model: "gpt-5.4-mini",
      reasoning: { effort: "low" },
      instructions: [
        "You maintain a long-term memory of useful facts about a user of an AI assistant.",
        "From the user's latest message, extract durable facts or preferences worth remembering across future conversations: their name, job, location, projects, goals, skills, tastes, and how they like answers (tone, length, format, language).",
        "Also capture anything they explicitly ask you to remember. Skip one-off task details, questions, and anything sensitive (health, passwords, financial account numbers).",
        "Each memory is one short third-person sentence like \"Prefers concise answers.\" Don't repeat anything already known. Return an empty list when there's nothing new; this is the usual case.",
      ].join(" "),
      input: `Already known:\n${existing.map((m) => `- ${m}`).join("\n") || "(nothing yet)"}\n\nUser's latest message:\n${question.slice(0, 4000)}`,
      text: {
        format: {
          type: "json_schema",
          name: "memories",
          strict: true,
          schema: { type: "object", additionalProperties: false, required: ["memories"], properties: { memories: { type: "array", items: { type: "string" } } } },
        },
      },
      max_output_tokens: 1_000,
      store: false,
    });
    const parsed = JSON.parse(response.output_text) as { memories?: unknown };
    const known = new Set(existing.map((m) => m.toLowerCase()));
    const added = (Array.isArray(parsed.memories) ? parsed.memories : [])
      .filter((m): m is string => typeof m === "string" && m.trim().length > 2 && m.length <= 300 && !known.has(m.toLowerCase()))
      .slice(0, 5)
      .slice(0, Math.max(0, MAX_MEMORIES - existing.length));
    if (added.length) await db.insert(memories).values(added.map((content) => ({ userId, content: content.trim() })));
    return added;
  } catch (error) {
    console.error("KaydenGPT memory update failed", error instanceof Error ? error.message : "unknown");
    return [];
  }
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null) as { messages?: unknown; options?: unknown } | null;
  const rawMessages = Array.isArray(payload?.messages) ? payload.messages.slice(-MAX_CONTEXT_MESSAGES) : [];
  const history = rawMessages.map(cleanMessage).filter((m): m is Message => m !== null);

  if (!history.length || history.length !== rawMessages.length || history.at(-1)?.role !== "user") {
    return Response.json({ error: "Send a question to start the conversation." }, { status: 400 });
  }

  const options = parseOptions(payload?.options);
  const user = await currentUser();
  let settings: UserSettings = user ? {} : { ...options.guestProfile };
  let userMemories: string[] = [];
  if (user) {
    try {
      settings = await loadSettings(user.id);
      if (settings.memoryEnabled !== false) {
        const rows = await db.select({ content: memories.content }).from(memories)
          .where(eq(memories.userId, user.id)).orderBy(desc(memories.createdAt)).limit(MAX_MEMORIES);
        userMemories = rows.map((row) => row.content).reverse();
      }
    } catch (error) {
      console.error("KaydenGPT profile load failed", error instanceof Error ? error.message : "unknown");
    }
  }

  const config = MODEL_CONFIG[options.model ?? settings.model ?? "smart"];
  const lastQuestion = history.at(-1)!;

  try {
    const openai = new OpenAI();
    const input = await buildInput(history);
    const stream = await openai.responses.create({
      model: config.model,
      instructions: buildInstructions(settings, userMemories, user, options),
      input,
      tools: [{ type: "web_search" }],
      tool_choice: options.webSearch ? "required" : "auto",
      reasoning: { effort: config.effort },
      stream: true,
      store: false,
      max_output_tokens: config.maxTokens,
    }, { signal: request.signal });

    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        const send = (event: StreamEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        const sources = new Map<string, Source>();
        let answer = "";
        let finished = false;
        try {
          send({ type: "status", status: "thinking" });
          for await (const event of stream) {
            if (event.type === "response.output_text.delta" || event.type === "response.refusal.delta") {
              answer += event.delta;
              send({ type: "delta", text: event.delta });
            } else if (event.type === "response.web_search_call.searching" || event.type === "response.web_search_call.in_progress") {
              send({ type: "status", status: "searching" });
            } else if (event.type === "response.web_search_call.completed") {
              send({ type: "status", status: "reading" });
            } else if (event.type === "response.output_text.annotation.added") {
              const annotation = event.annotation as { type?: string; url?: string; title?: string };
              if (annotation.type === "url_citation" && annotation.url) {
                const url = annotation.url.replace(/[?&]utm_source=openai$/, "");
                if (!sources.has(url)) sources.set(url, { url, title: annotation.title || new URL(url).hostname });
              }
            } else if (event.type === "response.completed" ||
              (event.type === "response.incomplete" && event.response.incomplete_details?.reason === "max_output_tokens")) {
              finished = true;
              break;
            } else if (event.type === "response.failed" || event.type === "response.incomplete" || event.type === "error") {
              throw new Error("The model could not finish its reply.");
            }
          }
          if (!finished) throw new Error("The reply stream closed before completion.");
          if (sources.size) send({ type: "sources", sources: [...sources.values()].slice(0, 12) });
          send({ type: "done" });

          const [title, added] = await Promise.all([
            options.generateTitle ? makeTitle(openai, lastQuestion.content, answer) : Promise.resolve(""),
            user && settings.memoryEnabled !== false && lastQuestion.content.trim().length > 3
              ? rememberFacts(openai, user.id, lastQuestion.content, userMemories) : Promise.resolve([]),
          ]);
          if (title) send({ type: "title", title });
          if (added.length) send({ type: "memory", added });
          controller.close();
        } catch (error) {
          if (!request.signal.aborted) {
            console.error("KaydenGPT stream failed", error instanceof Error ? error.message : "unknown");
            try {
              send({ type: "error", message: "The reply was interrupted. You can try again." });
              controller.close();
            } catch {
              controller.error(error);
            }
          }
        }
      },
      cancel() {
        stream.controller.abort();
      },
    });

    return new Response(body, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
      },
    });
  } catch (error) {
    const status = error instanceof OpenAI.APIError ? error.status : undefined;
    if (!request.signal.aborted) console.error("KaydenGPT chat request failed", status ?? (error instanceof Error ? error.message : "unavailable"));
    return Response.json({ error: "KaydenGPT couldn't answer right now. Please try again." }, {
      status: status === 429 ? 429 : 502,
    });
  }
}
