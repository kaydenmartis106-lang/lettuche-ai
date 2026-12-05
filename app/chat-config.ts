export type ChatMode = "chat" | "image";
export type ModelChoice = "fast" | "smart" | "reason";
export type ToolId = "calculate" | "code" | "translate" | "write" | "summarize";

export type Attachment = {
  id: string;
  kind: "image" | "pdf" | "text";
  name: string;
  mime: string;
  size: number;
};

export type Source = { url: string; title: string };
export type GeneratedImage = { id: string; mime: string; description: string };

export type Message = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  mode?: ChatMode;
  tool?: ToolId;
  language?: string;
  attachments?: Attachment[];
  image?: GeneratedImage;
  sources?: Source[];
};

export type ChatOptions = {
  model?: ModelChoice;
  webSearch?: boolean;
  tool?: ToolId;
  language?: string;
  generateTitle?: boolean;
  guestProfile?: { displayName?: string; customInstructions?: string };
};

export const MODELS: { id: ModelChoice; label: string; detail: string }[] = [
  { id: "fast", label: "Fast", detail: "Quick everyday answers" },
  { id: "smart", label: "Smart", detail: "Best for most tasks" },
  { id: "reason", label: "Deep reasoning", detail: "Thinks longer on hard problems" },
];

export type ConversationSummary = { id: string; title: string; updatedAt: string };

export type UserSettings = {
  displayName?: string;
  customInstructions?: string;
  memoryEnabled?: boolean;
  model?: ModelChoice;
  voiceURI?: string;
  speechRate?: number;
  autoSpeak?: boolean;
};

export type StreamEvent =
  | { type: "status"; status: "thinking" | "searching" | "reading" }
  | { type: "delta"; text: string }
  | { type: "sources"; sources: Source[] }
  | { type: "done" }
  | { type: "title"; title: string }
  | { type: "memory"; added: string[] }
  | { type: "error"; message: string };

export const IMAGE_EXTENSIONS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

export const TOOLS: { id: ToolId; label: string; detail: string }[] = [
  { id: "calculate", label: "Calculate", detail: "Math, conversions, step-by-step" },
  { id: "code", label: "Code", detail: "Write, debug, and explain code" },
  { id: "translate", label: "Translate", detail: "Translate into another language" },
  { id: "write", label: "Write", detail: "Draft and polish any text" },
  { id: "summarize", label: "Summarize", detail: "Condense text, files, or pages" },
];

export const LANGUAGES = [
  "English", "Spanish", "French", "German", "Italian", "Portuguese", "Chinese (Simplified)", "Japanese",
  "Korean", "Arabic", "Hindi", "Russian", "Turkish", "Dutch", "Polish", "Vietnamese", "Tagalog", "Haitian Creole",
];

export const MAX_MESSAGE_LENGTH = 8_000;
export const MAX_REPLY_LENGTH = 100_000;
export const MAX_CONTEXT_MESSAGES = 24;
export const MAX_ATTACHMENTS = 6;
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_STORED_MESSAGES = 400;

export const fileUrl = (id: string) => `/api/files/${id}`;

export function isImageRequest(content: string) {
  const command = content.replace(/^(?:please\s+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?/i, "");
  return /^(?:draw|paint|illustrate|sketch)\s+(?!how\b|why\b|what\b|(?:a |an |the )?(?:conclusion|comparison|parallel|inference|distinction|difference|attention)\b)/i.test(command)
    || /^(?:create|generate|make|design)\s+(?:me\s+)?(?:(?:a|an|the)\s+)?(?:image|picture|illustration|drawing|painting|photo|poster|wallpaper|logo)(?:\s+(?:of|for|with|showing|featuring|that)\b|\s*:|\s*[.?!]?\s*$)/i.test(command);
}
