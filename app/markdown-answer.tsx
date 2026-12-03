import { memo } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default memo(function MarkdownAnswer({ content }: { content: string }) {
  return <Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>{content}</Markdown>;
});
