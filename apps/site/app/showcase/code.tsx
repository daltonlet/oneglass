'use client';
import { useState, type ReactNode } from 'react';

// A small highlighter for the TSX in this page: comments, strings, JSX tags, keywords, numbers.
const TOKEN =
  /(\/\/[^\n]*|\{\/\*[\s\S]*?\*\/\})|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`[^`]*`)|(<\/?[A-Za-z][\w.]*|\/?>)|\b(import|from|export|default|function|return|const|let|await|async|new|type|interface)\b|\b(\d+(?:\.\d+)?)\b/g;
const KINDS = ['comment', 'string', 'tag', 'keyword', 'number'] as const;

function highlight(code: string) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of code.matchAll(TOKEN)) {
    if (match.index > last) out.push(code.slice(last, match.index));
    const kind = KINDS[match.slice(1).findIndex((group) => group !== undefined)];
    out.push(
      <span key={match.index} className={`tok-${kind}`}>
        {match[0]}
      </span>,
    );
    last = match.index + match[0].length;
  }
  out.push(code.slice(last));
  return out;
}

/** A highlighted code sample with an optional file name and a copy button. */
export function Code({ children, file }: { children: string; file?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard?.writeText(children).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  return (
    <figure className="code">
      <figcaption>
        <span>{file ?? 'tsx'}</span>
        <button type="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </figcaption>
      <pre>
        <code>{highlight(children)}</code>
      </pre>
    </figure>
  );
}
