import { desc, eq } from "drizzle-orm";
import { db } from "../../../db";
import { conversations } from "../../../db/schema";
import { currentUser, unauthorized } from "../../../lib/server";

export async function GET() {
  const user = await currentUser();
  if (!user) return unauthorized();
  const rows = await db.select({ id: conversations.id, title: conversations.title, updatedAt: conversations.updatedAt })
    .from(conversations).where(eq(conversations.userId, user.id)).orderBy(desc(conversations.updatedAt)).limit(200);
  return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
}
