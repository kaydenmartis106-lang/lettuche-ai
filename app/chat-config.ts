export type Message = {
  role: "user" | "assistant";
  content: string;
};

export type ChatMode = "chat" | "image";

export const IMAGE_EXTENSIONS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
]);

export const MAX_MESSAGE_LENGTH = 8_000;
export const MAX_CONTEXT_MESSAGES = 19;

export function isImageRequest(content: string) {
  const command = content.replace(/^(?:please\s+)?(?:(?:can|could|would|will) you\s+(?:please\s+)?)?/i, "");
  return /^(?:draw|paint|illustrate|sketch)\s+(?!how\b|why\b|what\b|(?:a |an |the )?(?:conclusion|comparison|parallel|inference|distinction|difference|attention)\b)/i.test(command)
    || /^(?:create|generate|make|design)\s+(?:me\s+)?(?:(?:a|an|the)\s+)?(?:image|picture|illustration|drawing|painting|photo|poster|wallpaper|logo)(?:\s+(?:of|for|with|showing|featuring|that)\b|\s*:|\s*[.?!]?\s*$)/i.test(command);
}
