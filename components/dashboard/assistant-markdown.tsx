"use client";

import type { Route } from "next";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";

function isSafeInternalPath(href: string): boolean {
  return (
    (href.startsWith("/dashboard") || href.startsWith("/guida")) &&
    !href.startsWith("//")
  );
}

/**
 * Renders inline Markdown tokens (`[label](/dashboard/...)`, bare
 * `/dashboard/...` paths, `**bold**`, `*italic*`, `` `code` ``) into safe
 * React nodes without external dependencies or raw HTML injection.
 */
function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern =
    /(\[[^\]\n]+\]\(\/(?:dashboard|guida)[^\s)\]]*\)|(?<![\w/`])\/dashboard(?:\/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=-]*)?|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(token);
      if (linkMatch && isSafeInternalPath(linkMatch[2])) {
        nodes.push(
          <Link
            key={key++}
            href={linkMatch[2] as Route}
            className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
          >
            {linkMatch[1]}
          </Link>,
        );
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith("/dashboard")) {
      const cleanPath = token.replace(/[.,;:!?)]+$/, "");
      const trailing = token.slice(cleanPath.length);
      nodes.push(
        <Link
          key={key++}
          href={cleanPath as Route}
          className="font-medium text-primary underline underline-offset-2 hover:text-primary/80 break-all"
        >
          {cleanPath}
        </Link>,
      );
      if (trailing) {
        nodes.push(trailing);
      }
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key++} className="font-semibold">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key++}
          className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length > 2;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!isTableRow(trimmed)) return false;
  return trimmed
    .slice(1, -1)
    .split("|")
    .every((cell) => /^:?-+:?$/.test(cell.trim()));
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

/**
 * Lightweight, safe Markdown renderer for assistant chat bubbles.
 * Supports paragraphs, headings, bullet/numbered lists, inline formatting, and
 * compact tables.
 */
export function AssistantMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Markdown table: header row + separator row + body rows
    if (
      isTableRow(trimmed) &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = parseTableCells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      blocks.push(
        <div
          key={blockKey++}
          className="my-1.5 overflow-x-auto rounded-md border"
        >
          <table className="w-full border-collapse text-[11px]">
            <thead>
              <tr className="border-b bg-muted/50">
                {headers.map((header, idx) => (
                  <th
                    key={idx}
                    className="px-2 py-1 text-left font-medium text-foreground"
                  >
                    {renderInline(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((cells, rowIdx) => (
                <tr key={rowIdx} className="border-b last:border-b-0">
                  {cells.map((cell, cellIdx) => (
                    <td key={cellIdx} className="px-2 py-1 text-foreground">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={blockKey++} className="my-1 list-disc space-y-0.5 pl-4">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={blockKey++} className="my-1 list-decimal space-y-0.5 pl-4">
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <p key={blockKey++} className="font-semibold text-foreground">
          {renderInline(headingMatch[2])}
        </p>,
      );
      i++;
      continue;
    }

    // Paragraph (consecutive plain lines)
    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !isTableRow(lines[i]) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^#{1,4}\s+/.test(lines[i].trim())
    ) {
      paragraphLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={blockKey++} className="leading-relaxed">
        {paragraphLines.map((pLine, idx) => (
          <Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(pLine)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return <div className="space-y-1.5">{blocks}</div>;
}
