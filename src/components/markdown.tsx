import type { ComponentProps } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

// Renders a note's Markdown (H4, ADR-040). Safe by construction:
// - raw HTML in the note is shown as the text the student typed, never rendered,
//   so "<script>" stays inert and a note about "<div>" keeps its words;
// - link targets go through react-markdown's URL filter, which drops
//   javascript:, data: and other unsafe schemes;
// - images are not loaded: CoursePilot makes no outside requests for a note,
//   so ![alt](url) becomes a plain link to the picture;
// - headings start at level 4, because the note sits in a card whose title
//   is an h3 (levels below 6 all become h6).
// - a single line break is kept (remark-breaks), so notes written as plain
//   text before H4 look the same as they did.
// Used on the server (the entry page) and in the browser (the editor preview).

type Tag = "h4" | "h5" | "h6" | "p" | "ul" | "ol" | "blockquote" | "code" | "pre" | "th" | "td";

/** An element with our classes added. react-markdown's `node` prop is left off the DOM. */
function styled(Tag: Tag, classes: string) {
  return function Styled({ node, className, ...props }: ComponentProps<Tag> & { node?: unknown }) {
    void node;
    return <Tag className={cn(classes, className)} {...(props as object)} />;
  };
}

const components: Components = {
  h1: styled("h4", "mt-5 text-lg font-semibold first:mt-0"),
  h2: styled("h5", "mt-5 text-base font-semibold first:mt-0"),
  h3: styled("h6", "mt-4 text-sm font-semibold first:mt-0"),
  h4: styled("h6", "mt-4 text-sm font-semibold first:mt-0"),
  h5: styled("h6", "mt-4 text-sm font-semibold first:mt-0"),
  h6: styled("h6", "mt-4 text-sm font-semibold first:mt-0"),
  p: styled("p", "mt-3 first:mt-0"),
  ul: styled("ul", "mt-3 list-disc space-y-1 pl-5 first:mt-0"),
  ol: styled("ol", "mt-3 list-decimal space-y-1 pl-5 first:mt-0"),
  blockquote: styled("blockquote", "mt-3 border-l-2 border-border pl-3 text-muted-foreground first:mt-0"),
  a: ({ href, children }) =>
    href ? (
      <a href={href} rel="noopener noreferrer nofollow" className="font-medium text-primary underline underline-offset-2 hover:no-underline">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  img: ({ src, alt }) =>
    typeof src === "string" && src ? (
      <a href={src} rel="noopener noreferrer nofollow" className="font-medium text-primary underline underline-offset-2 hover:no-underline">
        {alt ? `Picture: ${alt}` : "Picture"}
      </a>
    ) : null,
  code: styled("code", "rounded bg-surface-muted px-1 py-0.5 font-mono text-[0.9em]"),
  pre: styled("pre", "mt-3 overflow-x-auto rounded-lg bg-surface-muted p-3 text-xs first:mt-0 [&_code]:bg-transparent [&_code]:p-0"),
  hr: () => <hr className="my-4 border-border" />,
  table: ({ children }) => (
    <div className="mt-3 overflow-x-auto first:mt-0">
      <table className="w-full border-collapse text-left text-sm">{children}</table>
    </div>
  ),
  th: styled("th", "border-b border-border px-2 py-1 font-semibold"),
  td: styled("td", "border-b border-border px-2 py-1 align-top"),
  input: ({ type, checked }) => <input type={type} checked={!!checked} readOnly disabled aria-label={checked ? "Done" : "Not done"} className="mr-1.5 align-middle" />,
};

type MdNode = { type: string; value?: string; children?: MdNode[] };

/** Turns raw HTML nodes into plain text, so they are shown, not run or dropped. */
function htmlAsText() {
  const walk = (node: MdNode) => {
    if (node.type === "html") node.type = "text";
    node.children?.forEach(walk);
  };
  return (tree: MdNode) => walk(tree);
}

const remarkPlugins = [remarkGfm, remarkBreaks, htmlAsText];

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("text-sm leading-relaxed break-words", className)}>
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components} urlTransform={defaultUrlTransform}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
