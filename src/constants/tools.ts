import {
  Brush,
  Circle,
  CircleDot,
  Diamond,
  Eraser,
  MessageSquarePlus,
  MousePointer2,
  Move,
  Pentagon,
  PersonStanding,
  Spline,
  Square,
  type LucideIcon,
} from 'lucide-react';

import type {EditorTool} from '@/store/annotation-editor';

// ---------------------------------------------------------------------------
// This file is the single source of truth for the labeling editors: which
// editor kinds exist (image / video), which tools each kind offers, every
// tool's shortcut and help card, the scene-navigation footer,
// and the full shortcut-dialog reference. UI components and the page-level
// keydown dispatcher all derive from the tables below — never hardcode a
// tool list or a tool shortcut letter anywhere else.
// ---------------------------------------------------------------------------

/** Labeling editor kinds, keyed by the sample's dataset/sample type. */
export type EditorKind = 'image' | 'video';

/** Editor kind for a sample's `sample_type` (unknown types edit as images). */
export function editorKindOf(sampleType: string | undefined | null): EditorKind {
  return sampleType === 'video' ? 'video' : 'image';
}

/**
 * Help-badge sentinels. 'click'/'rightclick'/'dblclick' render a mouse glyph
 * (left button, right button, double left click), 'drag'/'wheel' render a
 * localized word, 'or' renders a muted separator between alternative gestures,
 * and `key:X` renders the literal key.
 */
export type HelpBadge =
  | 'click'
  | 'rightclick'
  | 'middleclick'
  | 'dblclick'
  | 'drag'
  | 'wheel'
  | 'or'
  | `key:${string}`;

export interface HelpRow {
  /** i18n key under `annotate.help.*`. */
  label: string;
  badges: readonly HelpBadge[];
}

export interface ToolDef {
  tool: EditorTool;
  icon: LucideIcon;
  /** i18n key under `annotate.tools.*`. */
  labelKey: string;
  shortcut: string;
  help: readonly HelpRow[];
}

// Single source of truth for the toolbar buttons, their tooltips, and the
// bottom-left "current tool" hint overlay. The select tool carries the full
// PowerPoint-style manipulation set so the overlay teaches it at a glance.
export const TOOL_DEFS: readonly ToolDef[] = [
  {
    tool: 'select',
    icon: MousePointer2,
    labelKey: 'annotate.tools.select',
    shortcut: 'V',
    help: [
      {label: 'annotate.help.selectObject', badges: ['click']},
      {label: 'annotate.help.multiSelect', badges: ['key:Shift', 'click']},
      {label: 'annotate.help.moveObject', badges: ['drag']},
      {label: 'annotate.help.marqueeSelect', badges: ['drag']},
      {label: 'annotate.help.nudge', badges: ['key:←↑↓→']},
      {label: 'annotate.help.duplicate', badges: ['key:Ctrl', 'key:D']},
      {label: 'annotate.help.delete', badges: ['key:Del']},
      {label: 'annotate.help.contextMenu', badges: ['rightclick']},
    ],
  },
  {
    tool: 'pan',
    icon: Move,
    labelKey: 'annotate.tools.pan',
    shortcut: 'M',
    help: [{label: 'annotate.help.moveScene', badges: ['drag']}],
  },
  {
    tool: 'point',
    icon: CircleDot,
    labelKey: 'annotate.tools.point',
    shortcut: 'P',
    help: [{label: 'annotate.help.createPoint', badges: ['click']}],
  },
  {
    tool: 'rectangle',
    icon: Square,
    labelKey: 'annotate.tools.rectangle',
    shortcut: 'R',
    help: [
      {label: 'annotate.help.drawShape', badges: ['drag']},
      {label: 'annotate.help.constrainSquare', badges: ['key:Shift', 'drag']},
      {label: 'annotate.help.drawFromCenter', badges: ['key:Ctrl', 'drag']},
    ],
  },
  {
    tool: 'rotated-rectangle',
    icon: Diamond,
    labelKey: 'annotate.tools.rotatedRectangle',
    shortcut: 'O',
    help: [
      {label: 'annotate.help.drawShape', badges: ['drag']},
      {label: 'annotate.help.constrainSquare', badges: ['key:Shift', 'drag']},
      {label: 'annotate.help.drawFromCenter', badges: ['key:Ctrl', 'drag']},
    ],
  },
  {
    tool: 'ellipse',
    icon: Circle,
    labelKey: 'annotate.tools.ellipse',
    shortcut: 'E',
    help: [
      {label: 'annotate.help.drawShape', badges: ['drag']},
      {label: 'annotate.help.constrainSquare', badges: ['key:Shift', 'drag']},
      {label: 'annotate.help.drawFromCenter', badges: ['key:Ctrl', 'drag']},
    ],
  },
  {
    tool: 'polyline',
    icon: Spline,
    labelKey: 'annotate.tools.polyline',
    shortcut: 'L',
    help: [
      {label: 'annotate.help.addPoint', badges: ['click']},
      {label: 'annotate.help.finish', badges: ['key:Enter', 'or', 'dblclick']},
      {label: 'annotate.help.cancelDraw', badges: ['key:Esc']},
    ],
  },
  {
    tool: 'polygon',
    icon: Pentagon,
    labelKey: 'annotate.tools.polygon',
    shortcut: 'G',
    help: [
      {label: 'annotate.help.addPoint', badges: ['click']},
      {label: 'annotate.help.finish', badges: ['key:Enter', 'or', 'dblclick']},
      {label: 'annotate.help.closeShape', badges: ['click']},
      {label: 'annotate.help.startHole', badges: ['key:Shift', 'click']},
      {label: 'annotate.help.cancelDraw', badges: ['key:Esc']},
    ],
  },
  {
    tool: 'brush',
    icon: Brush,
    labelKey: 'annotate.tools.brush',
    shortcut: 'B',
    help: [
      {label: 'annotate.help.paint', badges: ['drag']},
      {label: 'annotate.help.decreaseSize', badges: ['key:[']},
      {label: 'annotate.help.increaseSize', badges: ['key:]']},
    ],
  },
  {
    tool: 'eraser',
    icon: Eraser,
    labelKey: 'annotate.tools.eraser',
    shortcut: 'X',
    help: [
      {label: 'annotate.help.erase', badges: ['drag']},
      {label: 'annotate.help.decreaseSize', badges: ['key:[']},
      {label: 'annotate.help.increaseSize', badges: ['key:]']},
    ],
  },
  {
    tool: 'keypoint',
    icon: PersonStanding,
    labelKey: 'annotate.tools.keypoint',
    shortcut: 'K',
    help: [
      {label: 'annotate.help.placeNode', badges: ['click']},
      {label: 'annotate.help.finish', badges: ['key:Enter']},
    ],
  },
  // Last, after every drawing tool: the toolbar renders in TOOL_DEFS order, so
  // this is what puts the review pin at the bottom in every editor kind.
  {
    tool: 'comment',
    icon: MessageSquarePlus,
    labelKey: 'annotate.tools.comment',
    shortcut: 'C',
    help: [{label: 'annotate.help.placeComment', badges: ['click']}],
  },
] as const;

/** Quick lookup by tool id. */
export const TOOL_DEF_MAP: Record<string, ToolDef> = Object.fromEntries(
  TOOL_DEFS.map(d => [d.tool, d])
);

/**
 * Which tools each editor kind offers. The toolbar keeps TOOL_DEFS order and
 * only filters by this list, so reordering here changes nothing on screen.
 * Within one kind no two tools may share a shortcut letter — the page keydown
 * dispatcher maps a letter to the first matching tool of the active kind.
 */
export const EDITOR_KIND_TOOLS: Record<EditorKind, readonly EditorTool[]> = {
  image: [
    'select',
    'pan',
    'rectangle',
    'rotated-rectangle',
    'ellipse',
    'polygon',
    'polyline',
    'point',
    'keypoint',
    'brush',
    'eraser',
    'comment',
  ],
  video: [
    'select',
    'pan',
    'rectangle',
    'rotated-rectangle',
    'ellipse',
    'polygon',
    'polyline',
    'point',
    'keypoint',
    'brush',
    'eraser',
    'comment',
  ],
};

/**
 * host 의 선택 묶음 중 도구 · 단축키에 걸린 것(docs/guides/host-port.md "선택 묶음"). 거짓이면 그 묶음의 도구와
 * 단축키 창의 줄을 뺀다.
 */
export interface ToolFeatures {
  issues: boolean;
}

export const ALL_TOOL_FEATURES: ToolFeatures = {issues: true};

/** 묶음이 있어야 보이는 도구. */
const FEATURE_TOOLS: Partial<Record<EditorTool, keyof ToolFeatures>> = {
  comment: 'issues',
};

/** The tools the given editor kind offers, without those of a missing feature. */
export function kindTools(
  kind: EditorKind,
  features: ToolFeatures = ALL_TOOL_FEATURES
): readonly EditorTool[] {
  return EDITOR_KIND_TOOLS[kind].filter(tool => {
    const feature = FEATURE_TOOLS[tool];
    return feature === undefined || features[feature];
  });
}

/** The tool a plain letter key selects in the given editor kind, if any. */
export function toolForShortcut(
  kind: EditorKind,
  key: string,
  features: ToolFeatures = ALL_TOOL_FEATURES
): EditorTool | undefined {
  const upper = key.toUpperCase();
  return kindTools(kind, features).find(tool => TOOL_DEF_MAP[tool].shortcut === upper);
}

// Shown at the bottom of every tool's help card (toolbar tooltip + overlay).
export const SCENE_NAV: readonly HelpRow[] = [
  {label: 'annotate.help.zoom', badges: ['wheel']},
  {label: 'annotate.help.moveScene', badges: ['middleclick', 'drag']},
] as const;

/** The active tool's help rows. */
export function toolHelpFor(tool: EditorTool): readonly HelpRow[] {
  return TOOL_DEF_MAP[tool]?.help ?? [];
}

// Vertex-editing actions surfaced in the select tool's hint overlay while a
// single polygon/polyline is selected (its vertices are then editable).
export const VERTEX_EDIT_HELP: readonly HelpRow[] = [
  {label: 'annotate.help.movePoint', badges: ['drag']},
  {label: 'annotate.help.insertPoint', badges: ['click']},
  // Right-click is the discoverable gesture; Ctrl/Alt-click also work.
  {
    label: 'annotate.help.removePoint',
    badges: ['rightclick', 'or', 'key:Ctrl', 'click'],
  },
  {label: 'annotate.help.cleanupPoints', badges: ['key:Shift', 'key:S']},
] as const;

// Joint-editing actions surfaced while a single keypoints annotation is
// selected (drag a joint, drag a bone to move all, right-click to cycle a
// joint's visibility: visible -> occluded -> absent).
export const KEYPOINT_EDIT_HELP: readonly HelpRow[] = [
  {label: 'annotate.help.moveJoint', badges: ['drag']},
  {label: 'annotate.help.moveSkeleton', badges: ['drag']},
  {
    label: 'annotate.help.cycleJoint',
    badges: ['rightclick', 'or', 'key:Ctrl', 'click'],
  },
] as const;

// Tools that get an extra tip line under their actions.
export const TOOL_TIP: Partial<Record<EditorTool, string>> = {
  point: 'annotate.help.pointTip',
  keypoint: 'annotate.help.keypointTip',
};

export interface ShortcutRow {
  /** i18n key for the action description. */
  label: string;
  /** Key tokens joined with '+', or special tokens (mouse/word). */
  keys: readonly HelpBadge[];
  /** Editor kinds the row applies to; omitted = every kind. */
  kinds?: readonly EditorKind[];
  /** The host feature the row needs; omitted = always shown. */
  feature?: keyof ToolFeatures;
}

export interface ShortcutGroup {
  /** i18n key under `annotate.shortcuts.cat.*`. */
  titleKey: string;
  rows: readonly ShortcutRow[];
}

/** The shortcuts-dialog "Tools" group, generated from the kind's toolbar. */
export function toolShortcutGroup(
  kind: EditorKind,
  features: ToolFeatures = ALL_TOOL_FEATURES
): ShortcutGroup {
  return {
    titleKey: 'annotate.shortcuts.cat.tools',
    rows: kindTools(kind, features)
      .map(tool => TOOL_DEF_MAP[tool])
      .filter(def => def.shortcut.length === 1)
      .map(def => ({
        label: def.labelKey,
        keys: [`key:${def.shortcut}` as HelpBadge],
      })),
  };
}

// Full reference shown in the "keyboard shortcuts" dialog, filtered per editor
// kind. The tools group is generated by toolShortcutGroup(kind) — keep every
// other row's `kinds` tag in sync with the page keydown dispatcher.
export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    titleKey: 'annotate.shortcuts.cat.selection',
    rows: [
      {label: 'annotate.help.selectObject', keys: ['click']},
      {label: 'annotate.help.multiSelect', keys: ['key:Shift', 'click']},
      {label: 'annotate.help.toggleSelect', keys: ['key:Ctrl', 'click']},
      {label: 'annotate.help.rangeSelect', keys: ['key:Shift', 'click']},
      {label: 'annotate.help.selectAll', keys: ['key:Ctrl', 'key:A']},
      {label: 'annotate.help.cycleObjects', keys: ['key:Tab']},
      {label: 'annotate.help.deselect', keys: ['key:Esc']},
    ],
  },
  {
    titleKey: 'annotate.shortcuts.cat.edit',
    rows: [
      {label: 'annotate.help.nudge', keys: ['key:←↑↓→']},
      {label: 'annotate.help.nudgeFast', keys: ['key:Shift', 'key:←↑↓→']},
      {label: 'annotate.help.duplicate', keys: ['key:Ctrl', 'key:D']},
      {label: 'annotate.help.copy', keys: ['key:Ctrl', 'key:C']},
      {label: 'annotate.help.paste', keys: ['key:Ctrl', 'key:V']},
      {label: 'annotate.help.clonePrev', keys: ['key:Ctrl', 'key:Shift', 'key:V']},
      {label: 'annotate.help.cleanupPoints', keys: ['key:Shift', 'key:S']},
      {label: 'annotate.help.delete', keys: ['key:Del']},
      {label: 'annotate.undo', keys: ['key:Ctrl', 'key:Z']},
      {label: 'annotate.redo', keys: ['key:Ctrl', 'key:Shift', 'key:Z']},
      {label: 'annotate.save', keys: ['key:Ctrl', 'key:S']},
    ],
  },
  {
    titleKey: 'annotate.shortcuts.cat.view',
    rows: [
      {label: 'annotate.help.zoom', keys: ['wheel']},
      {label: 'annotate.help.moveScene', keys: ['middleclick', 'drag']},
      {label: 'annotate.help.toggleGrid', keys: ['key:Shift', 'key:G']},
      {label: 'annotate.help.toggleLabels', keys: ['key:Shift', 'key:L']},
      {
        label: 'annotate.help.toggleComments',
        keys: ['key:Shift', 'key:C'],
        feature: 'issues',
      },
      {label: 'annotate.help.opacity', keys: ['key:Shift', 'key:+/−']},
      {label: 'annotate.help.brushSize', keys: ['key:[', 'key:]']},
    ],
  },
  {
    titleKey: 'annotate.shortcuts.cat.navigation',
    rows: [
      {label: 'annotate.help.prevSample', keys: ['key:PageUp']},
      {label: 'annotate.help.nextSample', keys: ['key:PageDown']},
      {label: 'annotate.help.selectClass', keys: ['key:0–9']},
    ],
  },
  {
    titleKey: 'annotate.shortcuts.cat.video',
    rows: [
      {label: 'annotate.help.playPause', keys: ['key:Space'], kinds: ['video']},
      {
        label: 'annotate.help.stepFrame',
        keys: ['key:←', 'key:→'],
        kinds: ['video'],
      },
      {
        label: 'annotate.help.jumpFrames',
        keys: ['key:Shift', 'key:←→'],
        kinds: ['video'],
      },
      {
        label: 'annotate.help.firstLastFrame',
        keys: ['key:Home', 'key:End'],
        kinds: ['video'],
      },
    ],
  },
] as const;

/** The dialog groups (tools first) filtered down to one editor kind and its features. */
export function shortcutGroupsFor(
  kind: EditorKind,
  features: ToolFeatures = ALL_TOOL_FEATURES
): ShortcutGroup[] {
  const groups = SHORTCUT_GROUPS.map(group => ({
    titleKey: group.titleKey,
    rows: group.rows.filter(
      row =>
        (!row.kinds || row.kinds.includes(kind)) &&
        (row.feature === undefined || features[row.feature])
    ),
  })).filter(group => group.rows.length > 0);
  return [toolShortcutGroup(kind, features), ...groups];
}
