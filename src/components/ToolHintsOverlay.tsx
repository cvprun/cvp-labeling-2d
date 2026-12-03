import {memo, useEffect, useState} from 'react';

import {Check, ChevronDown, ChevronUp, Minus, Plus, X} from 'lucide-react';

import {Button} from '@/ui/button';
import {Slider} from '@/ui/slider';
import {
  KEYPOINT_EDIT_HELP,
  SCENE_NAV,
  TOOL_DEF_MAP,
  toolHelpFor,
  VERTEX_EDIT_HELP,
} from '@/constants/tools';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {DrawingState, EditorTool} from '@/store/annotation-editor';

import HelpRowList, {Kbd} from '@/components/ToolHelp';

interface ToolHintsOverlayProps {
  activeTool: EditorTool;
  drawingState?: DrawingState | null;
  brushSize?: number;
  onBrushSizeChange?: (size: number) => void;
  /** Finalize the in-progress polyline/polygon/keypoint (same as pressing Enter). */
  onFinishDrawing?: () => void;
  /** Discard the in-progress shape (same as pressing Esc). */
  onCancelDrawing?: () => void;
  /** Select tool with a single polygon/polyline selected: show the per-vertex
   *  edit shortcuts (move/add/remove point). */
  vertexEditing?: boolean;
  /** Select tool with a single keypoints annotation selected: show the joint
   *  edit shortcuts (move joint, move skeleton, toggle joint). */
  keypointEditing?: boolean;
}

const BRUSH_MIN = 1;
const BRUSH_MAX = 128;

/** Tokens for the keys currently held, used to highlight the matching badges. */
function keyTokens(e: KeyboardEvent): string[] {
  const k = e.key;
  if (k === ' ' || e.code === 'Space') return ['Space'];
  if (k === 'Enter') return ['Enter'];
  if (k === 'Delete' || k === 'Backspace') return ['Del'];
  if (k === 'Tab') return ['Tab'];
  if (k === 'Escape') return ['Esc'];
  if (k === 'ArrowLeft') return ['←', 'Arrow'];
  if (k === 'ArrowRight') return ['→', 'Arrow'];
  if (k === 'ArrowUp') return ['↑', 'Arrow'];
  if (k === 'ArrowDown') return ['↓', 'Arrow'];
  if (k.length === 1) return [/[a-z]/i.test(k) ? k.toUpperCase() : k];
  return [];
}

/**
 * Bottom-left card listing the active tool's interactions plus its contextual
 * options (brush size, finish/cancel while drawing). Keys light up while held so
 * the available controls for the current tool are always one glance away.
 */
function ToolHintsOverlay({
  activeTool,
  drawingState,
  brushSize = 16,
  onBrushSizeChange,
  onFinishDrawing,
  onCancelDrawing,
  vertexEditing = false,
  keypointEditing = false,
}: ToolHintsOverlayProps) {
  const {t} = useEditorI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [pressed, setPressed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const sync = (e: KeyboardEvent, down: boolean) => {
      setPressed(prev => {
        const next = new Set(prev);
        if (e.shiftKey) next.add('Shift');
        else next.delete('Shift');
        if (e.ctrlKey || e.metaKey) next.add('Ctrl');
        else next.delete('Ctrl');
        for (const tok of keyTokens(e)) {
          if (down) next.add(tok);
          else next.delete(tok);
        }
        return next;
      });
    };
    const onDown = (e: KeyboardEvent) => sync(e, true);
    const onUp = (e: KeyboardEvent) => sync(e, false);
    const onBlur = () => setPressed(new Set());
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const def = TOOL_DEF_MAP[activeTool];
  if (!def) return null;
  const Icon = def.icon;

  const helpRows = toolHelpFor(activeTool);
  const sceneNav = SCENE_NAV;

  const isBrush = activeTool === 'brush' || activeTool === 'eraser';
  const isDrawing =
    (activeTool === 'polygon' ||
      activeTool === 'polyline' ||
      activeTool === 'keypoint') &&
    !!drawingState &&
    drawingState.tool === activeTool &&
    drawingState.points.length > 0;

  return (
    <div className="pointer-events-auto absolute bottom-3 left-3 z-10 w-60 rounded-lg border bg-background/90 text-popover-foreground shadow-md backdrop-blur">
      <button
        type="button"
        onClick={() => setCollapsed(c => !c)}
        className="flex w-full items-center gap-2 rounded-t-lg px-3 py-2 hover:bg-accent/50"
        aria-expanded={!collapsed}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left text-sm font-semibold">
          {t(def.labelKey as 'annotate.tools.select')}
        </span>
        <Kbd active={pressed.has(def.shortcut.toUpperCase())}>{def.shortcut}</Kbd>
        {collapsed ? (
          <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        )}
      </button>
      {!collapsed && (
        <div className="border-t px-3 py-2">
          {(isBrush || isDrawing) && (
            <div className="mb-2 flex flex-col gap-2 border-b pb-2">
              {isBrush && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0"
                    aria-label={t('annotate.help.decreaseSize')}
                    onClick={() =>
                      onBrushSizeChange?.(Math.max(BRUSH_MIN, brushSize - 2))
                    }
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <Slider
                    className="flex-1"
                    min={BRUSH_MIN}
                    max={BRUSH_MAX}
                    step={1}
                    value={[Math.min(BRUSH_MAX, Math.max(BRUSH_MIN, brushSize))]}
                    onValueChange={([v]) => onBrushSizeChange?.(v)}
                    aria-label={t('annotate.brush.size')}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 shrink-0"
                    aria-label={t('annotate.help.increaseSize')}
                    onClick={() =>
                      onBrushSizeChange?.(Math.min(BRUSH_MAX, brushSize + 2))
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="w-7 shrink-0 text-right font-mono text-xs">
                    {brushSize}
                  </span>
                </div>
              )}
              {isDrawing && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    className="h-7 flex-1 text-xs"
                    onClick={onFinishDrawing}
                  >
                    <Check className="mr-1 h-3.5 w-3.5" />
                    {t('annotate.help.finish')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    onClick={onCancelDrawing}
                  >
                    <X className="mr-1 h-3.5 w-3.5" />
                    {t('annotate.toolOptions.cancel')}
                  </Button>
                </div>
              )}
            </div>
          )}
          <HelpRowList rows={helpRows} pressed={pressed} />
          {vertexEditing && (
            <div className="mt-2 border-t pt-2">
              <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                {t('annotate.help.editPoints')}
              </div>
              <HelpRowList rows={VERTEX_EDIT_HELP} pressed={pressed} />
            </div>
          )}
          {keypointEditing && (
            <div className="mt-2 border-t pt-2">
              <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                {t('annotate.help.editJoints')}
              </div>
              <HelpRowList rows={KEYPOINT_EDIT_HELP} pressed={pressed} />
            </div>
          )}
          <div className="mt-2 border-t pt-2">
            <HelpRowList rows={sceneNav} pressed={pressed} />
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(ToolHintsOverlay);
