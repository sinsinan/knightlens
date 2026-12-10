import React from 'react';

export interface InlineSegment {
  type: 'text' | 'bold' | 'italic' | 'code';
  value: string;
}

/**
 * Safely tokenizes inline Markdown spans (`code`, **bold**, *italic*) into
 * plain data segments for React rendering (no HTML injection).
 */
export function parseInlineSegments(line: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let i = 0;
  let textBuf = '';

  const flushText = () => {
    if (textBuf) {
      segments.push({ type: 'text', value: textBuf });
      textBuf = '';
    }
  };

  while (i < line.length) {
    if (line[i] === '`') {
      const end = line.indexOf('`', i + 1);
      if (end > i + 1) {
        flushText();
        segments.push({ type: 'code', value: line.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    if (line[i] === '*' && line[i + 1] === '*') {
      const end = line.indexOf('**', i + 2);
      if (end > i + 2) {
        flushText();
        segments.push({ type: 'bold', value: line.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    if (line[i] === '*') {
      const end = line.indexOf('*', i + 1);
      if (end > i + 1) {
        flushText();
        segments.push({ type: 'italic', value: line.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    textBuf += line[i];
    i++;
  }

  flushText();
  return segments;
}

const InlineRenderer: React.FC<{ text: string }> = ({ text }) => {
  const segments = parseInlineSegments(text);
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-[#ede6d6]">
              {seg.value}
            </strong>
          );
        }
        if (seg.type === 'italic') {
          return (
            <em key={idx} className="italic text-[#a89f91]">
              {seg.value}
            </em>
          );
        }
        if (seg.type === 'code') {
          return (
            <code
              key={idx}
              className="px-1.5 py-0.5 rounded-[3px] bg-[#25201b] border border-[#ede6d6]/[0.1] text-[#d9aa63] font-mono text-[11px] break-words"
            >
              {seg.value}
            </code>
          );
        }
        return <React.Fragment key={idx}>{seg.value}</React.Fragment>;
      })}
    </>
  );
};

export const RichCoachText: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split(/\r?\n/);

  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trimEnd();
        if (!line.trim()) {
          return <div key={idx} className="h-1" />;
        }

        const bulletMatch = /^\s*(?:•|-|\*)\s+(.+)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#c9964a] shrink-0 mt-1.5" />
              <div className="flex-1 min-w-0">
                <InlineRenderer text={bulletMatch[1]} />
              </div>
            </div>
          );
        }

        return (
          <p key={idx} className="leading-relaxed">
            <InlineRenderer text={line} />
          </p>
        );
      })}
    </div>
  );
};
