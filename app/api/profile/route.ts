import { db } from "../../../db";
import { profiles } from "../../../db/schema";
import { MODELS, type UserSettings } from "../../chat-config";
import { currentUser, loadSettings, unauthorized } from "../../../lib/server";

function cleanSettings(value: unknown): UserSettings {
  const raw = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const settings: UserSettings = {};
  if (typeof raw.displayName === "string") settings.displayName = raw.displayName.trim().slice(0, 80);
  if (typeof raw.customInstructions === "string") settings.customInstructions = raw.customInstructions.trim().slice(0, 3000);
  if (typeof raw.memoryEnabled === "boolean") settings.memoryEnabled = raw.memoryEnabled;
  if (MODELS.some((m) => m.id === raw.model)) settings.model = raw.model as UserSettings["model"];
  if (typeof raw.voiceURI === "string") settings.voiceURI = raw.voiceURI.slice(0, 300);
  if (typeof raw.speechRate === "number" && raw.speechRate >= 0.5 && raw.speechRate <= 2) settings.speechRate = raw.speechRate;
  if (typeof raw.autoSpeak === "boolean") settings.autoSpeak = raw.autoSpeak;
  return settings;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return unauthorized();
  const settings = await loadSettings(user.id);
  return Response.json({ user, settings }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request) {
  const user = await currentUser();
  if (!user) return unauthorized();
  const body = await request.json().catch(() => null);
  const settings = { ...(await loadSettings(user.id)), ...cleanSettings(body) };
  await db.insert(profiles).values({ userId: user.id, settings })
    .onConflictDoUpdate({ target: profiles.userId, set: { settings, updatedAt: new Date() } });
  return Response.json({ settings });
}
