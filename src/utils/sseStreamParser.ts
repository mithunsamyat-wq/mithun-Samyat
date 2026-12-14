/**
 * Pure, incremental Server-Sent Events (SSE) frame parser.
 * Handles arbitrary chunk splits, CRLF/LF normalization, `: keepalive` comments,
 * multi-line `data:` fields, and trailing EOF flush so final `done`/`error` frames
 * are never lost.
 */

export interface ParsedSseFrame {
  event: string;
  data: string;
}

export interface SseFrameParser {
  push: (chunk: string) => ParsedSseFrame[];
  flush: () => ParsedSseFrame[];
}

function parseSingleFrame(rawFrame: string): ParsedSseFrame | null {
  const lines = rawFrame.split('\n');
  let event = 'message';
  const dataLines: string[] = [];

  for (const rawLine of lines) {
    if (!rawLine || rawLine.startsWith(':')) {
      // Ignore SSE comments (such as `: keepalive`) and empty lines
      continue;
    }
    const colonIdx = rawLine.indexOf(':');
    const field = colonIdx === -1 ? rawLine : rawLine.slice(0, colonIdx);
    let value = colonIdx === -1 ? '' : rawLine.slice(colonIdx + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field === 'event') {
      event = value.trim() || 'message';
    } else if (field === 'data') {
      dataLines.push(value);
    }
  }

  if (dataLines.length === 0) return null;
  return { event, data: dataLines.join('\n') };
}

export function createSseFrameParser(): SseFrameParser {
  let buffer = '';

  const drain = (includeTrailing: boolean): ParsedSseFrame[] => {
    const normalized = buffer.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const parts = normalized.split('\n\n');
    if (includeTrailing) {
      buffer = '';
    } else {
      buffer = parts.pop() ?? '';
    }

    const frames: ParsedSseFrame[] = [];
    for (const part of parts) {
      if (!part.trim()) continue;
      const parsed = parseSingleFrame(part);
      if (parsed) frames.push(parsed);
    }
    return frames;
  };

  return {
    push(chunk: string): ParsedSseFrame[] {
      if (!chunk) return [];
      buffer += chunk;
      return drain(false);
    },
    flush(): ParsedSseFrame[] {
      if (!buffer.trim()) {
        buffer = '';
        return [];
      }
      return drain(true);
    },
  };
}
