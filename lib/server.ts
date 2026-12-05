import { getStore } from "@netlify/blobs";
import { getUser } from "@netlify/identity";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { profiles } from "../db/schema";
import {
  MAX_ATTACHMENTS, MAX_MESSAGE_LENGTH, MAX_REPLY_LENGTH, TOOLS, type Attachment, type Message, type UserSettings,
} from "../app/chat-config";

export type CurrentUser = { id: string; email?: string; name?: string };

export async function currentUser(): Promise<CurrentUser | null> {
  try {
    const user = await getUser();
    if (!user?.id) return null;
    return { id: user.id, email: user.email, name: user.name };
  } catch {
    return null;
  }
}

export const unauthorized = () => Response.json({ error: "Sign in to use this feature." }, { status: 401 });

export function filesStore() {
  return getStore({ name: "kaydengpt-files", consistency: "strong" });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

export async function loadSettings(userId: string): Promise<UserSettings> {
  const [row] = await db.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  return (row?.settings ?? {}) as UserSettings;
}

function isAttachment(value: unknown): value is Attachment {
  if (typeof value !== "object" || value === null) return false;
  const a = value as Partial<Attachment>;
  return isId(a.id) && (a.kind === "image" || a.kind === "pdf" || a.kind === "text")
    && typeof a.name === "string" && a.name.length <= 300 && typeof a.mime === "string" && a.mime.length <= 200
    && typeof a.size === "number";
}

/** Validates and normalizes a message coming from the browser. Returns null when invalid. */
export function cleanMessage(value: unknown): Message | null {
  if (typeof value !== "object" || value === null) return null;
  const m = value as Partial<Message>;
  if (m.role !== "user" && m.role !== "assistant") return null;
  if (typeof m.content !== "string") return null;
  const limit = m.role === "user" ? MAX_MESSAGE_LENGTH : MAX_REPLY_LENGTH;
  const attachments = Array.isArray(m.attachments) ? m.attachments.filter(isAttachment).slice(0, MAX_ATTACHMENTS) : undefined;
  if (m.content.length > limit) return null;
  if (!m.content.trim() && !attachments?.length && !m.image) return null;
  const message: Message = { id: isId(m.id) ? m.id : crypto.randomUUID(), role: m.role, content: m.content };
  if (m.mode === "image" || m.mode === "chat") message.mode = m.mode;
  if (m.tool && TOOLS.some((tool) => tool.id === m.tool)) message.tool = m.tool;
  if (typeof m.language === "string" && m.language.length <= 60) message.language = m.language;
  if (attachments?.length) message.attachments = attachments;
  if (m.image && isId(m.image.id) && typeof m.image.mime === "string") {
    message.image = { id: m.image.id, mime: m.image.mime.slice(0, 40), description: String(m.image.description ?? "").slice(0, 300) };
  }
  if (Array.isArray(m.sources)) {
    message.sources = m.sources
      .filter((s) => typeof s?.url === "string" && /^https?:\/\//.test(s.url) && s.url.length < 2000)
      .slice(0, 20)
      .map((s) => ({ url: s.url, title: String(s.title ?? "").slice(0, 300) }));
  }
  return message;
}
