import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lettuche AI — Ask anything",
  description: "A thoughtful AI assistant for questions, ideas, learning and creating.",
  applicationName: "Lettuche AI",
  manifest: "/manifest.json",
  icons: { icon: "/icon.svg" }
};

export const viewport: Viewport = {
  themeColor: "#09080d",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
