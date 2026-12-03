"use client";

import {
  ArrowRight, ArrowUp, BookOpen, Check, ChevronRight, CircleHelp, Compass, Copy, Download,
  Feather, ImagePlus, Lightbulb, MessageSquare, PanelLeft, Pencil, Plus, RotateCcw, Sparkles, Square, X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Butterfly from "./butterfly";
import { IMAGE_EXTENSIONS, isImageRequest, MAX_CONTEXT_MESSAGES, MAX_MESSAGE_LENGTH, type ChatMode, type Message } from "./chat-config";

const MarkdownAnswer = lazy(() => import("./markdown-answer"));

type GeneratedImage = { url: string; extension: string; description: string };
type WorkspaceMessage = Message & (
  { role: "user"; mode: ChatMode } | { role: "assistant"; image?: GeneratedImage }
);

const starters = [
  { title: "Create an image", detail: "Bring a description to life", icon: ImagePlus, tone: "lilac", mode: "image", prompt: "A tiny glass greenhouse on the moon, filled with violet wildflowers, with Earth rising in the distance. Dreamy editorial illustration." },
  { title: "Learn something", detail: "Make a tricky topic click", icon: BookOpen, tone: "blue", mode: "chat", prompt: "Explain how black holes work using a simple analogy, then give me three surprising facts about them." },
  { title: "Write & polish", detail: "Find the right words", icon: Feather, tone: "violet", mode: "chat", prompt: "Help me write a short, warm follow-up email after a job interview. Give me a polished draft I can customize." },
  { title: "Make a plan", detail: "Turn an idea into next steps", icon: Compass, tone: "pink", mode: "chat", prompt: "Build a practical two-week plan for learning a new skill in 20 minutes a day, with a small milestone each week." },
] as const;

function clearImages(urls: Set<string>) {
  for (const url of urls) URL.revokeObjectURL(url);
  urls.clear();
}

function BrandMark({ small = false }: { small?: boolean }) {
  return <span className={`brand-mark${small ? " brand-mark-small" : ""}`} aria-hidden="true"><Butterfly size={small ? 20 : 29} /></span>;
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

function PromptCards({ onPick }: { onPick: (prompt: string, mode: ChatMode) => void }) {
  return (
    <div className="prompt-grid">
      {starters.map(({ title, detail, icon: Icon, tone, prompt, mode }) => (
        <button className={`prompt-card${mode === "image" ? " prompt-card-image" : ""}`} key={title} type="button" onClick={() => onPick(prompt, mode)}>
          <span className={`prompt-icon ${tone}`}><Icon size={18} strokeWidth={1.8} /></span>
          <span className="prompt-copy"><strong>{title}</strong><small>{detail}</small></span>
          <ArrowRight className="prompt-arrow" size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

function CopyAnswer({ content }: { content: string }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (copyStatus !== "copied") return;
    const timer = window.setTimeout(() => setCopyStatus("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  return (
    <div className="answer-actions">
      <button className="copy-button" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(content);
          setCopyStatus("copied");
        } catch {
          setCopyStatus("failed");
        }
      }}>
        {copyStatus === "copied" ? <Check size={14} /> : <Copy size={14} />}
        {copyStatus === "copied" ? "Copied" : "Copy reply"}
      </button>
      {copyStatus === "failed" && <span role="status">Copy unavailable. You can select the text instead.</span>}
    </div>
  );
}

export default function Home() {
  const [messages, setMessages] = useState<WorkspaceMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [composerMode, setComposerMode] = useState<ChatMode>("chat");
  const [pending, setPending] = useState<ChatMode | null>(null);
  const [notice, setNotice] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"guide" | "prompts">("prompts");
  const requestRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement>(null);
  const newChatRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const followThread = useRef(true);
  const imageUrls = useRef(new Set<string>());

  const firstQuestion = messages.find((message) => message.role === "user")?.content;
  const lastQuestionIndex = messages.findLastIndex((message) => message.role === "user");
  const lastQuestion = messages[lastQuestionIndex];
  const isEmpty = messages.length === 0;
  const drawerOpen = isMobile && mobileMenuOpen;
  const status = pending === "image" ? "Creating image" : pending ? "Working on it" : "Ready to help";

  useEffect(() => {
    const container = scrollRef.current;
    if (container && followThread.current) container.scrollTop = container.scrollHeight;
  }, [messages, pending, notice]);

  useEffect(() => {
    const urls = imageUrls.current;
    return () => {
      requestRef.current?.abort();
      clearImages(urls);
    };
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
    if (drawerOpen) newChatRef.current?.focus();
  }, [drawerOpen]);

  function focusComposer() {
    if (drawerOpen) requestAnimationFrame(() => textareaRef.current?.focus());
    else textareaRef.current?.focus();
  }

  function choosePrompt(prompt: string, mode: ChatMode) {
    dialogRef.current?.close();
    setMobileMenuOpen(false);
    setDraft(prompt);
    setComposerMode(mode);
    focusComposer();
  }

  function showDialog(mode: "guide" | "prompts") {
    setDialogMode(mode);
    dialogRef.current?.showModal();
  }

  function toggleSidebar() {
    if (isMobile) {
      setMobileMenuOpen((open) => !open);
    } else {
      setSidebarCollapsed((collapsed) => !collapsed);
    }
  }

  function closeDrawer() {
    setMobileMenuOpen(false);
    requestAnimationFrame(() => sidebarToggleRef.current?.focus());
  }

  function startNewChat() {
    requestRef.current?.abort();
    requestRef.current = null;
    followThread.current = false;
    clearImages(imageUrls.current);
    setPending(null);
    setMessages([]);
    setDraft("");
    setComposerMode("chat");
    setNotice("");
    setAnnouncement("New chat started.");
    setMobileMenuOpen(false);
    focusComposer();
  }

  async function ask(history: WorkspaceMessage[]) {
    const prompt = history.at(-1);
    if (requestRef.current || prompt?.role !== "user") return;
    const creatingImage = prompt.mode === "image";
    const controller = new AbortController();
    requestRef.current = controller;
    followThread.current = true;
    setMessages(history);
    setNotice("");
    setPending(prompt.mode);
    setAnnouncement(creatingImage ? "KaydenGPT is creating your image." : "KaydenGPT is working on your answer.");
    let reply = "";
    let failure = creatingImage ? "KaydenGPT couldn’t create an image right now. Try again in a moment." : "KaydenGPT couldn’t respond right now. Try again in a moment.";

    try {
      const response = await fetch(creatingImage ? "/api/image" : "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(creatingImage ? { prompt: prompt.content } : {
          messages: history.slice(-MAX_CONTEXT_MESSAGES).map(({ role, content }) => ({ role, content: content.slice(0, MAX_MESSAGE_LENGTH) })),
        }),
        signal: controller.signal,
      });
      if (response.status === 429) failure = "KaydenGPT is busy right now. Wait a moment and try again.";
      if (creatingImage && response.status === 422) failure = "No image was created. Try changing your description.";
      if (!response.ok || !response.body) throw new Error(failure);

      if (creatingImage) {
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        const extension = IMAGE_EXTENSIONS.get(blob.type);
        if (!extension || !blob.size) throw new Error("Invalid image");
        const url = URL.createObjectURL(blob);
        imageUrls.current.add(url);
        setMessages([...history, { role: "assistant", content: "I created an image from your description.", image: {
          url, extension, description: prompt.content.slice(0, 180),
        } }]);
        setAnnouncement("Image ready to view or download.");
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      try {
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (controller.signal.aborted) break;
          reply += decoder.decode(value, { stream: !done });
          if (reply.trim()) setMessages([...history, { role: "assistant", content: reply }]);
          if (done) break;
        }
      } finally {
        reader.releaseLock();
      }
      if (!controller.signal.aborted && !reply.trim()) {
        failure = "KaydenGPT returned an empty reply. Try again.";
        throw new Error(failure);
      }
      if (!controller.signal.aborted) setAnnouncement("Reply ready.");
    } catch {
      if (!controller.signal.aborted) {
        setNotice(reply.trim() ? "The reply was interrupted. You can try again." : failure);
        setAnnouncement(creatingImage ? "KaydenGPT couldn’t create the image." : "KaydenGPT couldn’t finish the reply.");
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPending(null);
      }
    }
  }

  function send() {
    const content = draft.trim();
    if (!content || requestRef.current) return;
    const mode = composerMode === "image" || isImageRequest(content) ? "image" : "chat";
    setDraft("");
    setComposerMode("chat");
    void ask([...messages, { role: "user", content, mode }]);
  }

  function stop() {
    requestRef.current?.abort();
    requestRef.current = null;
    setPending(null);
    const stoppedMessage = pending === "image" ? "Image request stopped." : "Response stopped.";
    setNotice(stoppedMessage);
    setAnnouncement(stoppedMessage);
    focusComposer();
  }

  function retry() {
    if (lastQuestionIndex !== -1) void ask(messages.slice(0, lastQuestionIndex + 1));
  }

  function editImagePrompt() {
    if (lastQuestion?.role !== "user" || lastQuestion.mode !== "image") return;
    setDraft(lastQuestion.content);
    setComposerMode("image");
    focusComposer();
  }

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

          <button ref={newChatRef} type="button" className="new-chat" onClick={startNewChat}><Plus size={18} /> New chat</button>

          <nav className="sidebar-nav" aria-label="Workspace">
            <p className="nav-label">WORKSPACE</p>
            <div className="nav-current" aria-current="page" title={firstQuestion || "Current chat"}><MessageSquare size={17} /><span>{firstQuestion || "Current chat"}</span></div>
            <button className="nav-button" type="button" onClick={() => showDialog("prompts")}><Lightbulb size={17} /> Prompt ideas</button>
          </nav>

          <div className="sidebar-footer">
            <button className="nav-button guide-button" type="button" onClick={() => showDialog("guide")}><CircleHelp size={17} /> Quick guide <ChevronRight size={14} className="guide-arrow" /></button>
            <div className="guest-card"><span className="guest-avatar">G</span><span><strong>Guest session</strong><small>Chats aren’t saved</small></span></div>
          </div>
        </div>
      </aside>

      <main className="main-panel" inert={drawerOpen}>
        <header className="topbar">
          <div className="breadcrumb">
            <button ref={sidebarToggleRef} className="icon-button sidebar-toggle" type="button" aria-label="Toggle sidebar" aria-controls="workspace-sidebar" aria-expanded={isMobile ? drawerOpen : !sidebarCollapsed} onClick={toggleSidebar}><PanelLeft size={19} /></button>
            <span className="breadcrumb-divider" />
            <span className="breadcrumb-root">Workspace</span><ChevronRight size={14} className="breadcrumb-chevron" /><span className="breadcrumb-page">Chat</span>
          </div>
          <span className={`status-pill${pending ? " is-working" : ""}`}><span className="status-dot" />{status}</span>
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
                  <p className="eyebrow"><Sparkles size={14} /> YOUR CREATIVE WORKSPACE</p>
                  <h1>What’s on<br /><span>your mind?</span></h1>
                  <p className="hero-detail">Ask a question, work through a problem, or turn what you’re imagining into a picture.</p>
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
                const isAssistant = message.role === "assistant";
                const isStreaming = pending === "chat" && index === messages.length - 1;
                return isAssistant ? (
                  <article className="assistant-message" key={`${message.role}-${index}`} aria-label={message.image ? "Generated image" : "KaydenGPT reply"}>
                    <div className="message-author"><BrandMark small /> <strong>KaydenGPT</strong>{isStreaming && <span className="typing-cursor" />}</div>
                    {message.image ? (
                      <figure className="image-result">
                        <img src={message.image.url} alt={`Generated image: ${message.image.description}`} width={1024} height={1024} />
                        <figcaption><span><Sparkles size={14} /> AI-generated image</span><a href={message.image.url} download={`kaydengpt-image.${message.image.extension}`}><Download size={16} /> Download</a></figcaption>
                      </figure>
                    ) : (
                      <>
                        <div className="answer-text">
                          {isStreaming ? <p className="stream-text">{message.content}</p> : (
                            <Suspense fallback={<p className="stream-text">{message.content}</p>}><MarkdownAnswer content={message.content} /></Suspense>
                          )}
                        </div>
                        {!isStreaming && <CopyAnswer content={message.content} />}
                      </>
                    )}
                  </article>
                ) : (
                  <article className="user-message" aria-label="Your message" key={`${message.role}-${index}`}>
                    {message.mode === "image" && <span className="image-request-label"><ImagePlus size={13} /> Image request</span>}
                    <p>{message.content}</p>
                  </article>
                );
              })}

              {pending === "chat" && messages.at(-1)?.role === "user" && (
                <div className="thinking"><BrandMark small /><span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span><span>Thinking it through</span></div>
              )}
              {pending === "image" && (
                <div className="image-loading">
                  <BrandMark /><strong>Creating your image</strong><span>This can take a little longer than a chat reply.</span>
                </div>
              )}

              {notice && (
                <div className="notice"><span>{notice}</span><div className="notice-actions">
                  {lastQuestion?.role === "user" && lastQuestion.mode === "image" && <button type="button" onClick={editImagePrompt}><Pencil size={14} /> Edit prompt</button>}
                  <button type="button" onClick={retry}><RotateCcw size={14} /> Try again</button>
                </div></div>
              )}
            </section>
          )}
        </div>

        <footer className="composer-footer">
          <div className="content-width">
            <form className={`composer${composerMode === "image" ? " composer-image" : ""}`} onSubmit={(event) => { event.preventDefault(); send(); }}>
              <label className="sr-only" htmlFor="message">{composerMode === "image" ? "Image description" : "Message KaydenGPT"}</label>
              <textarea id="message" ref={textareaRef} rows={1} maxLength={MAX_MESSAGE_LENGTH} placeholder={composerMode === "image" ? "Describe the image you want to create…" : "Message KaydenGPT…"} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  send();
                }
              }} />
              <div className="composer-toolbar">
                <div className="composer-modes" role="group" aria-label="Composer mode">
                  <button className="composer-mode" type="button" aria-pressed={composerMode === "chat"} onClick={() => { setComposerMode("chat"); focusComposer(); }}><Sparkles size={15} /> Ask anything</button>
                  <button className="composer-mode" type="button" aria-pressed={composerMode === "image"} onClick={() => { setComposerMode("image"); focusComposer(); }}><ImagePlus size={15} /> Create image</button>
                </div>
                <div className="composer-controls">
                  {draft.length === MAX_MESSAGE_LENGTH && <span className="key-hint">Character limit reached</span>}
                  {pending ? <button className="send-button" type="button" aria-label={pending === "image" ? "Stop image request" : "Stop reply"} onClick={stop}><Square size={15} fill="currentColor" /></button> : (
                    <button className="send-button" type="submit" aria-label={composerMode === "image" ? "Generate image" : "Send message"} disabled={!draft.trim()}><ArrowUp size={21} strokeWidth={2.4} /></button>
                  )}
                </div>
              </div>
            </form>
            <p className="accuracy-note">KaydenGPT can make mistakes. Double-check important information.</p>
          </div>
        </footer>
        <div className="sr-only" role="status">{announcement}</div>
      </main>

      <dialog className="workspace-dialog" ref={dialogRef} aria-labelledby="dialog-title" onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}>
        <div className="dialog-content">
          <header className="dialog-header"><h2 id="dialog-title">{dialogMode === "prompts" ? "Prompt ideas" : "Quick guide"}</h2><button className="icon-button" type="button" aria-label="Close dialog" onClick={() => dialogRef.current?.close()}><X size={20} /></button></header>
          {dialogMode === "prompts" ? (
            <><p>Pick a starting point and make the prompt your own.</p><PromptCards onPick={choosePrompt} /></>
          ) : (
            <><p>Ask a question, paste a draft to improve, or talk through an idea. Add context about your goal and the kind of answer you want.</p><ul><li><kbd>Enter</kbd> to send. <kbd>Shift</kbd> + <kbd>Enter</kbd> for a new line.</li><li>Ask a follow-up to build on the conversation.</li><li>Choose <strong>Create image</strong>, describe a scene, and download the result.</li><li>Use <strong>New chat</strong> to start over. Guest chats and images aren’t saved.</li></ul></>
          )}
        </div>
      </dialog>
    </div>
  );
}
