import {memo, useLayoutEffect, useMemo, useRef, useState} from 'react';

import {Check, MessageSquare} from 'lucide-react';

import Hint from '@/ui/Hint';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {Issue} from '@/types/dataset';

import CommentComposer from '@/components/CommentComposer';

/** A pin being placed. */
export interface CommentDraft {
  /** Image-space coordinates. */
  x: number;
  y: number;
  /** Depth of the pin. Image and video pins have none, so it stays null. */
  z: number | null;
  /** Frame the pin belongs to (video), or null otherwise. */
  frameIndex: number | null;
}

interface IssueMarkersOverlayProps {
  issues: Issue[];
  /** Konva stage transform — image→screen is `coord * scale + position`. */
  scale: number;
  position: {x: number; y: number};
  sampleType: 'image' | 'video';
  currentFrame: number;
  selectedIssueId: string | null;
  draft: CommentDraft | null;
  isSubmitting: boolean;
  onSelectIssue: (id: string) => void;
  onSubmitDraft: (body: string) => void;
  onCancelDraft: () => void;
}

/**
 * HTML overlay that floats issue pins above the Konva canvas and captures
 * comment-tool clicks. Kept out of CanvasViewport so the canvas stays
 * untouched: every pin is positioned with the same `coord * scale + position`
 * transform the canvas uses, so they track pan/zoom exactly.
 */
function IssueMarkersOverlay({
  issues,
  scale,
  position,
  sampleType,
  currentFrame,
  selectedIssueId,
  draft,
  isSubmitting,
  onSelectIssue,
  onSubmitDraft,
  onCancelDraft,
}: IssueMarkersOverlayProps) {
  const {t} = useEditorI18n();
  const overlayRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  // Resolved on-screen position of the draft composer, tagged with the draft it
  // was measured for so a fresh pin never paints at the previous one's spot.
  // Measured so a pin near the bottom edge flips the composer above it (and
  // clamps horizontally) instead of overflowing where its buttons can't be hit.
  const [placed, setPlaced] = useState<{
    for: CommentDraft;
    left: number;
    top: number;
  } | null>(null);
  const composerPos = placed?.for === draft ? placed : null;

  // Number issues by creation order (stable) so panel and pins line up, then
  // keep only those that belong to the frame currently on screen.
  const visible = useMemo(() => {
    return issues
      .map((issue, index) => ({issue, number: index + 1}))
      .filter(({issue}) => {
        if (sampleType !== 'video') return true;
        return issue.frame_index === null || issue.frame_index === currentFrame;
      });
  }, [issues, sampleType, currentFrame]);

  const toScreen = (x: number, y: number) => ({
    left: x * scale + position.x,
    top: y * scale + position.y,
  });

  // Position the composer relative to its pin: below by default, flipped above
  // when it would run past the bottom edge, and clamped inside the overlay so a
  // pin near any edge keeps the whole composer (and its buttons) on screen.
  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    const box = composerRef.current;
    if (!draft || !overlay || !box) return;
    const {width: ow, height: oh} = overlay.getBoundingClientRect();
    const {width: bw, height: bh} = box.getBoundingClientRect();
    const anchor = {
      left: draft.x * scale + position.x,
      top: draft.y * scale + position.y,
    };
    const margin = 8;
    const clamp = (v: number, max: number) =>
      Math.min(Math.max(margin, v), Math.max(margin, max));
    const left = clamp(anchor.left - bw / 2, ow - bw - margin);
    // Below the pin; flip above when the bottom would overflow the overlay.
    let top = anchor.top + margin;
    if (top + bh > oh - margin) top = anchor.top - bh - margin;
    setPlaced({for: draft, left, top: clamp(top, oh - bh - margin)});
  }, [draft, scale, position]);

  // The overlay never captures canvas events — comment placement is handled by
  // the Konva stage below (so wheel-zoom and middle-button pan keep working).
  // Only the individual pins/composer opt back into pointer events.
  return (
    <div
      ref={overlayRef}
      className="absolute inset-0 z-10"
      style={{pointerEvents: 'none'}}
      data-testid="issue-markers-overlay"
    >
      {visible.map(({issue, number}) => {
        const {left, top} = toScreen(issue.pos_x, issue.pos_y);
        const resolved = issue.status === 'resolved';
        const selected = issue.id === selectedIssueId;
        return (
          <Hint key={issue.id} label={t('annotate.issues.markerHint')}>
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onSelectIssue(issue.id);
              }}
              className={cn(
                'absolute flex h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-0.5 rounded-full border-2 border-white px-1 text-[11px] font-semibold text-white shadow-md transition-transform',
                resolved ? 'bg-emerald-500' : 'bg-amber-500',
                selected && 'z-20 scale-125 ring-2 ring-primary ring-offset-1'
              )}
              style={{left, top, pointerEvents: 'auto'}}
            >
              {resolved ? (
                <Check className="h-3 w-3" />
              ) : (
                <MessageSquare className="h-3 w-3" />
              )}
              <span>{number}</span>
            </button>
          </Hint>
        );
      })}

      {draft && (
        <div
          ref={composerRef}
          className={cn(
            'absolute z-30 w-64 rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg',
            // Hidden for the one frame it renders at the raw anchor before the
            // measure-then-place pass runs, so the flip never shows as a jump.
            composerPos ? '' : 'invisible'
          )}
          style={{
            left: composerPos ? composerPos.left : toScreen(draft.x, draft.y).left,
            top: composerPos ? composerPos.top : toScreen(draft.x, draft.y).top,
            pointerEvents: 'auto',
          }}
          onClick={e => e.stopPropagation()}
        >
          <CommentComposer
            key={`${draft.x},${draft.y},${draft.frameIndex}`}
            isSubmitting={isSubmitting}
            onSubmit={onSubmitDraft}
            onCancel={onCancelDraft}
          />
        </div>
      )}
    </div>
  );
}

export default memo(IssueMarkersOverlay);
