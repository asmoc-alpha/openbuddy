"use client";

import { Fragment, type ReactNode } from "react";

import { cn } from "@openbuddy/ui/lib/utils";

/**
 * Just enough Markdown for what an agent writes: headings, lists, fenced
 * code, bold and inline code. Built from React elements rather than HTML, so
 * nothing an agent says can become markup.
 */

type Block =
  | { kind: "code"; text: string }
  | { kind: "heading"; level: number; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "paragraph"; text: string };

function isListLine(line: string): boolean {
  return /^\s*(?:[-*+]|\d+[.)])\s+/.test(line);
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.split("\n");
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]!;
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = /^```/.exec(line);
    if (fence) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index]!)) {
        body.push(lines[index]!);
        index += 1;
      }
      index += 1;
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1]!.length, text: heading[2]!.trim() });
      index += 1;
      continue;
    }

    if (isListLine(line)) {
      const ordered = /^\s*\d/.test(line);
      const items: string[] = [];
      while (index < lines.length && isListLine(lines[index]!)) {
        items.push(lines[index]!.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""));
        index += 1;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }

    const body: string[] = [line];
    index += 1;
    while (
      index < lines.length &&
      lines[index]!.trim() &&
      !/^```/.test(lines[index]!) &&
      !/^(#{1,6})\s+/.test(lines[index]!) &&
      !isListLine(lines[index]!)
    ) {
      body.push(lines[index]!);
      index += 1;
    }
    blocks.push({ kind: "paragraph", text: body.join("\n") });
  }

  return blocks;
}

/** `**bold**` and `` `code` ``; everything else is left as it was written. */
function inline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={index} className="rounded bg-muted px-1 py-px font-mono text-[12px]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

const HEADING: Record<number, string> = {
  1: "text-[15px]",
  2: "text-[14px]",
  3: "text-[13px]",
  4: "text-[13px]",
  5: "text-[13px]",
  6: "text-[13px]",
};

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("space-y-2 text-[13px] leading-relaxed", className)}>
      {parseBlocks(text).map((block, index) => {
        switch (block.kind) {
          case "code":
            return (
              <pre
                key={index}
                className="overflow-x-auto rounded-md border border-border bg-muted px-2.5 py-2 font-mono text-xs leading-relaxed text-foreground"
              >
                {block.text}
              </pre>
            );
          case "heading":
            return (
              <p key={index} className={cn("pt-1 font-semibold text-foreground", HEADING[block.level] ?? "text-[13px]")}>
                {inline(block.text)}
              </p>
            );
          case "list":
            return block.ordered ? (
              <ol key={index} className="list-inside list-decimal space-y-0.5">
                {block.items.map((item, at) => (
                  <li key={at}>{inline(item)}</li>
                ))}
              </ol>
            ) : (
              <ul key={index} className="list-inside list-disc space-y-0.5">
                {block.items.map((item, at) => (
                  <li key={at}>{inline(item)}</li>
                ))}
              </ul>
            );
          case "paragraph":
            return (
              <p key={index} className="whitespace-pre-wrap">
                {inline(block.text)}
              </p>
            );
        }
      })}
    </div>
  );
}
