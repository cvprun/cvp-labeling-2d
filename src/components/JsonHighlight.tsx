import {useMemo} from 'react';

import {cn} from '@/ui/cn';

/**
 * Minimal in-house JSON syntax highlighter. Works against the output of
 * `JSON.stringify(value, null, 2)` and renders inline `<span>`s with
 * Tailwind classes — no third-party deps, no `dangerouslySetInnerHTML`.
 *
 * Token order matters: the key alternative uses a `(?=\s*:)` lookahead and
 * must be tried *before* the generic string alternative so a key followed by
 * `: …` is recognized as a key (different tone from a plain string value).
 */
const TOKEN_RE =
  /"(?:[^"\\]|\\.)*"(?=\s*:)|"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g;

type Tone = 'key' | 'string' | 'number' | 'boolean' | 'null';

const TONE: Record<Tone, string> = {
  key: 'text-emerald-700 dark:text-emerald-400',
  string: 'text-amber-700 dark:text-amber-300',
  number: 'text-blue-700 dark:text-blue-400',
  boolean: 'text-violet-700 dark:text-violet-400',
  null: 'text-muted-foreground italic',
};

function toneFor(text: string, isKey: boolean): Tone {
  if (text.startsWith('"')) return isKey ? 'key' : 'string';
  if (text === 'true' || text === 'false') return 'boolean';
  if (text === 'null') return 'null';
  return 'number';
}

export interface JsonHighlightProps {
  /** Already-prettified JSON. Use `JSON.stringify(value, null, 2)`. */
  json: string;
  className?: string;
}

export function JsonHighlight({json, className}: JsonHighlightProps) {
  const parts = useMemo(() => {
    const out: React.ReactNode[] = [];
    let lastIndex = 0;
    // `matchAll` returns a fresh iterator without mutating the module-level
    // regex's `lastIndex`, satisfying react-hooks/immutability.
    for (const match of json.matchAll(TOKEN_RE)) {
      const index = match.index ?? 0;
      if (index > lastIndex) {
        // Punctuation, whitespace, braces, commas, colons — render verbatim.
        out.push(json.slice(lastIndex, index));
      }
      const text = match[0];
      // Key vs. value disambiguation: the regex's lookahead already ensures
      // the key alternative is the one that matches keys, so we inspect the
      // matched text shape rather than re-checking the source.
      const isKey =
        text.startsWith('"') && /"(?:[^"\\]|\\.)*"(?=\s*:)/.test(json.slice(index));
      const tone = toneFor(text, isKey);
      out.push(
        <span key={index} className={TONE[tone]}>
          {text}
        </span>
      );
      lastIndex = index + text.length;
    }
    if (lastIndex < json.length) {
      out.push(json.slice(lastIndex));
    }
    return out;
  }, [json]);

  // Outer wrapper carries layout (padding, bg, border, scroll) and is marked
  // `select-none` so dragging across its padding does not bleed selection into
  // neighbouring dialog text. The inner <pre> stays `select-text`, so the
  // visible selection is constrained to the actual code body.
  return (
    <div className={cn('select-none', className)}>
      <pre className="select-text whitespace-pre font-mono text-[11px] leading-relaxed">
        <code>{parts}</code>
      </pre>
    </div>
  );
}
