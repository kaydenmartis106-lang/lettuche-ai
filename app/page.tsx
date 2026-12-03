"use client";

import { useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: "Hey! I'm Lettuche AI. How can I help you today?",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function sendMessage() {
    const text = input.trim();
    if (!text || loading) return;

    const updatedMessages: Message[] = [
      ...messages,
      { role: "user", content: text },
    ];

    setMessages(updatedMessages);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: updatedMessages,
        }),
      });

      if (!response.ok) {
        throw new Error("Chat request failed");
      }

      const data = await response.json();

      const reply =
        typeof data === "string"
          ? data
          : data.reply || data.message || data.output_text ||
            data.content || "I couldn't generate a response.";

      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: reply },
      ]);
    } catch {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#080610] text-white flex flex-col">
      <header className="border-b border-purple-900/40 p-5 flex justify-between items-center">
        <h1 className="text-2xl font-bold tracking-tight">
          <span className="text-purple-400">Lettuche</span> AI
        </h1>
        <span className="text-xs text-green-400">● Online</span>
      </header>

      <section className="flex-1 w-full max-w-4xl mx-auto p-4 flex flex-col">
        <div className="text-center py-10">
          <h2 className="text-4xl font-bold mb-3">
            Your AI. Your world.
          </h2>
          <p className="text-gray-400">
            Welcome to your personal AI assistant.
          </p>
        </div>

        <div className="flex-1 space-y-5 pb-6">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex ${
                message.role === "user"
                  ? "justify-end"
                  : "justify-start"
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl p-4 ${
                  message.role === "user"
                    ? "bg-purple-600"
                    : "bg-[#191426] border border-purple-900/40"
                }`}
              >
                <p className="text-sm whitespace-pre-wrap">
                  {message.content}
                </p>
              </div>
            </div>
          ))}

          {loading && (
            <p className="text-purple-400 text-sm">
              Lettuche AI is thinking...
            </p>
          )}
        </div>

        <div className="sticky bottom-0 bg-[#080610] py-4">
          <div className="flex gap-3 rounded-2xl border border-purple-700/50 bg-[#151020] p-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendMessage();
              }}
              placeholder="Message Lettuche AI..."
              className="flex-1 bg-transparent outline-none text-white placeholder-gray-500 px-2"
            />

            <button
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              className="bg-purple-600 hover:bg-purple-500 disabled:opacity-40 rounded-xl px-5 py-3 font-semibold"
            >
              Send
            </button>
          </div>
          <p className="text-center text-xs text-gray-600 mt-3">
            Powered by Lettuche AI
          </p>
        </div>
      </section>
    </main>
  );
}
