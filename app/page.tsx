"use client";

import {
  handleAuthCallback, getUser, logout, onAuthChange, AUTH_EVENTS, type User,
} from "@netlify/identity";
import {
  ArrowRight, ArrowUp, AudioLines, BookOpen, Brain, Calculator, Camera, Check, ChevronDown, ChevronRight, CircleHelp, Code2,
  Compass, Copy, Download, Feather, FileText, Globe, ImagePlus, Images, Languages, Lightbulb, LoaderCircle, LogIn,
  MessageSquare, Mic, MoreHorizontal, PanelLeft, Paperclip, PenLine, Pencil, Plus, RotateCcw, Search, Settings, Sparkles,
  Square, Trash2, Volume2, VolumeX, Wand2, X, type LucideIcon,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import AuthDialog, { type AuthView } from "./auth-dialog";
import Butterfly from "./butterfly";
import CameraDialog from "./camera";
import {
  fileUrl, IMAGE_EXTENSIONS, isImageRequest, LANGUAGES, MAX_ATTACHMENTS, MAX_CONTEXT_MESSAGES, MAX_MESSAGE_LENGTH, MAX_UPLOAD_BYTES,
  MODELS, TOOLS, type Attachment, type ChatMode, type ConversationSummary, type Message, type ModelChoice, type StreamEvent,
  type ToolId, type UserSettings,
} from "./chat-config";
import {
  guestHistory, loadGuestSettings, loadRemoteSettings, remoteHistory, saveGuestSettings, saveRemoteSettings, uploadFile,
  type HistoryStore,
} from "./client-api";
import SettingsDialog from "./settings-dialog";
import { speak, stopSpeaking, useSpeechRecognition } from "./voice";

const MarkdownAnswer = lazy(() => import("./markdown-answer"));

type Account = { id: string; email?: string; name?: string };
type PendingFile = { key: string; name: string; kind: Attachment["kind"]; preview?: string; attachment?: Attachment; error?: string };
type StreamStatus = "thinking" | "searching" | "reading";

const TOOL_ICONS: Record<ToolId, LucideIcon> = { calculate: Calculator, code: Code2, translate: Languages, write: PenLine, summarize: FileText };

const starters = [
  { title: "Create an image", detail: "Bring a description to life", icon: ImagePlus, tone: "lilac", mode: "image", prompt: "A tiny glass greenhouse on the moon, filled with violet wildflowers, with Earth rising in the distance. Dreamy editorial illustration." },
  { title: "Learn something", detail: "Make a tricky topic click", icon: BookOpen, tone: "blue", mode: "chat", prompt: "Explain how black holes work using a simple analogy, then give me three surprising facts about them." },
  { title: "Write & polish", detail: "Find the right words", icon: Feather, tone: "violet", mode: "chat", prompt: "Help me write a short, warm follow-up email after a job interview. Give me a polished draft I can customize." },
  { title: "Make a plan", detail: "Turn an idea into next steps", icon: Compass, tone: "pink", mode: "chat", prompt: "Build a practical two-week plan for learning a new skill in 20 minutes a day, with a small milestone each week." },
  { title: "Search the web", detail: "Get current answers with sources", icon: Globe, tone: "blue", mode: "search", prompt: "What are the biggest tech news stories this week? Summarize each in one line with sources." },
  { title: "Write code", detail: "Build, debug, and explain", icon: Code2, tone: "violet", mode: "code", prompt: "Write a TypeScript function that debounces another function, with types and a short usage example." },
] as const;

const newId = () => crypto.randomUUID();
const shortTitle = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 60) || "New chat";

function BrandMark({ small = false, active = false }: { small?: boolean; active?: boolean }) {
  return <span className={`brand-mark${small ? " brand-mark-small" : ""}${active ? " is-active" : ""}`} aria-hidden="true"><Butterfly size={small ? 20 : 29} /></span>;
}

function Orbit() {
  return (
    <div className="orbit" aria-hidden="true">
      <svg viewBox="0 0 320 260" className="orbit-map" fill="none">
        <defs>
          <radialGradient id="orbit-halo">
            <stop stopColor="#963eff" stopOpacity=".27" />
            <stop offset="1" stopColor="#963eff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="orbit-line" x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="#b58aff" stopOpacity=".12" />
            <stop offset=".53" stopColor="#b58aff" stopOpacity=".64" />
            <stop offset="1" stopColor="#b58aff" stopOpacity=".18" />
          </linearGradient>
        </defs>
        <circle cx="160" cy="130" r="124" fill="url(#orbit-halo)" />
        <circle cx="160" cy="130" r="105" stroke="#ab83eb" strokeOpacity=".21" strokeDasharray="2 7" />
        <circle cx="160" cy="130" r="82" stroke="#ab83eb" strokeOpacity=".17" />
        <circle className="orbit-sweep" cx="160" cy="130" r="93" stroke="#c09bff" strokeOpacity=".8" strokeDasharray="35 549" />
        <path d="M160 11v238M30 130h260" stroke="#ab83eb" strokeOpacity=".14" strokeDasharray="3 5" />
        <ellipse cx="160" cy="130" rx="133" ry="36" transform="rotate(-24 160 130)" stroke="url(#orbit-line)" />
        <ellipse cx="160" cy="130" rx="120" ry="34" transform="rotate(30 160 130)" stroke="#ab83eb" strokeOpacity=".32" />
        <path d="M53 60v10m-5-5h10m218 118v12m-6-6h12m-57-159v8m-4-4h8" stroke="#ba92ff" strokeOpacity=".62" strokeLinecap="round" />
        <circle className="orbit-twinkle" cx="256" cy="74" r="4" fill="#d0b2ff" />
        <circle className="orbit-twinkle orbit-twinkle-late" cx="72" cy="178" r="3" fill="#a46bff" />
        <circle cx="221" cy="186" r="2" fill="#d0b2ff" fillOpacity=".72" />
      </svg>
      <div className="orbit-core"><Butterfly size={65} /></div>
      <span className="orbit-coordinate orbit-coordinate-top">+</span>
      <span className="orbit-coordinate orbit-coordinate-bottom">K / 01</span>
    </div>
  );
}

type StarterMode = (typeof starters)[number]["mode"];

function PromptCards({ onPick, limit }: { onPick: (prompt: string, mode: StarterMode) => void; limit?: number }) {
  return (
    <div className="prompt-grid">
      {starters.slice(0, limit).map(({ title, detail, icon: Icon, tone, prompt, mode }) => (
        <button className={`prompt-card${mode === "image" ? " prompt-card-image" : ""}`} key={title} type="button" onClick={() => onPick(prompt, mode)}>
          <span className={`prompt-icon ${tone}`}><Icon size={18} strokeWidth={1.8} /></span>
          <span className="prompt-copy"><strong>{title}</strong><small>{detail}</small></span>
          <ArrowRight className="prompt-arrow" size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button className="action-button" type="button" aria-label={label} title={label} onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
      } catch { /* clipboard unavailable */ }
    }}>{copied ? <Check size={15} /> : <Copy size={15} />}<span>{copied ? "Copied" : label}</span></button>
  );
}

function groupHistory(items: ConversationSummary[]) {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const groups: { label: string; items: ConversationSummary[] }[] = [
    { label: "Today", items: [] }, { label: "Yesterday", items: [] }, { label: "Previous 7 days", items: [] }, { label: "Older", items: [] },
  ];
  for (const item of items) {
    const time = new Date(item.updatedAt).getTime();
    const index = time >= startOfDay.getTime() ? 0 : time >= startOfDay.getTime() - day ? 1 : time >= startOfDay.getTime() - 7 * day ? 2 : 3;
    groups[index].items.push(item);
  }
  return groups.filter((group) => group.items.length);
}

/** Shrinks big photos (phone cameras) so they upload quickly and stay under the size limit. */
async function prepareImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 1_500_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

function kindOf(file: File): Attachment["kind"] {
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) return "pdf";
  return "text";
}

export default function Home() {
  // Account & settings
  const [account, setAccount] = useState<Account | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authView, setAuthView] = useState<AuthView | null>(null);
  const [inviteToken, setInviteToken] = useState<string>();
  const [settings, setSettings] = useState<UserSettings>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"profile" | "personalize" | "memory" | "voice">("profile");

  // Conversations
  const [history, setHistory] = useState<ConversationSummary[]>([]);
  const [historyFilter, setHistoryFilter] = useState("");
  const [conversationId, setConversationId] = useState(newId);
  const [title, setTitle] = useState("New chat");
  const [messages, setMessages] = useState<Message[]>([]);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);

  // Composer
  const [draft, setDraft] = useState("");
  const [composerMode, setComposerMode] = useState<ChatMode>("chat");
  const [tool, setTool] = useState<ToolId | null>(null);
  const [language, setLanguage] = useState("Spanish");
  const [webSearch, setWebSearch] = useState(false);
  const [model, setModel] = useState<ModelChoice>("smart");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [popover, setPopover] = useState<"attach" | "tools" | "model" | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Request state
  const [pending, setPending] = useState<ChatMode | null>(null);
  const [streamStatus, setStreamStatus] = useState<StreamStatus>("thinking");
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [toast, setToast] = useState("");
  const [lightbox, setLightbox] = useState<Message["image"] | null>(null);

  // Voice
  const recognition = useSpeechRecognition();
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceState, setVoiceState] = useState<"idle" | "listening" | "thinking" | "speaking">("idle");
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const voiceModeRef = useRef(false);

  // Layout
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"guide" | "prompts">("prompts");

  const requestRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const followThread = useRef(true);
  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const titleRef = useRef(title);
  titleRef.current = title;
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;
  const migratedFor = useRef<string | null>(null);

  const store: HistoryStore = account ? remoteHistory : guestHistory;
  const storeRef = useRef(store);
  storeRef.current = store;

  const isEmpty = messages.length === 0;
  const drawerOpen = isMobile && mobileMenuOpen;
  const uploading = files.some((f) => !f.attachment && !f.error);
  const readyFiles = files.filter((f) => f.attachment).map((f) => f.attachment!);
  const lastUserIndex = messages.findLastIndex((m) => m.role === "user");
  const lastUser = messages[lastUserIndex];
  const status = pending === "image" ? "Creating image"
    : pending ? (streamStatus === "searching" ? "Searching the web" : streamStatus === "reading" ? "Reading sources" : "Thinking")
      : "Ready to help";

  // ---------- Effects ----------
  useEffect(() => {
    const container = scrollRef.current;
    if (container && followThread.current) container.scrollTop = container.scrollHeight;
  }, [messages, pending, notice]);

  useEffect(() => () => {
    requestRef.current?.abort();
    stopSpeaking();
  }, []);

  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 760px)");
    function updateViewport() {
      setIsMobile(viewport.matches);
      if (!viewport.matches) setMobileMenuOpen(false);
    }
    updateViewport();
    viewport.addEventListener("change", updateViewport);
    return () => viewport.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!popover && !menuFor) return;
    const close = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest(".popover, .popover-trigger")) {
        setPopover(null);
        setMenuFor(null);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [popover, menuFor]);

  // Auto-grow the composer in browsers without CSS field-sizing.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || CSS.supports("field-sizing", "content")) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 200)}px`;
  }, [draft]);

  const signedIn = useCallback(async (user: User | null) => {
    if (!user) {
      setAccount(null);
      return;
    }
    setAccount({ id: user.id, email: user.email, name: user.name });
    if (migratedFor.current === user.id) return;
    migratedFor.current = user.id;
    // Move chats made as a guest into the account.
    const guestChats = await guestHistory.list();
    if (guestChats.length) {
      let moved = 0;
      for (const summary of guestChats) {
        const chat = await guestHistory.get(summary.id);
        if (!chat) continue;
        try {
          await remoteHistory.save(chat.id, chat.title, chat.messages);
          await guestHistory.remove(chat.id);
          moved++;
        } catch { /* keep it local */ }
      }
      if (moved) {
        setToast(`Moved ${moved} guest chat${moved === 1 ? "" : "s"} into your account.`);
        remoteHistory.list().then(setHistory).catch(() => undefined);
      }
    }
  }, []);

  // Auth: process email links, restore session, follow login/logout in other tabs.
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await handleAuthCallback();
        if (result?.type === "recovery") setAuthView("reset");
        if (result?.type === "invite") {
          setInviteToken(result.token);
          setAuthView("invite");
        }
        if (result?.type === "confirmation") setToast("Email confirmed. Welcome to KaydenGPT!");
        if (result?.type === "email_change") setToast("Email address updated.");
      } catch {
        if (/(token|access_token)=/.test(window.location.hash)) setToast("That link has expired or was already used.");
      }
      const user = await getUser();
      if (active) {
        await signedIn(user);
        setAuthReady(true);
      }
    })();
    const unsubscribe = onAuthChange((event, user) => {
      if (event === AUTH_EVENTS.LOGIN) void signedIn(user);
      if (event === AUTH_EVENTS.LOGOUT) {
        migratedFor.current = null;
        setAccount(null);
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [signedIn]);

  // Load settings and history whenever the account changes.
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    (async () => {
      const loaded = account ? await loadRemoteSettings().catch(() => ({} as UserSettings)) : loadGuestSettings();
      if (!active) return;
      setSettings(loaded);
      if (loaded.model) setModel(loaded.model);
      const list = await store.list().catch(() => []);
      if (active) setHistory(list);
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, authReady]);

  // ---------- Helpers ----------
  function focusComposer() {
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function persist(id: string, chatTitle: string, chatMessages: Message[]) {
    if (!chatMessages.length) return;
    const target = storeRef.current;
    setHistory((list) => [{ id, title: chatTitle, updatedAt: new Date().toISOString() }, ...list.filter((c) => c.id !== id)]);
    saveChain.current = saveChain.current
      .then(() => target.save(id, chatTitle, chatMessages))
      .catch(() => setToast("This chat couldn't be saved. Check your connection."));
  }

  function showDialog(mode: "guide" | "prompts") {
    setDialogMode(mode);
    dialogRef.current?.showModal();
  }

  function toggleSidebar() {
    if (isMobile) setMobileMenuOpen((open) => !open);
    else setSidebarCollapsed((collapsed) => !collapsed);
  }

  function closeDrawer() {
    setMobileMenuOpen(false);
    requestAnimationFrame(() => sidebarToggleRef.current?.focus());
  }

  function resetComposer() {
    setDraft("");
    setFiles([]);
    setNotice("");
  }

  function startNewChat() {
    requestRef.current?.abort();
    requestRef.current = null;
    stopSpeaking();
    setSpeakingId(null);
    followThread.current = false;
    setPending(null);
    setStreamingId(null);
    setMessages([]);
    setConversationId(newId());
    setTitle("New chat");
    resetComposer();
    setComposerMode("chat");
    setTool(null);
    setAnnouncement("New chat started.");
    setMobileMenuOpen(false);
    focusComposer();
  }

  async function openConversation(id: string) {
    if (id === conversationId && messages.length) {
      setMobileMenuOpen(false);
      return;
    }
    requestRef.current?.abort();
    requestRef.current = null;
    stopSpeaking();
    setPending(null);
    setStreamingId(null);
    setMobileMenuOpen(false);
    try {
      const chat = await store.get(id);
      if (!chat) {
        setToast("That chat no longer exists.");
        setHistory((list) => list.filter((c) => c.id !== id));
        return;
      }
      followThread.current = true;
      setConversationId(chat.id);
      setTitle(chat.title);
      setMessages(chat.messages.map((m) => ({ ...m, id: m.id ?? newId() })));
      resetComposer();
      const last = chat.messages.at(-1);
      setComposerMode(last?.role === "assistant" && last.image ? "image" : "chat");
      setAnnouncement(`Opened ${chat.title}.`);
    } catch {
      setToast("Couldn't open that chat. Try again.");
    }
  }

  async function renameConversation(id: string, value: string) {
    const next = shortTitle(value);
    setRenaming(null);
    setHistory((list) => list.map((c) => c.id === id ? { ...c, title: next } : c));
    if (id === conversationId) setTitle(next);
    try {
      await store.rename(id, next);
    } catch {
      setToast("Couldn't rename that chat.");
    }
  }

  async function deleteConversation(id: string) {
    setMenuFor(null);
    if (!confirm("Delete this chat? This can't be undone.")) return;
    setHistory((list) => list.filter((c) => c.id !== id));
    if (id === conversationId) startNewChat();
    try {
      await store.remove(id);
      setToast("Chat deleted.");
    } catch {
      setToast("Couldn't delete that chat.");
    }
  }

  async function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list).slice(0, Math.max(0, MAX_ATTACHMENTS - files.length));
    if (!incoming.length) {
      setToast(`You can attach up to ${MAX_ATTACHMENTS} files at a time.`);
      return;
    }
    for (const original of incoming) {
      const key = newId();
      const kind = kindOf(original);
      const preview = kind === "image" ? URL.createObjectURL(original) : undefined;
      setFiles((current) => [...current, { key, name: original.name, kind, preview }]);
      (async () => {
        try {
          const file = kind === "image" ? await prepareImage(original) : original;
          if (file.size > MAX_UPLOAD_BYTES) throw new Error("Files can be up to 4 MB.");
          const attachment = await uploadFile(file);
          setFiles((current) => current.map((f) => f.key === key ? { ...f, attachment } : f));
        } catch (error) {
          setFiles((current) => current.map((f) => f.key === key ? { ...f, error: error instanceof Error ? error.message : "Upload failed." } : f));
        }
      })();
    }
    focusComposer();
  }

  function onPickFiles(event: ChangeEvent<HTMLInputElement>) {
    if (event.target.files?.length) void addFiles(event.target.files);
    event.target.value = "";
    setPopover(null);
  }

  function openCamera() {
    setPopover(null);
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (!touch && typeof navigator.mediaDevices?.getUserMedia === "function") setCameraOpen(true);
    else cameraInput.current?.click();
  }

  function stopVoice() {
    voiceModeRef.current = false;
    setVoiceMode(false);
    setVoiceState("idle");
    setVoiceTranscript("");
    recognition.stop();
    stopSpeaking();
    setSpeakingId(null);
  }

  function speakReply(id: string, text: string, continueVoice = false) {
    setSpeakingId(id);
    if (continueVoice) setVoiceState("speaking");
    const started = speak(text, {
      voiceURI: settingsRef.current.voiceURI,
      rate: settingsRef.current.speechRate,
      onEnd: () => {
        setSpeakingId((current) => current === id ? null : current);
        if (continueVoice && voiceModeRef.current) listenForVoice();
      },
    });
    if (!started) setSpeakingId(null);
  }

  function listenForVoice() {
    setVoiceState("listening");
    setVoiceTranscript("");
    recognition.start({
      onText: (text) => setVoiceTranscript(text),
      onEnd: (text) => {
        if (!voiceModeRef.current) return;
        if (text) {
          setVoiceState("thinking");
          submit(text, { fromVoice: true });
        } else {
          setVoiceState("idle");
        }
      },
      onError: (message) => {
        setToast(message);
        setVoiceState("idle");
      },
    });
  }

  function startVoice() {
    if (!recognition.supported) {
      setToast("Voice conversations need speech recognition. Try Chrome, Edge, or Safari.");
      return;
    }
    stopSpeaking();
    voiceModeRef.current = true;
    setVoiceMode(true);
    listenForVoice();
  }

  function dictate() {
    if (recognition.listening) {
      recognition.stop();
      return;
    }
    const base = draft ? `${draft.trimEnd()} ` : "";
    recognition.start({
      onText: (text) => setDraft((base + text).slice(0, MAX_MESSAGE_LENGTH)),
      onError: (message) => setToast(message),
      onEnd: () => focusComposer(),
    });
  }

  // ---------- Sending ----------
  async function ask(thread: Message[], { fromVoice = false } = {}) {
    const prompt = thread.at(-1);
    if (requestRef.current || prompt?.role !== "user") return;
    const creatingImage = prompt.mode === "image";
    const controller = new AbortController();
    const chatId = conversationIdRef.current;
    const isFirstExchange = thread.filter((m) => m.role === "user").length === 1;
    let chatTitle = isFirstExchange ? shortTitle(prompt.content || prompt.attachments?.[0]?.name || "New chat") : titleRef.current;
    let persisted = false;
    requestRef.current = controller;
    followThread.current = true;
    stopSpeaking();
    setSpeakingId(null);
    setMessages(thread);
    setNotice("");
    setPending(creatingImage ? "image" : "chat");
    setStreamStatus(webSearch && !creatingImage ? "searching" : "thinking");
    if (isFirstExchange) setTitle(chatTitle);
    setAnnouncement(creatingImage ? "KaydenGPT is creating your image." : "KaydenGPT is working on your answer.");
    let finalThread: Message[] = thread;
    let failure = creatingImage ? "KaydenGPT couldn’t create an image right now. Try again in a moment." : "KaydenGPT couldn’t respond right now. Try again in a moment.";

    try {
      if (creatingImage) {
        // Refine the previous image when this is a follow-up, or use attached photos as references.
        const attachedImages = (prompt.attachments ?? []).filter((a) => a.kind === "image" && IMAGE_EXTENSIONS.has(a.mime));
        const previous = thread.slice(0, -1).findLast((m) => m.role === "assistant");
        const previousImage = previous?.image;
        const references = attachedImages.length ? attachedImages.map((a) => a.id) : previousImage ? [previousImage.id] : [];
        const response = await fetch("/api/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: prompt.content,
            references,
            previousPrompt: !attachedImages.length && previousImage ? previousImage.description : undefined,
          }),
          signal: controller.signal,
        });
        if (response.status === 429) failure = "KaydenGPT is busy right now. Wait a moment and try again.";
        if (response.status === 422) failure = "No image was created. Try changing your description.";
        if (!response.ok) throw new Error(failure);
        const result = await response.json() as { id: string; mime: string };
        if (controller.signal.aborted) return;
        // Keep the full running description so later edits stay faithful to it.
        const description = (previousImage && !attachedImages.length ? `${previousImage.description}. Then: ${prompt.content}` : prompt.content).slice(-1500);
        finalThread = [...thread, {
          id: newId(), role: "assistant", content: "Here’s your image.", image: { id: result.id, mime: result.mime, description },
        }];
        setMessages(finalThread);
        setAnnouncement("Image ready to view or download.");
        if (fromVoice && voiceModeRef.current) speakReply(finalThread.at(-1)!.id!, "Here's your image.", true);
        return;
      }

      const replyId = newId();
      setStreamingId(replyId);
      const s = settingsRef.current;
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: thread.slice(-MAX_CONTEXT_MESSAGES).map(({ sources: _sources, ...m }) => m),
          options: {
            model, webSearch, tool: prompt.tool, language: prompt.language, generateTitle: isFirstExchange,
            guestProfile: account ? undefined : { displayName: s.displayName, customInstructions: s.customInstructions },
          },
        }),
        signal: controller.signal,
      });
      if (response.status === 429) failure = "KaydenGPT is busy right now. Wait a moment and try again.";
      if (!response.ok || !response.body) throw new Error(failure);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let target = "";
      let shown = 0;
      let sources: Message["sources"];
      let done = false;
      let frame = 0;

      // Reveal text smoothly instead of in network-sized chunks.
      const render = () => {
        const backlog = target.length - shown;
        if (backlog > 0) shown += Math.max(2, Math.ceil(backlog / 10));
        if (shown > target.length) shown = target.length;
        const content = done ? target : target.slice(0, shown);
        if (content) setMessages([...thread, { id: replyId, role: "assistant", content, sources }]);
        if (!done || shown < target.length) frame = requestAnimationFrame(render);
      };
      frame = requestAnimationFrame(render);

      const finish = () => {
        done = true;
        cancelAnimationFrame(frame);
        finalThread = [...thread, { id: replyId, role: "assistant", content: target, sources }];
        setMessages(finalThread);
        setStreamingId(null);
        if (requestRef.current === controller) {
          requestRef.current = null;
          setPending(null);
        }
        setAnnouncement("Reply ready.");
        persisted = true;
        persist(chatId, chatTitle, finalThread);
        if (fromVoice && voiceModeRef.current) speakReply(replyId, target, true);
        else if (settingsRef.current.autoSpeak) speakReply(replyId, target);
      };

      try {
        while (!controller.signal.aborted) {
          const { value, done: streamDone } = await reader.read();
          buffer += decoder.decode(value, { stream: !streamDone });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line) as StreamEvent;
            if (event.type === "delta") {
              target += event.text;
              setStreamStatus("thinking");
            } else if (event.type === "status") setStreamStatus(event.status);
            else if (event.type === "sources") sources = event.sources;
            else if (event.type === "done") {
              if (!target.trim()) {
                failure = "KaydenGPT returned an empty reply. Try again.";
                throw new Error(failure);
              }
              finish();
            } else if (event.type === "title" && event.title) {
              chatTitle = event.title;
              setTitle((current) => (conversationIdRef.current === chatId ? event.title : current));
              persist(chatId, chatTitle, finalThread);
            } else if (event.type === "memory" && event.added.length) {
              setToast(`Memory updated: ${event.added[0]}${event.added.length > 1 ? ` (+${event.added.length - 1} more)` : ""}`);
            } else if (event.type === "error") {
              throw new Error(event.message);
            }
          }
          if (streamDone) break;
        }
      } finally {
        cancelAnimationFrame(frame);
        reader.releaseLock();
      }
      if (!done && !controller.signal.aborted) {
        if (target.trim()) setMessages([...thread, { id: replyId, role: "assistant", content: target, sources }]);
        finalThread = target.trim() ? [...thread, { id: replyId, role: "assistant", content: target, sources }] : thread;
        throw new Error(failure);
      }
    } catch {
      if (!controller.signal.aborted) {
        const partial = finalThread.at(-1)?.role === "assistant";
        setNotice(partial ? "The reply was interrupted. You can try again." : failure);
        setAnnouncement(creatingImage ? "KaydenGPT couldn’t create the image." : "KaydenGPT couldn’t finish the reply.");
        if (voiceModeRef.current) setVoiceState("idle");
      }
    } finally {
      setStreamingId(null);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPending(null);
      }
      // Stopped replies are saved by stop(); abandoned ones (new chat) keep the question.
      if (!persisted && !controller.signal.aborted) persist(chatId, chatTitle, finalThread);
    }
  }

  function submit(text = draft, { fromVoice = false } = {}) {
    const content = text.trim();
    if ((!content && (fromVoice || !readyFiles.length)) || requestRef.current || (uploading && !fromVoice)) return;
    // Image mode stays on until you switch back, so follow-up prompts keep refining the image.
    const mode: ChatMode = (composerMode === "image" && !fromVoice) || (isImageRequest(content) && !readyFiles.some((f) => f.kind !== "image")) ? "image" : "chat";
    if (mode === "image" && !content) {
      setToast("Describe what you want to create or change.");
      return;
    }
    const message: Message = { id: newId(), role: "user", content, mode };
    if (readyFiles.length && !fromVoice) message.attachments = readyFiles;
    if (mode === "chat" && tool) {
      message.tool = tool;
      if (tool === "translate") message.language = language;
    }
    if (mode === "image") setComposerMode("image");
    if (!fromVoice) {
      setDraft("");
      setFiles([]);
    }
    void ask([...messagesRef.current, message], { fromVoice });
  }

  function stop() {
    requestRef.current?.abort();
    requestRef.current = null;
    setPending(null);
    setStreamingId(null);
    const stoppedMessage = pending === "image" ? "Image request stopped." : "Response stopped.";
    setNotice(stoppedMessage);
    setAnnouncement(stoppedMessage);
    // Keep whatever was already written.
    persist(conversationIdRef.current, titleRef.current, messagesRef.current);
    focusComposer();
  }

  function retry() {
    if (lastUserIndex !== -1) void ask(messages.slice(0, lastUserIndex + 1));
  }

  function editLastPrompt() {
    if (lastUser?.role !== "user") return;
    setDraft(lastUser.content);
    setComposerMode(lastUser.mode === "image" ? "image" : "chat");
    setMessages(messages.slice(0, lastUserIndex));
    setNotice("");
    focusComposer();
  }

  function choosePrompt(prompt: string, mode: StarterMode) {
    dialogRef.current?.close();
    setMobileMenuOpen(false);
    setDraft(prompt);
    setComposerMode(mode === "image" ? "image" : "chat");
    setWebSearch(mode === "search");
    setTool(mode === "code" ? "code" : null);
    focusComposer();
  }

  function switchMode(mode: ChatMode) {
    // Switching modes never clears what you've typed.
    setComposerMode(mode);
    if (mode === "image") setTool(null);
    focusComposer();
  }

  async function saveSettings(next: UserSettings) {
    const saved = account ? await saveRemoteSettings(next) : (saveGuestSettings(next), next);
    setSettings(saved);
    if (saved.model) setModel(saved.model);
  }

  async function signOut() {
    try {
      await logout();
    } catch { /* cookies are cleared anyway */ }
    migratedFor.current = null;
    setAccount(null);
    setSettingsOpen(false);
    startNewChat();
    setToast("Signed out.");
  }

  const groupedHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    return groupHistory(q ? history.filter((c) => c.title.toLowerCase().includes(q)) : history);
  }, [history, historyFilter]);

  const displayName = settings.displayName || account?.name || account?.email?.split("@")[0];
  const activeModel = MODELS.find((m) => m.id === model)!;
  const placeholder = composerMode === "image"
    ? (messages.at(-1)?.image ? "Describe what to change, or a new image…" : "Describe the image you want to create…")
    : tool === "translate" ? `Text to translate into ${language}…`
      : tool ? `${TOOLS.find((t) => t.id === tool)?.detail}…`
        : webSearch ? "Search the web…" : "Message KaydenGPT…";

  // ---------- Render ----------
  return (
    <div className={`workspace${sidebarCollapsed ? " sidebar-collapsed" : ""}${mobileMenuOpen ? " mobile-menu-open" : ""}`} onKeyDown={(event) => {
      if (event.key === "Escape" && drawerOpen && !dialogRef.current?.open) closeDrawer();
    }}>
      <button className="mobile-overlay" type="button" aria-label="Close sidebar" onClick={closeDrawer} />
      <aside className="sidebar" id="workspace-sidebar" aria-label="Workspace sidebar" inert={isMobile ? !drawerOpen : sidebarCollapsed}>
        <div className="sidebar-inner">
          <div className="brand">
            <BrandMark />
            <div><div className="brand-name">Kayden<strong>GPT</strong></div><div className="brand-caption">THINK. MAKE. EXPLORE.</div></div>
          </div>

          <button type="button" className="new-chat" onClick={startNewChat}><Plus size={18} /> New chat</button>

          <div className="history-search">
            <Search size={14} />
            <input value={historyFilter} onChange={(e) => setHistoryFilter(e.target.value)} placeholder="Search chats" aria-label="Search chats" />
          </div>

          <nav className="sidebar-nav history" aria-label="Chat history">
            {!history.length && (
              <p className="history-empty">{account ? "Your chats will appear here." : "Chats are saved on this device. Sign in to sync them everywhere."}</p>
            )}
            {groupedHistory.map((group) => (
              <div key={group.label} className="history-group">
                <p className="nav-label">{group.label.toUpperCase()}</p>
                {group.items.map((chat) => (
                  <div key={chat.id} className={`history-item${chat.id === conversationId && messages.length ? " is-current" : ""}${menuFor === chat.id ? " menu-open" : ""}`}>
                    {renaming?.id === chat.id ? (
                      <form className="rename-form" onSubmit={(e) => { e.preventDefault(); void renameConversation(chat.id, renaming.value); }}>
                        <input autoFocus value={renaming.value} maxLength={120} aria-label="Chat title"
                          onChange={(e) => setRenaming({ id: chat.id, value: e.target.value })}
                          onBlur={() => void renameConversation(chat.id, renaming.value)}
                          onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setRenaming(null); } }} />
                      </form>
                    ) : (
                      <>
                        <button type="button" className="history-open" title={chat.title} aria-current={chat.id === conversationId ? "page" : undefined}
                          onClick={() => void openConversation(chat.id)}>
                          <MessageSquare size={15} /><span>{chat.title}</span>
                        </button>
                        <button type="button" className="history-more popover-trigger" aria-label={`Options for ${chat.title}`} aria-expanded={menuFor === chat.id}
                          onClick={() => setMenuFor(menuFor === chat.id ? null : chat.id)}><MoreHorizontal size={16} /></button>
                        {menuFor === chat.id && (
                          <div className="popover history-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setRenaming({ id: chat.id, value: chat.title }); }}><Pencil size={14} /> Rename</button>
                            <button type="button" role="menuitem" className="danger" onClick={() => void deleteConversation(chat.id)}><Trash2 size={14} /> Delete</button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </nav>

          <div className="sidebar-footer">
            <button className="nav-button" type="button" onClick={() => showDialog("prompts")}><Lightbulb size={17} /> Prompt ideas</button>
            <button className="nav-button guide-button" type="button" onClick={() => showDialog("guide")}><CircleHelp size={17} /> Quick guide <ChevronRight size={14} className="guide-arrow" /></button>
            {account ? (
              <button type="button" className="guest-card account-card" onClick={() => { setSettingsTab("profile"); setSettingsOpen(true); }}>
                <span className="guest-avatar">{(displayName || "?").charAt(0).toUpperCase()}</span>
                <span><strong>{displayName}</strong><small>{account.email}</small></span>
                <Settings size={16} className="account-gear" />
              </button>
            ) : (
              <div className="guest-card">
                <span className="guest-avatar">G</span>
                <span><strong>Guest</strong><small>Saved on this device</small></span>
                <button type="button" className="icon-button" aria-label="Settings" onClick={() => { setSettingsTab("personalize"); setSettingsOpen(true); }}><Settings size={16} /></button>
                <button type="button" className="sign-in-button" onClick={() => setAuthView("login")}><LogIn size={14} /> Sign in</button>
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className="main-panel" inert={drawerOpen}
        onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files); }}>
        <header className="topbar">
          <div className="breadcrumb">
            <button ref={sidebarToggleRef} className="icon-button sidebar-toggle" type="button" aria-label="Toggle sidebar" aria-controls="workspace-sidebar" aria-expanded={isMobile ? drawerOpen : !sidebarCollapsed} onClick={toggleSidebar}><PanelLeft size={19} /></button>
            <span className="breadcrumb-divider" />
            <div className="model-picker">
              <button type="button" className="model-button popover-trigger" aria-haspopup="menu" aria-expanded={popover === "model"} onClick={() => setPopover(popover === "model" ? null : "model")}>
                {model === "reason" ? <Brain size={15} /> : <Sparkles size={15} />}<span>KaydenGPT <em>{activeModel.label}</em></span><ChevronDown size={14} />
              </button>
              {popover === "model" && (
                <div className="popover model-menu" role="menu">
                  {MODELS.map((m) => (
                    <button key={m.id} type="button" role="menuitemradio" aria-checked={model === m.id} onClick={() => { setModel(m.id); setPopover(null); }}>
                      <span><strong>{m.label}</strong><small>{m.detail}</small></span>{model === m.id && <Check size={15} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {!isEmpty && <span className="topbar-title" title={title}>{title}</span>}
          </div>
          <div className="topbar-actions">
            <span className={`status-pill${pending ? " is-working" : ""}`}><span className="status-dot" />{status}</span>
            <button className="icon-button voice-launch" type="button" aria-label="Start voice conversation" title="Voice conversation" onClick={startVoice}><AudioLines size={18} /></button>
          </div>
        </header>

        <div className={`chat-scroll${isEmpty ? " welcome-scroll" : ""}`} ref={scrollRef} onScroll={(event) => {
          if (isEmpty) return;
          const container = event.currentTarget;
          followThread.current = container.scrollHeight - container.scrollTop - container.clientHeight < 96;
        }}>
          {isEmpty ? (
            <div className="welcome content-width">
              <div className="hero">
                <div className="hero-copy">
                  <p className="eyebrow"><Sparkles size={14} /> YOUR AI ASSISTANT</p>
                  <h1>{displayName ? <>Hey {displayName.split(" ")[0]},<br /></> : <>What’s on<br /></>}<span>{displayName ? "what’s next?" : "your mind?"}</span></h1>
                  <p className="hero-detail">Ask anything, search the web, analyze photos and documents, talk out loud, or turn an idea into a picture.</p>
                </div>
                <Orbit />
              </div>
              <section className="starter-section" aria-labelledby="starter-title">
                <h2 id="starter-title" className="section-label">START WITH AN IDEA</h2>
                <PromptCards onPick={choosePrompt} />
              </section>
            </div>
          ) : (
            <section className="thread content-width" aria-label="Conversation">
              {messages.map((message, index) => {
                const key = message.id ?? `${message.role}-${index}`;
                if (message.role === "user") {
                  const ToolIcon = message.tool ? TOOL_ICONS[message.tool] : null;
                  return (
                    <article className="user-message" aria-label="Your message" key={key}>
                      {message.mode === "image" && <span className="image-request-label"><ImagePlus size={13} /> Image request</span>}
                      {ToolIcon && <span className="image-request-label"><ToolIcon size={13} /> {TOOLS.find((t) => t.id === message.tool)?.label}{message.language ? ` → ${message.language}` : ""}</span>}
                      {!!message.attachments?.length && (
                        <div className="message-attachments">
                          {message.attachments.map((a) => a.kind === "image" ? (
                            <button type="button" key={a.id} className="attachment-thumb" onClick={() => setLightbox({ id: a.id, mime: a.mime, description: a.name })}>
                              <img src={fileUrl(a.id)} alt={a.name} loading="lazy" />
                            </button>
                          ) : (
                            <a key={a.id} className="file-chip" href={fileUrl(a.id)} target="_blank" rel="noopener noreferrer"><FileText size={15} /><span>{a.name}</span></a>
                          ))}
                        </div>
                      )}
                      {message.content && <p>{message.content}</p>}
                    </article>
                  );
                }
                const isStreaming = streamingId === message.id;
                const isLast = index === messages.length - 1;
                return (
                  <article className={`assistant-message${isStreaming ? " streaming" : ""}`} key={key} aria-label={message.image ? "Generated image" : "KaydenGPT reply"} aria-busy={isStreaming}>
                    <div className="message-author"><BrandMark small active={isStreaming} /> <strong>KaydenGPT</strong></div>
                    {message.image ? (
                      <figure className="image-result">
                        <button type="button" className="image-open" onClick={() => setLightbox(message.image)} aria-label="View full size">
                          <img src={fileUrl(message.image.id)} alt={`Generated image: ${message.image.description.slice(0, 180)}`} width={1024} height={1024} />
                        </button>
                        <figcaption>
                          <span><Sparkles size={14} /> AI-generated image</span>
                          <span className="image-actions">
                            {isLast && !pending && <button type="button" onClick={() => switchMode("image")}><Wand2 size={15} /> Edit</button>}
                            <a href={fileUrl(message.image.id)} download={`kaydengpt-image.${IMAGE_EXTENSIONS.get(message.image.mime) ?? "png"}`}><Download size={15} /> Download</a>
                          </span>
                        </figcaption>
                      </figure>
                    ) : (
                      <>
                        <div className="answer-text">
                          <Suspense fallback={<p className="stream-text">{message.content}</p>}>
                            <MarkdownAnswer content={message.content} streaming={isStreaming} />
                          </Suspense>
                        </div>
                        {!!message.sources?.length && !isStreaming && (
                          <div className="sources">
                            <span className="sources-label"><Globe size={13} /> Sources</span>
                            <div className="source-list">
                              {message.sources.map((source, i) => {
                                let host = source.url;
                                try { host = new URL(source.url).hostname.replace(/^www\./, ""); } catch { /* keep url */ }
                                return (
                                  <a key={source.url} className="source-chip" href={source.url} target="_blank" rel="noopener noreferrer" title={source.title}>
                                    <span className="source-index">{i + 1}</span><span className="source-text"><strong>{source.title}</strong><small>{host}</small></span>
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        {!isStreaming && (
                          <div className="answer-actions">
                            <CopyButton text={message.content} />
                            <button className="action-button" type="button" aria-label={speakingId === message.id ? "Stop reading" : "Read aloud"} onClick={() => {
                              if (speakingId === message.id) {
                                stopSpeaking();
                                setSpeakingId(null);
                              } else speakReply(message.id!, message.content);
                            }}>{speakingId === message.id ? <VolumeX size={15} /> : <Volume2 size={15} />}<span>{speakingId === message.id ? "Stop" : "Read aloud"}</span></button>
                            {isLast && !pending && <button className="action-button" type="button" onClick={retry}><RotateCcw size={15} /><span>Regenerate</span></button>}
                          </div>
                        )}
                      </>
                    )}
                  </article>
                );
              })}

              {pending === "chat" && messages.at(-1)?.role === "user" && (
                <div className="thinking">
                  <BrandMark small active />
                  <span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
                  <span className="shimmer-text">{streamStatus === "searching" ? "Searching the web" : streamStatus === "reading" ? "Reading sources" : model === "reason" ? "Reasoning it through" : "Thinking"}</span>
                </div>
              )}
              {pending === "image" && (
                <div className="image-loading">
                  <BrandMark active /><strong className="shimmer-text">{messages.findLast((m) => m.role === "assistant")?.image ? "Updating your image" : "Creating your image"}</strong><span>This can take a little longer than a chat reply.</span>
                </div>
              )}

              {notice && (
                <div className="notice"><span>{notice}</span><div className="notice-actions">
                  {lastUser?.role === "user" && <button type="button" onClick={editLastPrompt}><Pencil size={14} /> Edit prompt</button>}
                  <button type="button" onClick={retry}><RotateCcw size={14} /> Try again</button>
                </div></div>
              )}
            </section>
          )}
        </div>

        <footer className="composer-footer">
          <div className="content-width">
            <form className={`composer${composerMode === "image" ? " composer-image" : ""}`} onSubmit={(event) => { event.preventDefault(); submit(); }}>
              {(files.length > 0 || (tool && composerMode === "chat")) && (
                <div className="composer-chips">
                  {tool && composerMode === "chat" && (() => {
                    const Icon = TOOL_ICONS[tool];
                    return (
                      <span className="tool-chip">
                        <Icon size={14} /> {TOOLS.find((t) => t.id === tool)?.label}
                        {tool === "translate" && (
                          <select aria-label="Translate into" value={language} onChange={(e) => setLanguage(e.target.value)}>
                            {LANGUAGES.map((l) => <option key={l}>{l}</option>)}
                          </select>
                        )}
                        <button type="button" aria-label="Remove tool" onClick={() => setTool(null)}><X size={13} /></button>
                      </span>
                    );
                  })()}
                  {files.map((f) => (
                    <span key={f.key} className={`upload-chip${f.error ? " has-error" : ""}`} title={f.error || f.name}>
                      {f.preview ? <img src={f.preview} alt="" /> : <FileText size={18} />}
                      <span className="upload-name">{f.error || f.name}</span>
                      {!f.attachment && !f.error && <LoaderCircle size={14} className="spin" />}
                      <button type="button" aria-label={`Remove ${f.name}`} onClick={() => {
                        if (f.preview) URL.revokeObjectURL(f.preview);
                        setFiles((current) => current.filter((x) => x.key !== f.key));
                      }}><X size={13} /></button>
                    </span>
                  ))}
                </div>
              )}
              <label className="sr-only" htmlFor="message">{composerMode === "image" ? "Image description" : "Message KaydenGPT"}</label>
              <textarea id="message" ref={textareaRef} rows={1} maxLength={MAX_MESSAGE_LENGTH} placeholder={placeholder} value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onPaste={(event) => {
                  const pasted = Array.from(event.clipboardData.files);
                  if (pasted.length) {
                    event.preventDefault();
                    void addFiles(pasted);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && !isMobile) {
                    event.preventDefault();
                    submit();
                  }
                }} />
              <div className="composer-toolbar">
                <div className="composer-modes">
                  <div className="popover-anchor">
                    <button className="composer-icon popover-trigger" type="button" aria-label="Add photos and files" title="Add photos and files" aria-expanded={popover === "attach"} onClick={() => setPopover(popover === "attach" ? null : "attach")}><Plus size={18} /></button>
                    {popover === "attach" && (
                      <div className="popover attach-menu" role="menu">
                        <button type="button" role="menuitem" onClick={openCamera}><Camera size={16} /> Take a photo</button>
                        <button type="button" role="menuitem" onClick={() => photoInput.current?.click()}><Images size={16} /> Upload photos</button>
                        <button type="button" role="menuitem" onClick={() => fileInput.current?.click()}><Paperclip size={16} /> Upload PDF or document</button>
                      </div>
                    )}
                  </div>
                  <div className="mode-switch" role="group" aria-label="Composer mode">
                    <button className="composer-mode" type="button" aria-pressed={composerMode === "chat"} onClick={() => switchMode("chat")}><Sparkles size={15} /> <span>Ask anything</span></button>
                    <button className="composer-mode" type="button" aria-pressed={composerMode === "image"} onClick={() => switchMode("image")}><ImagePlus size={15} /> <span>Create image</span></button>
                  </div>
                  {composerMode === "chat" && (
                    <>
                      <button className="composer-mode" type="button" aria-pressed={webSearch} title="Search the web" onClick={() => setWebSearch((v) => !v)}><Globe size={15} /> <span>Search</span></button>
                      <div className="popover-anchor">
                        <button className="composer-mode popover-trigger" type="button" aria-pressed={!!tool} aria-expanded={popover === "tools"} onClick={() => setPopover(popover === "tools" ? null : "tools")}><Wand2 size={15} /> <span>Tools</span></button>
                        {popover === "tools" && (
                          <div className="popover tools-menu" role="menu">
                            {TOOLS.map((t) => {
                              const Icon = TOOL_ICONS[t.id];
                              return (
                                <button key={t.id} type="button" role="menuitemradio" aria-checked={tool === t.id} onClick={() => { setTool(tool === t.id ? null : t.id); setPopover(null); focusComposer(); }}>
                                  <Icon size={16} /><span><strong>{t.label}</strong><small>{t.detail}</small></span>{tool === t.id && <Check size={15} />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
                <div className="composer-controls">
                  {draft.length === MAX_MESSAGE_LENGTH && <span className="key-hint">Character limit reached</span>}
                  {recognition.supported && (
                    <button className={`composer-icon${recognition.listening && !voiceMode ? " is-listening" : ""}`} type="button" aria-label={recognition.listening ? "Stop dictation" : "Dictate"} title="Dictate" onClick={dictate}><Mic size={18} /></button>
                  )}
                  {pending ? <button className="send-button" type="button" aria-label={pending === "image" ? "Stop image request" : "Stop reply"} onClick={stop}><Square size={15} fill="currentColor" /></button> : (
                    <button className="send-button" type="submit" aria-label={composerMode === "image" ? "Generate image" : "Send message"} disabled={(!draft.trim() && !readyFiles.length) || uploading}>
                      {uploading ? <LoaderCircle size={19} className="spin" /> : composerMode === "image" ? <Wand2 size={19} /> : <ArrowUp size={21} strokeWidth={2.4} />}
                    </button>
                  )}
                </div>
              </div>
            </form>
            <p className="accuracy-note">KaydenGPT can make mistakes. Double-check important information.</p>
          </div>
        </footer>
        {dragging && <div className="drop-overlay"><Paperclip size={28} /><strong>Drop to attach</strong><span>Photos, PDFs, Word documents, and text files</span></div>}
        <div className="sr-only" role="status">{announcement}</div>
      </main>

      <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={onPickFiles} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={onPickFiles} />
      <input ref={fileInput} type="file" multiple hidden onChange={onPickFiles}
        accept=".pdf,.docx,.txt,.md,.csv,.json,.html,.xml,.yaml,.yml,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.swift,.kt,.sql,.sh,.log,application/pdf,text/*,image/*" />

      <dialog className="workspace-dialog" ref={dialogRef} aria-labelledby="dialog-title" onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}>
        <div className="dialog-content">
          <header className="dialog-header"><h2 id="dialog-title">{dialogMode === "prompts" ? "Prompt ideas" : "Quick guide"}</h2><button className="icon-button" type="button" aria-label="Close dialog" onClick={() => dialogRef.current?.close()}><X size={20} /></button></header>
          {dialogMode === "prompts" ? (
            <><p>Pick a starting point and make the prompt your own.</p><PromptCards onPick={choosePrompt} /></>
          ) : (
            <><p>Ask a question, paste a draft to improve, or talk through an idea. Add context about your goal and the kind of answer you want.</p><ul>
              <li><kbd>Enter</kbd> to send. <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line.</li>
              <li><strong>Create image</strong> stays on after each image, so you can keep refining it: try “make it night time”. Switch back to <strong>Ask anything</strong> to chat.</li>
              <li>Use <strong>+</strong> to take a photo, upload pictures, or attach PDFs and documents for KaydenGPT to analyze. You can also drag files in or paste images.</li>
              <li>Turn on <strong>Search</strong> for current information with sources, or pick a <strong>Tool</strong> to calculate, code, translate, write, or summarize.</li>
              <li>Tap the <strong>microphone</strong> to dictate, or the <strong>voice</strong> button at the top to have a spoken conversation.</li>
              <li>Pick <strong>Fast</strong>, <strong>Smart</strong>, or <strong>Deep reasoning</strong> from the model menu at the top.</li>
              <li>Sign in to sync chats, let KaydenGPT remember your preferences, and set custom instructions.</li>
            </ul></>
          )}
        </div>
      </dialog>

      {voiceMode && (
        <div className="voice-overlay" role="dialog" aria-modal="true" aria-label="Voice conversation" onKeyDown={(e) => { if (e.key === "Escape") stopVoice(); }}>
          <div className={`voice-orb is-${voiceState}`}><Butterfly size={70} /></div>
          <p className="voice-state">{{ idle: "Tap the mic to talk", listening: "Listening…", thinking: "Thinking…", speaking: "Speaking…" }[voiceState]}</p>
          <p className="voice-transcript">{voiceState === "listening" ? voiceTranscript : voiceState === "idle" ? "" : voiceTranscript}</p>
          <div className="voice-actions">
            <button type="button" className="voice-button" aria-label={voiceState === "listening" ? "Stop listening" : "Talk"} onClick={() => {
              if (voiceState === "listening") recognition.stop();
              else {
                stopSpeaking();
                listenForVoice();
              }
            }}>{voiceState === "listening" ? <Square size={20} fill="currentColor" /> : <Mic size={22} />}</button>
            <button type="button" className="voice-button end" aria-label="End voice conversation" onClick={stopVoice}><X size={22} /></button>
          </div>
        </div>
      )}

      {lightbox && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Image preview" onClick={() => setLightbox(null)} onKeyDown={(e) => { if (e.key === "Escape") setLightbox(null); }}>
          <img src={fileUrl(lightbox.id)} alt={lightbox.description} onClick={(e) => e.stopPropagation()} />
          <div className="lightbox-actions" onClick={(e) => e.stopPropagation()}>
            <a href={fileUrl(lightbox.id)} download={`kaydengpt-image.${IMAGE_EXTENSIONS.get(lightbox.mime) ?? "png"}`}><Download size={16} /> Download</a>
            <button type="button" autoFocus onClick={() => setLightbox(null)}><X size={16} /> Close</button>
          </div>
        </div>
      )}

      <CameraDialog open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(file) => void addFiles([file])} />
      <AuthDialog view={authView} inviteToken={inviteToken} onView={setAuthView} onClose={() => setAuthView(null)}
        onSignedIn={(user) => { setAuthView(null); void signedIn(user); setToast(`Signed in as ${user.email}`); }} />
      <SettingsDialog open={settingsOpen} initialTab={settingsTab} settings={settings} account={account}
        onSave={saveSettings} onClose={() => setSettingsOpen(false)}
        onSignIn={() => { setSettingsOpen(false); setAuthView("login"); }} onSignOut={signOut} />

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
