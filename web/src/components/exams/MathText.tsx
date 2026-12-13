"use client";

import katex from "katex";

interface MathSegment {
  kind: "text" | "inline" | "display";
  value: string;
}

/** Tách chuỗi thành văn bản thường và công thức LaTeX ($...$ hoặc $$...$$). */
export function parseMathSegments(input: string): MathSegment[] {
  if (!input || !input.includes("$")) {
    return [{ kind: "text", value: input }];
  }

  const segments: MathSegment[] = [];
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        kind: "text",
        value: input.slice(lastIndex, match.index),
      });
    }
    if (match[1] !== undefined) {
      segments.push({ kind: "display", value: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ kind: "inline", value: match[2].trim() });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({ kind: "text", value: input.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ kind: "text", value: input }];
}

export function MathText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const segments = parseMathSegments(text);

  return (
    <span className={`whitespace-pre-wrap break-words ${className}`}>
      {segments.map((seg, idx) => {
        if (seg.kind === "text") {
          return <span key={idx}>{seg.value}</span>;
        }
        const html = katex.renderToString(seg.value, {
          displayMode: seg.kind === "display",
          throwOnError: false,
          strict: false,
          trust: false,
        });
        return (
          <span
            key={idx}
            className={
              seg.kind === "display"
                ? "my-1.5 block overflow-x-auto"
                : "inline-block align-middle"
            }
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}

