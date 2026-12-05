"use client";

import { Camera, RefreshCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function CameraDialog({ open, onClose, onCapture }: {
  open: boolean;
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError("");
    setReady(false);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().then(() => setReady(true)).catch(() => setReady(true));
        }
      })
      .catch((err: DOMException) => {
        setError(err?.name === "NotAllowedError"
          ? "Camera access was blocked. Allow it in your browser settings, or upload a photo instead."
          : "No camera was found. You can upload a photo instead.");
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  if (!open) return null;

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    if (facing === "user") {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
      onClose();
    }, "image/jpeg", 0.9);
  }

  return (
    <div className="modal-layer" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal camera-modal" role="dialog" aria-modal="true" aria-label="Take a photo" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
        <button className="icon-button modal-close" type="button" aria-label="Close camera" onClick={onClose}><X size={19} /></button>
        <div className="camera-frame">
          {error ? <p className="camera-error">{error}</p> : (
            <video ref={videoRef} playsInline muted className={facing === "user" ? "mirrored" : ""} />
          )}
        </div>
        {!error && (
          <div className="camera-actions">
            <button className="icon-button" type="button" aria-label="Switch camera" onClick={() => setFacing((f) => f === "user" ? "environment" : "user")}><RefreshCw size={18} /></button>
            <button className="shutter" type="button" aria-label="Take photo" disabled={!ready} onClick={capture}><Camera size={22} /></button>
            <span className="camera-spacer" />
          </div>
        )}
      </section>
    </div>
  );
}
