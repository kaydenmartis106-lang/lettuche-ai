import { asc, count, eq } from "drizzle-orm";
import { db } from "../../../db";
import { memories } from "../../../db/schema";
import { currentUser, unauthorized } from "../../../lib/server";

export async function GET() {
  const user = await currentUser();
  if (!user) return unauthorized();
  const rows = await db.select({ id: memories.id, content: memories.content, createdAt: memories.createdAt })
    .from(memories).where(eq(memories.userId, user.id)).orderBy(asc(memories.createdAt));
  return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = await request.json().catch(() => null) as { content?: unknown } | null;
  const content = typeof body?.content === "string" ? body.content.trim().slice(0, 300) : "";
  if (!content) return Response.json({ error: "Write something to remember." }, { status: 400 });
  const [{ total }] = await db.select({ total: count() }).from(memories).where(eq(memories.userId, user.id));
  if (total >= 100) return Response.json({ error: "Memory is full. Delete a few memories first." }, { status: 409 });
  const [row] = await db.insert(memories).values({ userId: user.id, content }).returning();
  return Response.json(row, { status: 201 });
}

export async function DELETE() {
  const user = await currentUser();
  if (!user) return unauthorized();
  await db.delete(memories).where(eq(memories.userId, user.id));
  return Response.json({ ok: true });
}
