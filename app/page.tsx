"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { ArrowUp, Bot, Check, Copy, FileText, Globe2, Leaf, Menu, Sparkles, SquarePen, UserRound, X } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };

const starters = [
  { icon: Sparkles, title: "Explain something", prompt: "Explain a difficult topic in a simple way." },
  { icon: FileText, title: "Help me write", prompt: "Help me write something clear and engaging." },
  { icon: Globe2, title: "Explore an idea", prompt: "Help me explore an interesting new idea." },
  { icon: Bot, title: "Build something", prompt: "Help me plan and build a small project." }
];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, busy, error]);

  async function sendMessage(value: string) {
    const text = value.trim();
    if (!text || busy) return;

    const previous = messages;
    const next: Message[] = [...previous, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    if (inputRef.current) inputRef.current.style.height = "auto";

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "Unable to reach Lettuche AI. Please try again.");
      }
      if (!response.body) throw new Error("Your browser could not start the response stream.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let reply = "";
      try {
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          reply += decoder.decode(chunk, { stream: true });
          setMessages([...next, { role: "assistant", content: reply }]);
        }
      } finally {
        reader.releaseLock();
      }
      reply += decoder.decode();
      if (!reply.trim()) throw new Error("Lettuche AI returned an empty reply. Please try again.");
      setMessages([...next, { role: "assistant", content: reply }]);
    } catch (error) {
      setMessages(previous);
      setInput(text);
      setError(error instanceof Error ? error.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function newChat() {
    setMessages([]);
    setInput("");
    setError("");
    setCopied(null);
    setSidebarOpen(false);
    if (inputRef.current) inputRef.current.style.height = "auto";
    inputRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(input);
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function copyText(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied((current) => current === index ? null : current), 1400);
    } catch {
      setError("Could not copy the reply. You can select and copy the text instead.");
    }
  }

  return (
    <main className="app-shell">
      <aside id="chat-sidebar" className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark"><Leaf size={19} fill="currentColor" /></div>
          <span className="brand-name">lettuche<span>ai</span></span>
          <button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <button className="new-chat-button" onClick={newChat} disabled={busy}><SquarePen size={16} /> New chat</button>
        <div className="sidebar-bottom">
          <div className="profile-row">
            <div className="avatar"><UserRound size={16} /></div>
            <div className="profile-text"><strong>Guest session</strong><small>Chats aren’t saved.</small></div>
          </div>
        </div>
      </aside>

      {sidebarOpen && <button className="mobile-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close menu" />}
      <section className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu" aria-controls="chat-sidebar" aria-expanded={sidebarOpen}>
              <Menu size={19} />
            </button>
            <span className="topbar-context">AI ASSISTANT</span>
          </div>
          <div className="model-pill"><Sparkles size={14} /> Lettuche AI</div>
        </header>

        <div className={`conversation ${messages.length ? "has-messages" : ""}`}>
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-orb" aria-hidden="true">
                <div className="orb-ring ring-one" /><div className="orb-ring ring-two" />
                <div className="orb-core"><Leaf size={29} fill="currentColor" /></div>
                <Sparkles className="orb-sparkle sparkle-one" size={17} />
                <Sparkles className="orb-sparkle sparkle-two" size={12} />
              </div>
              <div className="eyebrow"><span /> A LITTLE MORE INTELLIGENCE, EVERY DAY</div>
              <h1>What’s on your <span>mind?</span></h1>
              <p className="welcome-copy">Ask a question, explore an idea, or get help with something you’re working on. Let’s figure it out together.</p>
              <div className="suggestion-grid">
                {starters.map(({ icon: Icon, title, prompt }) => (
                  <button className="suggestion-card" key={title} onClick={() => void sendMessage(prompt)}>
                    <span className="suggestion-icon"><Icon size={17} /></span>
                    <span><strong>{title}</strong><small>{prompt}</small></span>
                    <ArrowUp className="suggestion-arrow" size={15} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="message-list">
              <div className="conversation-label"><span className="label-line" /> CONVERSATION <span className="label-line" /></div>
              {messages.map((message, index) => (
                <article className={`message-row ${message.role}`} key={index}>
                  <div className={`message-avatar ${message.role}`}>
                    {message.role === "assistant" ? <Leaf size={16} fill="currentColor" /> : <UserRound size={16} />}
                  </div>
                  <div className="message-content">
                    <div className="message-author">{message.role === "assistant" ? "Lettuche AI" : "You"}</div>
                    <div className="message-text">{message.content}</div>
                    {message.role === "assistant" && message.content && !busy && (
                      <button className="copy-button" onClick={() => void copyText(message.content, index)}>
                        {copied === index ? <Check size={13} /> : <Copy size={13} />} {copied === index ? "Copied" : "Copy"}
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {busy && messages.at(-1)?.role === "user" && <div className="thinking-line" role="status"><span className="typing"><i /><i /><i /></span> Lettuche is thinking…</div>}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="composer-wrap">
          {error && <p className="form-error" role="alert">{error}</p>}
          <form className="composer" onSubmit={handleSubmit}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                event.target.style.height = "auto";
                event.target.style.height = `${Math.min(event.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={handleKey}
              placeholder="Message Lettuche AI..."
              aria-label="Message Lettuche AI"
              rows={1}
              readOnly={busy}
            />
            <div className="composer-footer">
              <div className="composer-hints"><span><span className="keycap">↵</span> send</span><span><span className="keycap">shift + ↵</span> new line</span></div>
              <button className="send-button" type="submit" disabled={!input.trim() || busy} aria-label="Send message">
                {busy ? <span className="send-spinner" /> : <ArrowUp size={19} />}
              </button>
            </div>
          </form>
          <p className="disclaimer">Lettuche AI can make mistakes. Check important information before relying on it.</p>
        </div>
        <footer className="bottom-footer"><span>© 2026 Lettuche AI</span></footer>
      </section>
    </main>
  );
}
