"use client";

import { Check, Copy } from "lucide-react";
import { memo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Markdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

type HastNode = { type: string; tagName?: string; value?: string; children?: HastNode[]; properties?: Record<string, unknown> };

/** Wraps each streamed word in a span so newly arriving words fade in. Existing words keep their DOM nodes. */
function rehypeFadeWords() {
  const walk = (node: HastNode) => {
    if (!node.children || node.tagName === "pre" || node.tagName === "code") return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== "text" || !child.value) {
        walk(child);
        return [child];
      }
      return child.value.split(/(\s+)/).filter(Boolean).map((piece) => /^\s+$/.test(piece)
        ? { type: "text", value: piece }
        : { type: "element", tagName: "span", properties: { className: ["fw"] }, children: [{ type: "text", value: piece }] });
    });
  };
  return (tree: HastNode) => walk(tree);
}

function CodeBlock({ children, ...props }: ComponentProps<"pre">) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const child = Array.isArray(children) ? children[0] : children;
  const className = (child as { props?: { className?: string } } | undefined)?.props?.className ?? "";
  const language = /language-([\w+-]+)/.exec(className)?.[1];
  return (
    <div className="code-block">
      <div className="code-head">
        <span>{language || "code"}</span>
        <button type="button" onClick={async () => {
          try {
            await navigator.clipboard.writeText(ref.current?.innerText ?? "");
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          } catch { /* clipboard unavailable */ }
        }}>{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "Copied" : "Copy code"}</button>
      </div>
      <pre ref={ref} {...props}>{children}</pre>
    </div>
  );
}

const components = {
  pre: CodeBlock,
  a: ({ children, href }: { children?: ReactNode; href?: string }) => (
    <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
  ),
};

export default memo(function MarkdownAnswer({ content, streaming = false }: { content: string; streaming?: boolean }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={streaming ? [rehypeFadeWords] : [[rehypeHighlight, { detect: true, ignoreMissing: true }]]}
      disallowedElements={["img"]}
      components={components}
    >
      {content}
    </Markdown>
  );
});
