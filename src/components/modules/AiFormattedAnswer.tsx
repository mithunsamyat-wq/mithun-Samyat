import React, { useMemo } from 'react';
import { normalizeContrastBlockKey } from '../../utils/modelComparisonRules';

function renderInlineFormatting(line: string, animateWords = false): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;
  let wordCounter = 0;

  const pushPlainText = (segment: string) => {
    if (!animateWords) {
      parts.push(segment);
      return;
    }
    const tokens = segment.split(/(\s+)/);
    for (const tok of tokens) {
      if (!tok) continue;
      if (/^\s+$/.test(tok)) {
        parts.push(tok);
      } else {
        const delayMs = Math.min(wordCounter * 16, 260);
        wordCounter += 1;
        parts.push(
          <span
            key={`w-${keyIdx++}`}
            className="og-3d-word-token"
            style={{ animationDelay: `${delayMs}ms` }}
          >
            {tok}
          </span>
        );
      }
    }
  };

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      pushPlainText(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[var(--og-text-strong)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic text-[var(--og-text-strong)]/90">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-[var(--og-surface-2)] border border-[var(--og-border)] text-[var(--og-text-strong)] font-mono text-[0.82rem]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    pushPlainText(line.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [line];
}

export interface AiFormattedAnswerProps {
  content: string;
  highlightUnique?: boolean;
  uniqueBlockKeys?: Set<string>;
  accentTheme?: 'violet' | 'sky';
  /** Enables ChatGPT/Gemini-style 3D kinetic word & block reveal motion. */
  kinetic?: boolean;
  /** Displays a live 3D gradient streaming caret while tokens are arriving. */
  isStreaming?: boolean;
}

export const AiFormattedAnswer: React.FC<AiFormattedAnswerProps> = ({
  content,
  highlightUnique = false,
  uniqueBlockKeys,
  accentTheme = 'violet',
  kinetic = true,
  isStreaming = false,
}) => {
  const blocks = useMemo(() => {
    const safeContent = typeof content === 'string' ? content : '';
    const lines = safeContent.split('\n');
    const result: Array<
      | { type: 'code'; lang: string; text: string }
      | { type: 'heading'; level: number; text: string }
      | { type: 'list'; ordered: boolean; items: string[] }
      | { type: 'table'; headers: string[]; rows: string[][] }
      | { type: 'hr' }
      | { type: 'paragraph'; text: string }
    > = [];

    const parseTableRow = (rowLine: string): string[] =>
      rowLine
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());

    const isTableSeparator = (rowLine: string): boolean =>
      /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(rowLine.trim());

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (trimmed.startsWith('```')) {
        const lang = trimmed.slice(3).trim();
        const codeLines: string[] = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        result.push({ type: 'code', lang, text: codeLines.join('\n') });
        continue;
      }

      if (!trimmed) {
        i += 1;
        continue;
      }

      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        result.push({ type: 'hr' });
        i += 1;
        continue;
      }

      if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = parseTableRow(trimmed);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
          rows.push(parseTableRow(lines[i]));
          i += 1;
        }
        result.push({ type: 'table', headers, rows });
        continue;
      }

      const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        result.push({
          type: 'heading',
          level: headingMatch[1].length,
          text: headingMatch[2],
        });
        i += 1;
        continue;
      }

      if (/^[-*•]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
          i += 1;
        }
        result.push({ type: 'list', ordered: false, items });
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
          i += 1;
        }
        result.push({ type: 'list', ordered: true, items });
        continue;
      }

      const paraLines: string[] = [trimmed];
      i += 1;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !lines[i].trim().startsWith('#') &&
        !lines[i].trim().startsWith('```') &&
        !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
        !(
          lines[i].trim().includes('|') &&
          i + 1 < lines.length &&
          isTableSeparator(lines[i + 1])
        ) &&
        !/^[-*•]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i += 1;
      }
      result.push({ type: 'paragraph', text: paraLines.join(' ') });
    }

    return result;
  }, [content]);

  const uniqueHighlightClass =
    accentTheme === 'sky'
      ? 'border-l-2 border-sky-500 bg-sky-500/10 pl-3 pr-2 py-1.5 rounded-r-lg transition-colors'
      : 'border-l-2 border-[var(--og-accent)] bg-[var(--og-surface-2)] pl-3 pr-2 py-1.5 rounded-r-lg transition-colors';

  const isUniqueText = (raw: string): boolean => {
    if (!highlightUnique || !uniqueBlockKeys || uniqueBlockKeys.size === 0) return false;
    return uniqueBlockKeys.has(normalizeContrastBlockKey(raw));
  };

  return (
    <div className="space-y-3.5 text-[0.95rem] leading-relaxed text-[var(--og-text)] break-words">
      {blocks.map((block, idx) => {
        const isLastBlock = idx === blocks.length - 1;
        const blockMotionClass = kinetic ? 'og-3d-word-block' : '';
        const blockDelayStyle = kinetic
          ? { animationDelay: `${Math.min(idx * 35, 180)}ms` }
          : undefined;

        if (block.type === 'hr') {
          return <hr key={idx} className="border-[var(--og-border)] my-3" />;
        }
        if (block.type === 'table') {
          return (
            <div
              key={idx}
              style={blockDelayStyle}
              className={`overflow-x-auto rounded-xl border border-[var(--og-border)] bg-[var(--og-code-bg)] ${blockMotionClass}`}
            >
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--og-border)] bg-[var(--og-surface-2)]">
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3.5 py-2.5 font-semibold text-[var(--og-text-strong)] whitespace-nowrap"
                      >
                        {renderInlineFormatting(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--og-border)]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[var(--og-surface)]">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 text-[var(--og-text)] align-top">
                          {renderInlineFormatting(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'code') {
          return (
            <div
              key={idx}
              style={blockDelayStyle}
              className={`rounded-xl border border-[var(--og-border)] bg-[var(--og-code-bg)] overflow-x-auto ${blockMotionClass}`}
            >
              <div className="px-3.5 py-1.5 border-b border-[var(--og-border)] bg-[var(--og-surface)] flex items-center justify-between">
                <span className="font-mono text-[0.68rem] uppercase tracking-wider text-[var(--og-muted)]">
                  {block.lang || 'code'}
                </span>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(block.text)}
                  className="text-[0.7rem] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer transition-colors"
                >
                  Copy
                </button>
              </div>
              <pre className="p-3.5 font-mono text-xs text-[var(--og-text-strong)] overflow-x-auto leading-relaxed">
                <code>{block.text}</code>
              </pre>
            </div>
          );
        }
        if (block.type === 'heading') {
          const cls =
            block.level === 1
              ? 'text-lg font-bold text-[var(--og-text-strong)] og-text-3d pt-2'
              : block.level === 2
                ? 'text-base font-semibold text-[var(--og-text-strong)] og-text-3d pt-1.5 border-b border-[var(--og-border)] pb-1'
                : 'text-sm font-semibold text-[var(--og-text-strong)] pt-1';
          return (
            <h4 key={idx} style={blockDelayStyle} className={`${cls} ${blockMotionClass}`}>
              {renderInlineFormatting(block.text, kinetic && block.text.length < 90)}
              {isStreaming && isLastBlock && <span className="og-stream-caret" aria-hidden="true" />}
            </h4>
          );
        }
        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={idx}
              style={blockDelayStyle}
              className={`space-y-1.5 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-[var(--og-muted)] ${blockMotionClass}`}
            >
              {block.items.map((item, j) => {
                const unique = isUniqueText(item);
                const isLastItem = isLastBlock && j === block.items.length - 1;
                return (
                  <li key={j} className={unique ? uniqueHighlightClass : 'pl-1'}>
                    {renderInlineFormatting(item, false)}
                    {isStreaming && isLastItem && (
                      <span className="og-stream-caret" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </Tag>
          );
        }
        const uniquePara = isUniqueText(block.text);
        return (
          <p
            key={idx}
            style={blockDelayStyle}
            className={`${uniquePara ? uniqueHighlightClass : ''} ${blockMotionClass}`}
          >
            {renderInlineFormatting(block.text, kinetic && isLastBlock && block.text.length <= 220)}
            {isStreaming && isLastBlock && <span className="og-stream-caret" aria-hidden="true" />}
          </p>
        );
      })}
    </div>
  );
};
