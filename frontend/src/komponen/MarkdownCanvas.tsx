"use client";

import { Fragment, type ReactNode } from "react";
import {
  parseMarkdownBlocks,
  toggleMarkdownChecklistLine,
} from "./markdown";

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(text);
  let keyCounter = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    keyCounter += 1;
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={keyCounter} className="font-semibold text-[var(--fk-text-primary)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={keyCounter}
          className="font-numeric rounded-[6px] bg-[var(--fk-bg-subtle)] px-1.5 py-0.5 text-[12px] text-[var(--fk-text-primary)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <span key={keyCounter} className="font-medium text-[var(--fk-text-primary)]">
          {token.slice(1, -1)}
        </span>,
      );
    }
    lastIndex = match.index + token.length;
    match = tokenRegex.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function MarkdownCanvas({
  markdown,
  onChange,
  onRequestEdit,
}: {
  markdown: string;
  onChange?: (nextMarkdown: string) => void;
  onRequestEdit?: () => void;
}) {
  const nodes = parseMarkdownBlocks(markdown);

  if (nodes.length === 0) {
    return (
      <button
        type="button"
        onClick={onRequestEdit}
        className="w-full rounded-[12px] border border-dashed border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-4 py-5 text-left text-sm text-[var(--fk-text-secondary)] hover:border-[var(--fk-border-strong)]"
      >
        Dokumen masih kosong. Klik di sini untuk mulai menulis atau beri instruksi ke Asisten AI.
      </button>
    );
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-[var(--fk-text-primary)]">
      {nodes.map((node, idx) => {
        if (node.type === "heading") {
          const HeadingTag =
            node.level === 1 ? "h3" : node.level === 2 ? "h4" : "h5";
          const cls =
            node.level === 1
              ? "font-display text-base font-bold text-[var(--fk-text-primary)] pt-1"
              : node.level === 2
                ? "font-display text-[15px] font-bold text-[var(--fk-text-primary)] pt-0.5"
                : "text-sm font-semibold text-[var(--fk-text-primary)]";
          return (
            <HeadingTag key={idx} className={cls}>
              {renderInlineMarkdown(node.text)}
            </HeadingTag>
          );
        }

        if (node.type === "blockquote") {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-[var(--fk-purple-500)] bg-[var(--fk-bg-secondary)] px-3.5 py-2 text-sm text-[var(--fk-text-secondary)]"
            >
              {renderInlineMarkdown(node.text)}
            </blockquote>
          );
        }

        if (node.type === "code") {
          return (
            <pre
              key={idx}
              className="font-numeric overflow-x-auto rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-xs text-[var(--fk-text-primary)]"
            >
              <code>{node.code}</code>
            </pre>
          );
        }

        if (node.type === "table") {
          return (
            <div key={idx} className="fk-table-region rounded-[12px] border border-[var(--fk-border-default)]">
              <table className="fk-table text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[var(--fk-border-default)] text-xs font-semibold text-[var(--fk-text-secondary)]">
                    {node.headers.map((head, hIdx) => (
                      <th key={hIdx} scope="col" className="px-3 py-2.5">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--fk-border-default)]">
                  {node.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          data-label={node.headers[cIdx] ?? ""}
                          className="px-3 py-2.5 text-[var(--fk-text-primary)]"
                        >
                          {renderInlineMarkdown(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (node.type === "list") {
          const hasCheckboxes = node.items.some(
            (item) => item.checked !== undefined,
          );
          if (hasCheckboxes) {
            return (
              <div key={idx} className="space-y-1.5">
                {node.items.map((item, iIdx) => (
                  <label
                    key={iIdx}
                    className="flex items-start gap-2.5 rounded-[8px] px-1.5 py-1 hover:bg-[var(--fk-bg-subtle)]"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(item.checked)}
                      onChange={() => {
                        if (onChange && item.lineIndex !== undefined) {
                          onChange(
                            toggleMarkdownChecklistLine(
                              markdown,
                              item.lineIndex,
                            ),
                          );
                        }
                      }}
                      className="mt-1 h-4 w-4 shrink-0 accent-[var(--fk-green-700)]"
                    />
                    <span
                      className={
                        item.checked
                          ? "line-through text-[var(--fk-text-secondary)]"
                          : "text-[var(--fk-text-primary)]"
                      }
                    >
                      {renderInlineMarkdown(item.text)}
                    </span>
                  </label>
                ))}
              </div>
            );
          }

          const ListTag = node.ordered ? "ol" : "ul";
          return (
            <ListTag
              key={idx}
              className={`space-y-1 pl-5 ${
                node.ordered ? "list-decimal" : "list-disc"
              }`}
            >
              {node.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInlineMarkdown(item.text)}</li>
              ))}
            </ListTag>
          );
        }

        return (
          <p
            key={idx}
            onDoubleClick={onRequestEdit}
            className="text-sm leading-relaxed text-[var(--fk-text-primary)]"
          >
            <Fragment>{renderInlineMarkdown(node.text)}</Fragment>
          </p>
        );
      })}
    </div>
  );
}
