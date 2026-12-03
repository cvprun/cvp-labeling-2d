import type {KeypointPreset, KeypointPresetNode} from '@/types/dataset';

/** Default accent color for a new skeleton preset / keypoint class. */
export const DEFAULT_SKELETON_COLOR = '#FF3B30';

/**
 * Shape stored under `classes.settings.skeleton`. `nodes`/`edges` match what the
 * class editor and the labeling runtime read; `layout` keeps the schematic joint
 * positions so a preset can round-trip back into the graphical editor.
 */
export interface SkeletonSettings {
  nodes: string[];
  edges: Array<[number, number]>;
  layout?: Array<[number, number]>;
  /** Joint diameter (schematic px) carried from the preset. */
  pointSize?: number;
  /** Bone stroke width (schematic px) carried from the preset. */
  lineWidth?: number;
  /** Source preset id, so the editor can show which preset a class uses. */
  presetId?: string;
  /**
   * Source preset name, snapshotted at creation so the class editor can label
   * the skeleton even after the original preset is renamed or deleted.
   */
  presetName?: string;
}

/** Build the `settings` object (with a `skeleton` key) for a keypoint class. */
export function skeletonSettingsFromPreset(preset: KeypointPreset): {
  skeleton: SkeletonSettings;
} {
  return {
    skeleton: {
      nodes: preset.nodes.map(n => n.name),
      edges: preset.edges,
      layout: preset.nodes.map(n => [n.x, n.y] as [number, number]),
      pointSize: preset.point_size,
      lineWidth: preset.line_width,
      presetId: preset.id,
      presetName: preset.name,
    },
  };
}

/** Read a class's stored skeleton template back into a structured form. */
export function skeletonFromSettings(
  settings: Record<string, unknown> | undefined
): SkeletonSettings | undefined {
  const skel = settings?.skeleton as SkeletonSettings | undefined;
  if (!skel || !Array.isArray(skel.nodes) || skel.nodes.length === 0) {
    return undefined;
  }
  return {
    nodes: skel.nodes,
    edges: Array.isArray(skel.edges) ? skel.edges : [],
    layout: Array.isArray(skel.layout) ? skel.layout : undefined,
    pointSize: typeof skel.pointSize === 'number' ? skel.pointSize : undefined,
    lineWidth: typeof skel.lineWidth === 'number' ? skel.lineWidth : undefined,
    presetId: typeof skel.presetId === 'string' ? skel.presetId : undefined,
    presetName: typeof skel.presetName === 'string' ? skel.presetName : undefined,
  };
}

/**
 * Recover which preset a class's stored skeleton came from. Prefers the id
 * recorded in `settings` (newer classes); falls back to matching joint names so
 * classes saved before the id was stored still resolve to their preset.
 */
export function matchSkeletonPresetId(
  settings: Record<string, unknown> | undefined,
  presets: KeypointPreset[]
): string | null {
  const skel = skeletonFromSettings(settings);
  if (!skel) {
    return null;
  }
  if (skel.presetId && presets.some(p => p.id === skel.presetId)) {
    return skel.presetId;
  }
  const match = presets.find(
    p =>
      p.nodes.length === skel.nodes.length &&
      p.nodes.every((n, i) => n.name === skel.nodes[i])
  );
  return match?.id ?? null;
}

/**
 * Lay nodes out on a circle when a preset has none yet, so a fresh preset still
 * renders something sensible in the editor.
 */
export function radialLayout(count: number, radius = 160): KeypointPresetNode[] {
  return Array.from({length: count}, (_, i) => {
    const angle = (i / Math.max(count, 1)) * Math.PI * 2 - Math.PI / 2;
    return {
      name: `joint_${i}`,
      x: Math.round(radius + radius * Math.cos(angle)),
      y: Math.round(radius + radius * Math.sin(angle)),
    };
  });
}
