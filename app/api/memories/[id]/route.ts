import { and, eq } from "drizzle-orm";
import { db } from "../../../../db";
import { memories } from "../../../../db/schema";
import { currentUser, isId, unauthorized } from "../../../../lib/server";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isId(id)) return Response.json({ error: "Memory not found." }, { status: 404 });
  await db.delete(memories).where(and(eq(memories.id, id), eq(memories.userId, user.id)));
  return Response.json({ ok: true });
}
