import {memo, type ReactNode} from 'react';

import type {HelpBadge, HelpRow} from '@/constants/tools';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';

/**
 * A small mouse glyph with one of its two buttons filled, so left-click and
 * right-click read as distinct gestures (lucide has no left/right variant).
 */
function MouseButton({side}: {side: 'left' | 'right' | 'middle'}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3 w-3"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="6" y="3" width="12" height="18" rx="6" />
      <line x1="12" y1="3" x2="12" y2="11" />
      {side === 'left' ? (
        <path d="M6 9A6 6 0 0 1 12 3V11H6Z" fill="currentColor" stroke="none" />
      ) : side === 'right' ? (
        <path d="M18 9A6 6 0 0 0 12 3V11H18Z" fill="currentColor" stroke="none" />
      ) : (
        <rect
          x="10.5"
          y="4"
          width="3"
          height="6"
          rx="1.5"
          fill="currentColor"
          stroke="none"
        />
      )}
    </svg>
  );
}

/** A left-mouse glyph doubled, denoting a double click. */
function DoubleClick() {
  return (
    <span className="inline-flex items-center -space-x-1">
      <MouseButton side="left" />
      <MouseButton side="left" />
    </span>
  );
}

/** A keyboard-cap / mouse-glyph chip used across the tool help surfaces. The
 *  `active` variant lights up while the represented key is physically held. */
export function Kbd({children, active}: {children: ReactNode; active?: boolean}) {
  return (
    <kbd
      className={cn(
        // shrink-0 + nowrap: a cap keeps its shape in a cramped row — the
        // badges wrap to their own line instead of breaking the word inside.
        'inline-flex h-5 min-w-5 shrink-0 items-center justify-center whitespace-nowrap rounded border px-1 text-[10px] font-medium transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_0_2px] shadow-primary/30'
          : 'border-border bg-muted text-foreground'
      )}
    >
      {children}
    </kbd>
  );
}

/** Whether a `key:X` help badge corresponds to a currently-held key token. */
function isBadgeActive(badge: HelpBadge, pressed?: Set<string>): boolean {
  if (!pressed || pressed.size === 0 || !badge.startsWith('key:')) return false;
  const token = badge.slice(4);
  // Combined arrow glyphs light up when any arrow is down.
  if (/[←↑↓→]/.test(token)) {
    if (token.length > 1) return pressed.has('Arrow');
    return pressed.has(token);
  }
  if (token.length === 1 && /[a-z]/i.test(token))
    return pressed.has(token.toUpperCase());
  return pressed.has(token);
}

/** Render one help badge (mouse glyph, localized word, or literal key). */
function Badge({badge, pressed}: {badge: HelpBadge; pressed?: Set<string>}) {
  const {t} = useEditorI18n();
  if (badge === 'click') {
    return (
      <Kbd>
        <MouseButton side="left" />
      </Kbd>
    );
  }
  if (badge === 'rightclick') {
    return (
      <Kbd>
        <MouseButton side="right" />
      </Kbd>
    );
  }
  if (badge === 'middleclick') {
    return (
      <Kbd>
        <MouseButton side="middle" />
      </Kbd>
    );
  }
  if (badge === 'dblclick') {
    return (
      <Kbd>
        <DoubleClick />
      </Kbd>
    );
  }
  if (badge === 'drag') return <Kbd>{t('annotate.help.drag')}</Kbd>;
  if (badge === 'wheel') return <Kbd>{t('annotate.help.wheel')}</Kbd>;
  // A muted word between two alternative gestures, e.g. right-click "or" Ctrl+click.
  if (badge === 'or')
    return (
      <span className="shrink-0 px-0.5 text-[10px] text-muted-foreground">
        {t('annotate.help.or')}
      </span>
    );
  if (badge.startsWith('key:'))
    return <Kbd active={isBadgeActive(badge, pressed)}>{badge.slice(4)}</Kbd>;
  return null;
}

/** A labelled action row with its badges right-aligned. A gesture too wide for
 *  the card (e.g. "middle-drag or Ctrl/Shift-drag") drops its whole badge group
 *  to a second line rather than squeezing the caps. */
function Row({row, pressed}: {row: HelpRow; pressed?: Set<string>}) {
  const {t} = useEditorI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
      <span className="text-muted-foreground">
        {t(row.label as 'annotate.help.zoom')}
      </span>
      <span className="ml-auto flex flex-wrap items-center justify-end gap-1">
        {row.badges.map((b, i) => (
          <Badge key={i} badge={b} pressed={pressed} />
        ))}
      </span>
    </div>
  );
}

/** A vertical stack of help rows. */
function HelpRowList({
  rows,
  pressed,
}: {
  rows: readonly HelpRow[];
  pressed?: Set<string>;
}) {
  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <Row key={i} row={r} pressed={pressed} />
      ))}
    </div>
  );
}

export const ToolHelpRow = memo(Row);
export default memo(HelpRowList);
