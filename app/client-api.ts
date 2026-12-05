"use client";

import type { ConversationSummary, Message, UserSettings } from "./chat-config";

export type StoredConversation = ConversationSummary & { messages: Message[] };

const GUEST_KEY = "kaydengpt-guest-chats";
const GUEST_SETTINGS_KEY = "kaydengpt-guest-settings";
const MAX_GUEST_CHATS = 40;

async function json<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error || "Something went wrong. Try again.");
  }
  return response.json() as Promise<T>;
}

function readGuest(): StoredConversation[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuest(chats: StoredConversation[]) {
  const sorted = [...chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, MAX_GUEST_CHATS);
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(sorted));
  } catch {
    // Storage full: keep the newest half.
    localStorage.setItem(GUEST_KEY, JSON.stringify(sorted.slice(0, Math.ceil(sorted.length / 2))));
  }
}

export type HistoryStore = {
  list(): Promise<ConversationSummary[]>;
  get(id: string): Promise<StoredConversation | null>;
  save(id: string, title: string, messages: Message[]): Promise<void>;
  rename(id: string, title: string): Promise<void>;
  remove(id: string): Promise<void>;
};

export const remoteHistory: HistoryStore = {
  list: async () => json<ConversationSummary[]>(await fetch("/api/conversations", { cache: "no-store" })),
  async get(id) {
    const response = await fetch(`/api/conversations/${id}`, { cache: "no-store" });
    if (response.status === 404) return null;
    return json<StoredConversation>(response);
  },
  async save(id, title, messages) {
    await json(await fetch(`/api/conversations/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, messages }),
    }));
  },
  async rename(id, title) {
    await json(await fetch(`/api/conversations/${id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }),
    }));
  },
  async remove(id) {
    await json(await fetch(`/api/conversations/${id}`, { method: "DELETE" }));
  },
};

export const guestHistory: HistoryStore = {
  list: async () => readGuest().map(({ id, title, updatedAt }) => ({ id, title, updatedAt })),
  get: async (id) => readGuest().find((chat) => chat.id === id) ?? null,
  async save(id, title, messages) {
    const chats = readGuest().filter((chat) => chat.id !== id);
    writeGuest([{ id, title, messages, updatedAt: new Date().toISOString() }, ...chats]);
  },
  async rename(id, title) {
    writeGuest(readGuest().map((chat) => chat.id === id ? { ...chat, title } : chat));
  },
  async remove(id) {
    writeGuest(readGuest().filter((chat) => chat.id !== id));
  },
};

export async function loadRemoteSettings() {
  return json<{ settings: UserSettings }>(await fetch("/api/profile", { cache: "no-store" })).then((r) => r.settings);
}

export async function saveRemoteSettings(settings: UserSettings) {
  return json<{ settings: UserSettings }>(await fetch("/api/profile", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings),
  })).then((r) => r.settings);
}

export function loadGuestSettings(): UserSettings {
  try {
    return JSON.parse(localStorage.getItem(GUEST_SETTINGS_KEY) || "{}") as UserSettings;
  } catch {
    return {};
  }
}

export function saveGuestSettings(settings: UserSettings) {
  localStorage.setItem(GUEST_SETTINGS_KEY, JSON.stringify(settings));
}

export type MemoryItem = { id: string; content: string; createdAt: string };

export const memoryApi = {
  list: async () => json<MemoryItem[]>(await fetch("/api/memories", { cache: "no-store" })),
  add: async (content: string) => json<MemoryItem>(await fetch("/api/memories", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
  })),
  remove: async (id: string) => { await json(await fetch(`/api/memories/${id}`, { method: "DELETE" })); },
  clear: async () => { await json(await fetch("/api/memories", { method: "DELETE" })); },
};

export async function uploadFile(file: File) {
  const form = new FormData();
  form.append("file", file);
  return json<import("./chat-config").Attachment>(await fetch("/api/files", { method: "POST", body: form }));
}
