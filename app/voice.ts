"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function getRecognitionClass(): (new () => Recognition) | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export type ListenHandlers = {
  onText?: (text: string, isFinal: boolean) => void;
  onEnd?: (finalText: string) => void;
  onError?: (message: string) => void;
};

/** Browser speech-to-text. Stops automatically after a pause. */
export function useSpeechRecognition() {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);

  useEffect(() => setSupported(Boolean(getRecognitionClass())), []);
  useEffect(() => () => recognitionRef.current?.abort(), []);

  const stop = useCallback(() => recognitionRef.current?.stop(), []);

  const start = useCallback((handlers: ListenHandlers) => {
    const Recognition = getRecognitionClass();
    if (!Recognition) {
      handlers.onError?.("Voice input isn't supported in this browser. Try Chrome, Edge, or Safari.");
      return;
    }
    recognitionRef.current?.abort();
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    let finalText = "";
    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) finalText += result[0].transcript;
        else interim += result[0].transcript;
      }
      handlers.onText?.((finalText + interim).trim(), !interim);
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      handlers.onError?.(event.error === "not-allowed" || event.error === "service-not-allowed"
        ? "Microphone access was blocked. Allow it in your browser settings to talk to KaydenGPT."
        : "Voice input stopped unexpectedly. Try again.");
    };
    recognition.onend = () => {
      setListening(false);
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      handlers.onEnd?.(finalText.trim());
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      handlers.onError?.("Couldn't start the microphone. Try again.");
    }
  }, []);

  return { supported, listening, start, stop };
}

/** Removes Markdown so replies sound natural when read aloud. */
export function speakableText(markdown: string) {
  return markdown
    .replace(/```[\s\S]*?```/g, " (code block omitted) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\(\[([^\]]+)\]\([^)]*\)\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/[*_~|]+/g, "")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

export function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const update = () => setVoices(speechSynthesis.getVoices());
    update();
    speechSynthesis.addEventListener("voiceschanged", update);
    return () => speechSynthesis.removeEventListener("voiceschanged", update);
  }, []);
  return voices;
}

export type SpeakOptions = { voiceURI?: string; rate?: number; onEnd?: () => void };

export function speak(text: string, { voiceURI, rate = 1, onEnd }: SpeakOptions = {}) {
  if (typeof speechSynthesis === "undefined") {
    onEnd?.();
    return false;
  }
  speechSynthesis.cancel();
  const clean = speakableText(text);
  if (!clean) {
    onEnd?.();
    return false;
  }
  // Long text is split into sentences: some browsers cut off very long utterances.
  const chunks = clean.match(/[^.!?]+[.!?]*\s*/g)?.reduce<string[]>((acc, sentence) => {
    const last = acc.at(-1);
    if (last && last.length + sentence.length < 220) acc[acc.length - 1] = last + sentence;
    else acc.push(sentence);
    return acc;
  }, []) ?? [clean];
  const voice = speechSynthesis.getVoices().find((v) => v.voiceURI === voiceURI);
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    if (index === chunks.length - 1) {
      utterance.onend = () => onEnd?.();
      utterance.onerror = () => onEnd?.();
    }
    speechSynthesis.speak(utterance);
  });
  return true;
}

export function stopSpeaking() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}
