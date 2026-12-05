"use client";

import { Brain, LogOut, Plus, SlidersHorizontal, Trash2, UserRound, Volume2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { MODELS, type UserSettings } from "./chat-config";
import { memoryApi, type MemoryItem } from "./client-api";
import { speak, useVoices } from "./voice";

type Tab = "profile" | "personalize" | "memory" | "voice";

export default function SettingsDialog({ open, initialTab = "profile", settings, account, onSave, onClose, onSignIn, onSignOut }: {
  open: boolean;
  initialTab?: Tab;
  settings: UserSettings;
  account: { email?: string; name?: string } | null;
  onSave: (settings: UserSettings) => Promise<void>;
  onClose: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [memories, setMemories] = useState<MemoryItem[] | null>(null);
  const [newMemory, setNewMemory] = useState("");
  const [memoryError, setMemoryError] = useState("");
  const voices = useVoices();

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setDraft(settings);
    setMessage("");
  }, [open, initialTab, settings]);

  useEffect(() => {
    if (!open || tab !== "memory" || !account) return;
    setMemoryError("");
    memoryApi.list().then(setMemories).catch((e: Error) => setMemoryError(e.message));
  }, [open, tab, account]);

  if (!open) return null;

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      await onSave(draft);
      setMessage("Saved");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  async function addMemory() {
    const content = newMemory.trim();
    if (!content) return;
    try {
      const item = await memoryApi.add(content);
      setMemories((list) => [...(list ?? []), item]);
      setNewMemory("");
    } catch (e) {
      setMemoryError(e instanceof Error ? e.message : "Couldn't add memory.");
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof UserRound }[] = [
    { id: "profile", label: "Profile", icon: UserRound },
    { id: "personalize", label: "Personalize", icon: SlidersHorizontal },
    { id: "memory", label: "Memory", icon: Brain },
    { id: "voice", label: "Voice", icon: Volume2 },
  ];
  const englishFirst = [...voices].sort((a, b) => Number(b.lang.startsWith("en")) - Number(a.lang.startsWith("en")) || a.name.localeCompare(b.name));

  return (
    <div className="modal-layer" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title"
        onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
        <header className="settings-header">
          <h2 id="settings-title">Settings</h2>
          <button className="icon-button" type="button" aria-label="Close settings" onClick={onClose}><X size={19} /></button>
        </header>
        <div className="settings-body">
          <nav className="settings-tabs" aria-label="Settings sections">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}><Icon size={16} />{label}</button>
            ))}
          </nav>

          <div className="settings-panel">
            {tab === "profile" && (
              <>
                {account ? (
                  <div className="account-row">
                    <span className="avatar">{(draft.displayName || account.name || account.email || "?").charAt(0).toUpperCase()}</span>
                    <div><strong>{account.name || draft.displayName || "Your account"}</strong><small>{account.email}</small></div>
                    <button className="ghost-button" type="button" onClick={onSignOut}><LogOut size={15} /> Sign out</button>
                  </div>
                ) : (
                  <div className="account-row guest">
                    <span className="avatar">G</span>
                    <div><strong>Guest</strong><small>Chats are saved on this device only.</small></div>
                    <button className="primary-button small" type="button" onClick={onSignIn}>Sign in</button>
                  </div>
                )}
                <label className="field">What should KaydenGPT call you?
                  <input value={draft.displayName ?? ""} maxLength={80} placeholder="Your name"
                    onChange={(e) => setDraft({ ...draft, displayName: e.target.value })} />
                </label>
              </>
            )}

            {tab === "personalize" && (
              <>
                <label className="field">Custom instructions
                  <small>Anything KaydenGPT should always know or do. For example: “I'm a high-school student. Keep answers simple and use examples.”</small>
                  <textarea rows={6} maxLength={3000} value={draft.customInstructions ?? ""}
                    onChange={(e) => setDraft({ ...draft, customInstructions: e.target.value })} />
                </label>
                <fieldset className="field">
                  <legend>Default model</legend>
                  <div className="choice-grid">
                    {MODELS.map((model) => (
                      <button key={model.id} type="button" className="choice" aria-pressed={(draft.model ?? "smart") === model.id}
                        onClick={() => setDraft({ ...draft, model: model.id })}>
                        <strong>{model.label}</strong><small>{model.detail}</small>
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            )}

            {tab === "memory" && (
              account ? (
                <>
                  <label className="switch-row">
                    <span><strong>Remember things about me</strong><small>KaydenGPT notes useful preferences and facts from your chats and uses them in future conversations.</small></span>
                    <input type="checkbox" role="switch" checked={draft.memoryEnabled !== false}
                      onChange={(e) => setDraft({ ...draft, memoryEnabled: e.target.checked })} />
                  </label>
                  <div className="memory-list">
                    {memories === null && !memoryError && <p className="muted">Loading memories…</p>}
                    {memories?.length === 0 && <p className="muted">Nothing remembered yet. Tell KaydenGPT about yourself, or add a memory below.</p>}
                    {memories?.map((memory) => (
                      <div className="memory-item" key={memory.id}>
                        <span>{memory.content}</span>
                        <button className="icon-button" type="button" aria-label={`Forget: ${memory.content}`} onClick={async () => {
                          await memoryApi.remove(memory.id).catch(() => undefined);
                          setMemories((list) => list?.filter((m) => m.id !== memory.id) ?? null);
                        }}><Trash2 size={15} /></button>
                      </div>
                    ))}
                  </div>
                  <form className="memory-add" onSubmit={(e) => { e.preventDefault(); void addMemory(); }}>
                    <input value={newMemory} maxLength={300} placeholder="Add a memory, e.g. “Prefers metric units”" onChange={(e) => setNewMemory(e.target.value)} />
                    <button className="ghost-button" type="submit" disabled={!newMemory.trim()}><Plus size={15} /> Add</button>
                  </form>
                  {memoryError && <p className="form-error">{memoryError}</p>}
                  {!!memories?.length && (
                    <button className="danger-link" type="button" onClick={async () => {
                      if (!confirm("Forget everything KaydenGPT remembers about you?")) return;
                      await memoryApi.clear().catch(() => undefined);
                      setMemories([]);
                    }}>Clear all memories</button>
                  )}
                </>
              ) : (
                <div className="empty-panel">
                  <Brain size={28} />
                  <p>Sign in so KaydenGPT can remember your preferences across conversations and devices.</p>
                  <button className="primary-button small" type="button" onClick={onSignIn}>Sign in</button>
                </div>
              )
            )}

            {tab === "voice" && (
              <>
                <label className="field">Voice
                  <select value={draft.voiceURI ?? ""} onChange={(e) => setDraft({ ...draft, voiceURI: e.target.value || undefined })}>
                    <option value="">System default</option>
                    {englishFirst.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}
                  </select>
                </label>
                <label className="field">Speaking speed: {(draft.speechRate ?? 1).toFixed(1)}×
                  <input type="range" min={0.5} max={2} step={0.1} value={draft.speechRate ?? 1}
                    onChange={(e) => setDraft({ ...draft, speechRate: Number(e.target.value) })} />
                </label>
                <button className="ghost-button" type="button" onClick={() => speak("Hi! I'm KaydenGPT. This is how I sound.", { voiceURI: draft.voiceURI, rate: draft.speechRate })}>
                  <Volume2 size={15} /> Preview voice
                </button>
                <label className="switch-row">
                  <span><strong>Read replies aloud</strong><small>Speak every reply automatically, not just in voice conversations.</small></span>
                  <input type="checkbox" role="switch" checked={draft.autoSpeak === true}
                    onChange={(e) => setDraft({ ...draft, autoSpeak: e.target.checked })} />
                </label>
              </>
            )}
          </div>
        </div>
        <footer className="settings-footer">
          {message && <span role="status">{message}</span>}
          <button className="ghost-button" type="button" onClick={onClose}>Close</button>
          <button className="primary-button small" type="button" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button>
        </footer>
      </section>
    </div>
  );
}
