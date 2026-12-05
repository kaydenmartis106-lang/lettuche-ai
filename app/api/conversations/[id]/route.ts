import { and, eq } from "drizzle-orm";
import { db } from "../../../../db";
import { conversations } from "../../../../db/schema";
import { MAX_STORED_MESSAGES, type Message } from "../../../chat-config";
import { cleanMessage, currentUser, isId, unauthorized } from "../../../../lib/server";

type Params = { params: Promise<{ id: string }> };
const notFound = () => Response.json({ error: "Conversation not found." }, { status: 404 });
const cleanTitle = (value: unknown) => typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 120) : "";

export async function GET(_request: Request, { params }: Params) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isId(id)) return notFound();
  const [row] = await db.select().from(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, user.id))).limit(1);
  if (!row) return notFound();
  return Response.json({ id: row.id, title: row.title, messages: row.messages, updatedAt: row.updatedAt }, { headers: { "Cache-Control": "no-store" } });
}

/** Creates or replaces a conversation's messages (and optionally its title). */
export async function PUT(request: Request, { params }: Params) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isId(id)) return notFound();
  const body = await request.json().catch(() => null) as { title?: unknown; messages?: unknown } | null;
  if (!Array.isArray(body?.messages)) return Response.json({ error: "Invalid conversation." }, { status: 400 });
  const messages = body.messages.slice(-MAX_STORED_MESSAGES).map(cleanMessage).filter((m): m is Message => m !== null);
  const title = cleanTitle(body.title) || "New chat";

  const [existing] = await db.select({ userId: conversations.userId }).from(conversations).where(eq(conversations.id, id)).limit(1);
  if (existing && existing.userId !== user.id) return notFound();
  if (existing) {
    await db.update(conversations).set({ messages, title, updatedAt: new Date() }).where(eq(conversations.id, id));
  } else {
    await db.insert(conversations).values({ id, userId: user.id, title, messages });
  }
  return Response.json({ ok: true });
}

export async function PATCH(request: Request, { params }: Params) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isId(id)) return notFound();
  const body = await request.json().catch(() => null) as { title?: unknown } | null;
  const title = cleanTitle(body?.title);
  if (!title) return Response.json({ error: "Enter a title." }, { status: 400 });
  const updated = await db.update(conversations).set({ title }).where(and(eq(conversations.id, id), eq(conversations.userId, user.id))).returning({ id: conversations.id });
  return updated.length ? Response.json({ ok: true }) : notFound();
}

export async function DELETE(_request: Request, { params }: Params) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isId(id)) return notFound();
  await db.delete(conversations).where(and(eq(conversations.id, id), eq(conversations.userId, user.id)));
  return Response.json({ ok: true });
}
