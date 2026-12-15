export type FormattedBlock =
  | { type: 'heading'; level: 1 | 2; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'numbered'; indexLabel: string; text: string }
  | { type: 'quote'; text: string }
  | { type: 'paragraph'; text: string };

export type InlineSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string };

export function parseFormattedBlocks(raw: string): FormattedBlock[] {
  const normalized = (raw || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: FormattedBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      blocks.push({
        type: 'heading',
        level: 2,
        text: trimmed.replace(/^#{2,3}\s+/, ''),
      });
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push({
        type: 'heading',
        level: 1,
        text: trimmed.slice(2).trim(),
      });
      continue;
    }

    if (trimmed.startsWith('> ')) {
      blocks.push({
        type: 'quote',
        text: trimmed.slice(2).trim(),
      });
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      blocks.push({
        type: 'bullet',
        text: trimmed.replace(/^[-*•]\s+/, ''),
      });
      continue;
    }

    const numMatch = trimmed.match(/^(\d{1,2}[.)])\s+(.*)$/);
    if (numMatch) {
      blocks.push({
        type: 'numbered',
        indexLabel: numMatch[1],
        text: numMatch[2],
      });
      continue;
    }

    blocks.push({
      type: 'paragraph',
      text: trimmed,
    });
  }

  return blocks;
}

export function parseInlineSegments(text: string): InlineSegment[] {
  if (!text) return [];
  const pattern = /(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g;
  const segments: InlineSegment[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', value: text.slice(lastIdx, match.index) });
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push({ type: 'bold', value: token.slice(2, -2) });
    } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
      segments.push({ type: 'italic', value: token.slice(1, -1) });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      segments.push({ type: 'code', value: token.slice(1, -1) });
    } else {
      segments.push({ type: 'text', value: token });
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIdx) });
  }

  return segments;
}

export function stripFormattingForPlainText(text: string): string {
  return parseInlineSegments(text)
    .map((seg) => seg.value)
    .join('');
}

export function sanitizeFormattedLongText(raw: string, maxLength = 4000): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/(?:javascript|vbscript|data:text\/html)\s*:/gi, '[bloqueado]:')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLength);
}
