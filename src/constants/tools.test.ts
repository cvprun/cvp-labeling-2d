import {describe, expect, it} from 'vitest';

import {
  EDITOR_KIND_TOOLS,
  editorKindOf,
  kindTools,
  SCENE_NAV,
  shortcutGroupsFor,
  TOOL_DEF_MAP,
  type EditorKind,
  toolForShortcut,
} from '@/constants/tools';

const KINDS: EditorKind[] = ['image', 'video'];

describe('annotationTools', () => {
  // The page dispatcher maps a letter to the FIRST tool of the active kind
  // carrying it, so a duplicate silently makes the later tool unreachable.
  it.each(KINDS)('gives every %s tool a distinct shortcut', kind => {
    const shortcuts = EDITOR_KIND_TOOLS[kind].map(tool => TOOL_DEF_MAP[tool].shortcut);
    expect(new Set(shortcuts).size).toBe(shortcuts.length);
  });

  it.each(KINDS)('defines every %s tool', kind => {
    for (const tool of EDITOR_KIND_TOOLS[kind]) {
      expect(TOOL_DEF_MAP[tool]).toBeDefined();
    }
  });

  it('offers the comment tool in every editor kind', () => {
    for (const kind of KINDS) {
      expect(EDITOR_KIND_TOOLS[kind]).toContain('comment');
    }
  });

  // 클라우드 · 에이전트 분할(매직 완드)은 옮기지 않았다. W 는 어느 도구에도 묶이지 않는다.
  it('offers no magic wand in any editor kind', () => {
    for (const kind of KINDS) {
      expect(EDITOR_KIND_TOOLS[kind]).not.toContain('magic-wand');
      expect(toolForShortcut(kind, 'w')).toBeUndefined();
    }
  });

  it('keeps the comment shortcut consistent across editor kinds', () => {
    for (const kind of KINDS) {
      expect(toolForShortcut(kind, 'c')).toBe('comment');
    }
  });

  it('drops the comment tool and its shortcuts without the issues feature', () => {
    for (const kind of KINDS) {
      const features = {issues: false};
      expect(kindTools(kind, features)).not.toContain('comment');
      expect(kindTools(kind, features)).toHaveLength(
        EDITOR_KIND_TOOLS[kind].length - 1
      );
      expect(toolForShortcut(kind, 'c', features)).toBeUndefined();
      const labels = shortcutGroupsFor(kind, features).flatMap(g =>
        g.rows.map(r => r.label)
      );
      expect(labels).not.toContain('annotate.tools.comment');
      expect(labels).not.toContain('annotate.help.toggleComments');
      expect(labels).toContain('annotate.help.toggleLabels');
    }
  });

  it('selects the brush with B', () => {
    expect(toolForShortcut('image', 'b')).toBe('brush');
  });

  it('ignores a letter no tool of the kind claims', () => {
    expect(toolForShortcut('image', 'q')).toBeUndefined();
  });

  describe('media editor kinds', () => {
    it('opens video samples as video and everything else as images', () => {
      expect(editorKindOf('image')).toBe('image');
      expect(editorKindOf('video')).toBe('video');
      expect(editorKindOf(undefined)).toBe('image');
    });

    it('has no time-series tools or shortcuts', () => {
      const labels = KINDS.flatMap(kind => [
        ...shortcutGroupsFor(kind).flatMap(g => g.rows.map(r => r.label)),
        ...SCENE_NAV.map(r => r.label),
      ]);
      expect(labels.filter(label => label.startsWith('annotate.help.ts'))).toEqual([]);
      expect(Object.keys(TOOL_DEF_MAP)).not.toContain('range');
    });

    it('shows the video rows only in the video editor', () => {
      const labels = (kind: EditorKind) =>
        shortcutGroupsFor(kind).flatMap(g => g.rows.map(r => r.label));
      expect(labels('video')).toContain('annotate.help.playPause');
      expect(labels('image')).not.toContain('annotate.help.playPause');
    });
  });
});
