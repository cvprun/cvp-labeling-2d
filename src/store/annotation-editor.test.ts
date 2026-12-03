import {beforeEach, describe, expect, it} from 'vitest';

import {
  beginEditGesture,
  DISPLAY_DEFAULTS,
  endEditGesture,
  useAnnotationEditor,
} from '@/store/annotation-editor';

beforeEach(() => {
  useAnnotationEditor.getState().resetEditor();
});

describe('annotation-editor store', () => {
  it('setTool clears selection and drawing state', () => {
    useAnnotationEditor.setState({
      selectedIds: ['a'],
      drawingState: {tool: 'polygon', points: [[0, 0]], classId: 'c1'},
    });
    useAnnotationEditor.getState().setTool('rectangle');
    const s = useAnnotationEditor.getState();
    expect(s.activeTool).toBe('rectangle');
    expect(s.selectedIds).toEqual([]);
    expect(s.drawingState).toBeNull();
  });

  it('addAnnotation appends annotation and marks dirty', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
    });
    const s = useAnnotationEditor.getState();
    expect(s.annotations).toHaveLength(1);
    expect(s.annotations[0].id).toBe(id);
    expect(s.isDirty).toBe(true);
    expect(s.selectedIds).toEqual([id]);
  });

  it('addAnnotations adds every input in a single undo step', () => {
    const ids = useAnnotationEditor.getState().addAnnotations([
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 5, height: 5},
      },
      {
        classId: 'c2',
        geometryType: 'rectangle',
        geometry: {x: 5, y: 5, width: 5, height: 5},
      },
      {classId: 'c2', geometryType: 'point', geometry: {x: 9, y: 9}},
    ]);
    expect(ids).toHaveLength(3);
    const added = useAnnotationEditor.getState();
    expect(added.annotations).toHaveLength(3);
    expect(added.selectedIds).toEqual(ids);
    expect(added.isDirty).toBe(true);
    // The whole batch is one edit: a single Ctrl+Z takes all 3 back.
    useAnnotationEditor.temporal.getState().undo();
    expect(useAnnotationEditor.getState().annotations).toHaveLength(0);
  });

  it('addAnnotations leaves the active tool alone and no-ops on an empty batch', () => {
    useAnnotationEditor.getState().setTool('polygon');
    expect(useAnnotationEditor.getState().addAnnotations([])).toEqual([]);
    expect(useAnnotationEditor.getState().annotations).toHaveLength(0);
    // A batch add is not a drawing gesture, so it must not hand control to
    // the select tool the way finishing a shape does.
    useAnnotationEditor.getState().addAnnotations([
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 5, height: 5},
      },
    ]);
    expect(useAnnotationEditor.getState().activeTool).toBe('polygon');
  });

  it('addAnnotations stamps the current frame on video and honours an explicit one', () => {
    useAnnotationEditor
      .getState()
      .setSampleMeta({sampleType: 'video', totalFrames: 100, fps: 30});
    useAnnotationEditor.getState().setCurrentFrame(7);
    const ids = useAnnotationEditor.getState().addAnnotations([
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 5, height: 5},
      },
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 5, height: 5},
        frameIndex: 2,
      },
    ]);
    const byId = new Map(
      useAnnotationEditor.getState().annotations.map(a => [a.id, a] as const)
    );
    expect(byId.get(ids[0])?.frameIndex).toBe(7);
    expect(byId.get(ids[1])?.frameIndex).toBe(2);
  });

  it('deleteAnnotations removes by ids', () => {
    const id1 = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
    });
    const id2 = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 10, y: 10, width: 10, height: 10},
    });
    useAnnotationEditor.getState().deleteAnnotations([id1]);
    const s = useAnnotationEditor.getState();
    expect(s.annotations.map(a => a.id)).toEqual([id2]);
  });

  it('selectAnnotation supports add and toggle modes', () => {
    useAnnotationEditor.setState({annotations: [], selectedIds: []});
    useAnnotationEditor.getState().selectAnnotation('a');
    useAnnotationEditor.getState().selectAnnotation('b', 'add');
    expect(useAnnotationEditor.getState().selectedIds).toEqual(['a', 'b']);
    // 'add' never removes an already-selected object.
    useAnnotationEditor.getState().selectAnnotation('a', 'add');
    expect(useAnnotationEditor.getState().selectedIds).toEqual(['a', 'b']);
    // 'toggle' removes it, then puts it back.
    useAnnotationEditor.getState().selectAnnotation('a', 'toggle');
    expect(useAnnotationEditor.getState().selectedIds).toEqual(['b']);
    useAnnotationEditor.getState().selectAnnotation('a', 'toggle');
    expect(useAnnotationEditor.getState().selectedIds).toEqual(['b', 'a']);
    // 'replace' collapses the selection to the clicked object.
    useAnnotationEditor.getState().selectAnnotation('b');
    expect(useAnnotationEditor.getState().selectedIds).toEqual(['b']);
  });

  it('toggleVisibility flips is_hidden', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
    });
    useAnnotationEditor.getState().toggleVisibility(id);
    expect(useAnnotationEditor.getState().annotations[0].isHidden).toBe(true);
  });

  it('loadAnnotations imports server annotations and clears dirty', () => {
    useAnnotationEditor.getState().loadAnnotations([
      {
        id: 'srv-1',
        sample_id: 's1',
        class_id: 'c1',
        geometry_type: 'rectangle',
        geometry: {x: 0, y: 0, width: 10, height: 10},
        frame_index: null,
        track_id: null,
        is_locked: false,
        is_hidden: false,
        sort_order: 0,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
    ]);
    const s = useAnnotationEditor.getState();
    expect(s.annotations).toHaveLength(1);
    expect(s.annotations[0].serverId).toBe('srv-1');
    expect(s.isDirty).toBe(false);
  });

  it('loadAnnotations maps server track_id to editor trackId', () => {
    useAnnotationEditor.getState().loadAnnotations([
      {
        id: 'srv-1',
        sample_id: 's1',
        class_id: 'c1',
        geometry_type: 'rectangle',
        geometry: {x: 0, y: 0, width: 10, height: 10},
        frame_index: 0,
        track_id: 'track-A',
        is_locked: false,
        is_hidden: false,
        sort_order: 0,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: 'srv-2',
        sample_id: 's1',
        class_id: 'c1',
        geometry_type: 'rectangle',
        geometry: {x: 5, y: 5, width: 10, height: 10},
        frame_index: 1,
        track_id: 'track-A',
        is_locked: false,
        is_hidden: false,
        sort_order: 0,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
    ]);
    const s = useAnnotationEditor.getState();
    expect(s.annotations.map(a => a.trackId)).toEqual(['track-A', 'track-A']);
  });

  it('zoomIn and zoomOut are clamped', () => {
    useAnnotationEditor.setState({stageScale: 9});
    useAnnotationEditor.getState().zoomIn();
    expect(useAnnotationEditor.getState().stageScale).toBeLessThanOrEqual(10);
    useAnnotationEditor.setState({stageScale: 0.15});
    useAnnotationEditor.getState().zoomOut();
    expect(useAnnotationEditor.getState().stageScale).toBeGreaterThanOrEqual(0.1);
  });

  it('zoomTo pins the viewport center and clamps', () => {
    // 스테이지 중심(100,100)에 있던 세계 좌표가 배율 2배 후에도 중심에 남는다.
    useAnnotationEditor.setState({stageScale: 1, stagePosition: {x: -50, y: -50}});
    useAnnotationEditor.getState().zoomTo(2, {width: 200, height: 200});
    const s = useAnnotationEditor.getState();
    expect(s.stageScale).toBe(2);
    expect(s.stagePosition).toEqual({x: -200, y: -200});

    useAnnotationEditor.getState().zoomTo(999, {width: 200, height: 200});
    expect(useAnnotationEditor.getState().stageScale).toBe(10);
  });

  it('fitToScreen scales image to fill and center the stage', () => {
    useAnnotationEditor.setState({imageSize: {width: 100, height: 100}});
    useAnnotationEditor.getState().fitToScreen({width: 200, height: 200});
    const s = useAnnotationEditor.getState();
    expect(s.stageScale).toBe(2);
    expect(s.stagePosition).toEqual({x: 0, y: 0});
  });

  it('fitToScreen preserves aspect ratio and centers on the free axis', () => {
    useAnnotationEditor.setState({imageSize: {width: 100, height: 50}});
    useAnnotationEditor.getState().fitToScreen({width: 200, height: 200});
    const s = useAnnotationEditor.getState();
    expect(s.stageScale).toBe(2);
    expect(s.stagePosition).toEqual({x: 0, y: 50});
  });

  it('copySelection stores selected annotations in clipboard', () => {
    const id1 = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
    });
    useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 50, y: 50, width: 10, height: 10},
    });
    useAnnotationEditor.setState({selectedIds: [id1]});
    useAnnotationEditor.getState().copySelection();
    const s = useAnnotationEditor.getState();
    expect(s.clipboard).toHaveLength(1);
    expect(s.clipboard[0].id).toBe(id1);
  });

  it('pasteClipboard appends offset copies and selects them', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 100, y: 200, width: 10, height: 10},
    });
    useAnnotationEditor.setState({selectedIds: [id]});
    useAnnotationEditor.getState().copySelection();
    const newIds = useAnnotationEditor.getState().pasteClipboard();
    const s = useAnnotationEditor.getState();
    expect(s.annotations).toHaveLength(2);
    expect(newIds).toHaveLength(1);
    const pasted = s.annotations.find(a => a.id === newIds[0]);
    expect(pasted?.geometry).toEqual({x: 110, y: 210, width: 10, height: 10});
    expect(s.selectedIds).toEqual(newIds);
    expect(s.isDirty).toBe(true);
  });

  it('repeated pastes step further so copies do not stack', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
    });
    useAnnotationEditor.setState({selectedIds: [id]});
    useAnnotationEditor.getState().copySelection();
    const [first] = useAnnotationEditor.getState().pasteClipboard();
    const [second] = useAnnotationEditor.getState().pasteClipboard();
    const s = useAnnotationEditor.getState();
    const g1 = s.annotations.find(a => a.id === first)?.geometry;
    const g2 = s.annotations.find(a => a.id === second)?.geometry;
    expect(g1).toEqual({x: 10, y: 10, width: 10, height: 10});
    expect(g2).toEqual({x: 20, y: 20, width: 10, height: 10});
  });

  it('pasteClipboard({at}) centers the copy on the target point', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
    });
    useAnnotationEditor.setState({selectedIds: [id]});
    useAnnotationEditor.getState().copySelection();
    // Source center is (5, 5); centering it on (50, 80) shifts it by (45, 75).
    const [newId] = useAnnotationEditor.getState().pasteClipboard({at: {x: 50, y: 80}});
    const pasted = useAnnotationEditor.getState().annotations.find(a => a.id === newId);
    expect(pasted?.geometry).toEqual({x: 45, y: 75, width: 10, height: 10});
  });

  it('pasteClipboard is a no-op when clipboard is empty', () => {
    const before = useAnnotationEditor.getState().annotations.length;
    const newIds = useAnnotationEditor.getState().pasteClipboard();
    expect(newIds).toEqual([]);
    expect(useAnnotationEditor.getState().annotations).toHaveLength(before);
  });

  it('defaults object opacity to 10%', () => {
    expect(DISPLAY_DEFAULTS.objectOpacity).toBeCloseTo(0.1);
  });

  it('setObjectOpacity clamps to the 0..1 range', () => {
    useAnnotationEditor.getState().setObjectOpacity(2);
    expect(useAnnotationEditor.getState().objectOpacity).toBe(1);
    useAnnotationEditor.getState().setObjectOpacity(-1);
    expect(useAnnotationEditor.getState().objectOpacity).toBe(0);
    useAnnotationEditor.getState().setObjectOpacity(0.4);
    expect(useAnnotationEditor.getState().objectOpacity).toBeCloseTo(0.4);
  });

  it('display setters update fill/color/label modes', () => {
    useAnnotationEditor.getState().setFillMode('outline');
    useAnnotationEditor.getState().setColorMode('instance');
    useAnnotationEditor.getState().setShowLabels(false);
    const s = useAnnotationEditor.getState();
    expect(s.fillMode).toBe('outline');
    expect(s.colorMode).toBe('instance');
    expect(s.showLabels).toBe(false);
  });

  it('resetEditor preserves display preferences', () => {
    useAnnotationEditor.getState().setObjectOpacity(0.7);
    useAnnotationEditor.getState().setFillMode('outline');
    useAnnotationEditor.getState().resetEditor();
    const s = useAnnotationEditor.getState();
    expect(s.objectOpacity).toBeCloseTo(0.7);
    expect(s.fillMode).toBe('outline');
    expect(s.annotations).toEqual([]);
  });

  it('cloneFromPrevious appends server annotations as new unsaved objects', () => {
    const newIds = useAnnotationEditor.getState().cloneFromPrevious([
      {
        id: 'srv-1',
        sample_id: 'prev',
        class_id: 'c1',
        geometry_type: 'rectangle',
        geometry: {x: 1, y: 2, width: 3, height: 4},
        frame_index: null,
        track_id: null,
        is_locked: false,
        is_hidden: false,
        sort_order: 0,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
    ]);
    const s = useAnnotationEditor.getState();
    expect(newIds).toHaveLength(1);
    expect(s.annotations).toHaveLength(1);
    expect(s.annotations[0].serverId).toBeNull();
    expect(s.annotations[0].classId).toBe('c1');
    expect(s.isDirty).toBe(true);
  });

  it('cloneFromPrevious is a no-op for an empty source', () => {
    const newIds = useAnnotationEditor.getState().cloneFromPrevious([]);
    expect(newIds).toEqual([]);
    expect(useAnnotationEditor.getState().annotations).toEqual([]);
  });

  it('paste preserves rotation when offsetting a rotated rectangle', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10, rotation: 30},
    });
    useAnnotationEditor.setState({selectedIds: [id]});
    useAnnotationEditor.getState().copySelection();
    // Source center is (5, 5); centering on (10, 12) shifts it by (5, 7).
    const [newId] = useAnnotationEditor.getState().pasteClipboard({at: {x: 10, y: 12}});
    const pasted = useAnnotationEditor.getState().annotations.find(a => a.id === newId);
    expect(pasted?.geometry).toEqual({
      x: 5,
      y: 7,
      width: 10,
      height: 10,
      rotation: 30,
    });
  });

  it('paste offsets both exterior and interior rings of a polygon', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'polygon',
      geometry: {
        exterior: [
          [0, 0],
          [10, 0],
          [10, 10],
        ],
        interiors: [
          [
            [3, 3],
            [6, 3],
            [6, 6],
          ],
        ],
      },
    });
    useAnnotationEditor.setState({selectedIds: [id]});
    useAnnotationEditor.getState().copySelection();
    // Exterior bounds center is (5, 5); centering on (7, 7) shifts by (2, 2).
    const [newId] = useAnnotationEditor.getState().pasteClipboard({at: {x: 7, y: 7}});
    const pasted = useAnnotationEditor.getState().annotations.find(a => a.id === newId);
    expect(pasted?.geometry).toEqual({
      exterior: [
        [2, 2],
        [12, 2],
        [12, 12],
      ],
      interiors: [
        [
          [5, 5],
          [8, 5],
          [8, 8],
        ],
      ],
    });
  });

  it('addKeyframe assigns a shared trackId to source and clone', () => {
    const src = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
    });
    const cloneId = useAnnotationEditor.getState().addKeyframe(src, 5);
    const s = useAnnotationEditor.getState();
    const source = s.annotations.find(a => a.id === src);
    const clone = s.annotations.find(a => a.id === cloneId);
    expect(source?.trackId).toBeTruthy();
    expect(clone?.trackId).toBe(source?.trackId);
    expect(clone?.frameIndex).toBe(5);
    expect(s.selectedIds).toEqual([cloneId]);
  });

  it('addKeyframe pins the interpolated pose at the target frame', () => {
    // A rectangle track with keyframes at frame 0 and 10.
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
      trackId: 'track-A',
    });
    useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 20, y: 40, width: 10, height: 10},
      frameIndex: 10,
      trackId: 'track-A',
    });
    // Add a keyframe at frame 5 from the frame-0 annotation — it should carry the
    // midpoint pose, not the frame-0 source geometry.
    const newId = useAnnotationEditor.getState().addKeyframe(a, 5);
    const clone = useAnnotationEditor.getState().annotations.find(x => x.id === newId);
    expect(clone?.frameIndex).toBe(5);
    expect(clone?.geometry).toMatchObject({x: 10, y: 20, width: 10, height: 10});
  });

  it('addKeyframe falls back to the source geometry for a single-keyframe object', () => {
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 3, y: 4, width: 10, height: 10},
      frameIndex: 0,
    });
    const newId = useAnnotationEditor.getState().addKeyframe(a, 7);
    const clone = useAnnotationEditor.getState().annotations.find(x => x.id === newId);
    expect(clone?.geometry).toEqual({x: 3, y: 4, width: 10, height: 10});
  });

  it('materializeKeyframe promotes a tracked edit into a real keyframe', () => {
    const src = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
      trackId: 'track-A',
    });
    const newId = useAnnotationEditor.getState().materializeKeyframe({
      trackId: 'track-A',
      frame: 4,
      geometry: {x: 40, y: 40, width: 10, height: 10},
    });
    const s = useAnnotationEditor.getState();
    expect(newId).not.toBeNull();
    expect(s.annotations).toHaveLength(2);
    const created = s.annotations.find(a => a.id === newId);
    // Class/type copied from the track's existing keyframe; edit + frame applied.
    expect(created?.classId).toBe('c1');
    expect(created?.geometryType).toBe('rectangle');
    expect(created?.frameIndex).toBe(4);
    expect(created?.trackId).toBe('track-A');
    expect(created?.serverId).toBeNull();
    expect(created?.geometry).toEqual({x: 40, y: 40, width: 10, height: 10});
    expect(s.selectedIds).toEqual([newId]);
    expect(s.isDirty).toBe(true);
    // The source keyframe at frame 0 is untouched.
    expect(s.annotations.find(a => a.id === src)?.frameIndex).toBe(0);
  });

  it('materializeKeyframe edits in place when the frame already has a keyframe', () => {
    useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 2,
      trackId: 'track-A',
    });
    const returned = useAnnotationEditor.getState().materializeKeyframe({
      trackId: 'track-A',
      frame: 2,
      geometry: {x: 99, y: 99, width: 10, height: 10},
    });
    const s = useAnnotationEditor.getState();
    // No duplicate frame — the existing keyframe is updated in place.
    expect(s.annotations).toHaveLength(1);
    expect(s.annotations[0].id).toBe(returned);
    expect(s.annotations[0].geometry).toEqual({x: 99, y: 99, width: 10, height: 10});
  });

  it('materializeKeyframe returns null for an unknown track', () => {
    const returned = useAnnotationEditor.getState().materializeKeyframe({
      trackId: 'ghost',
      frame: 1,
      geometry: {x: 0, y: 0, width: 1, height: 1},
    });
    expect(returned).toBeNull();
    expect(useAnnotationEditor.getState().annotations).toEqual([]);
  });

  it('materializeKeyframes promotes several tracks in a single undo step', () => {
    useAnnotationEditor.getState().addAnnotations([
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 4, height: 4},
        frameIndex: 0,
        trackId: 'track-A',
      },
      {
        classId: 'c2',
        geometryType: 'rectangle',
        geometry: {x: 9, y: 9, width: 4, height: 4},
        frameIndex: 0,
        trackId: 'track-B',
      },
    ]);
    const created = useAnnotationEditor.getState().materializeKeyframes([
      {trackId: 'track-A', frame: 3, geometry: {x: 1, y: 1, width: 4, height: 4}},
      {trackId: 'track-B', frame: 3, geometry: {x: 2, y: 2, width: 4, height: 4}},
      // A track with no keyframe to copy from is skipped, not invented.
      {trackId: 'ghost', frame: 3, geometry: {x: 3, y: 3, width: 4, height: 4}},
    ]);
    expect(created).toHaveLength(2);
    const s = useAnnotationEditor.getState();
    expect(s.annotations).toHaveLength(4);
    // Every promoted keyframe stays selected, not just the last one.
    expect(s.selectedIds).toEqual(created);
    useAnnotationEditor.temporal.getState().undo();
    expect(useAnnotationEditor.getState().annotations).toHaveLength(2);
  });

  it('materializeKeyframes updates an occupied frame in place', () => {
    useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 4, height: 4},
      frameIndex: 2,
      trackId: 'track-A',
    });
    const created = useAnnotationEditor
      .getState()
      .materializeKeyframes([
        {trackId: 'track-A', frame: 2, geometry: {x: 7, y: 7, width: 4, height: 4}},
      ]);
    const s = useAnnotationEditor.getState();
    expect(s.annotations).toHaveLength(1);
    expect(s.annotations[0].id).toBe(created[0]);
    expect(s.annotations[0].geometry).toEqual({x: 7, y: 7, width: 4, height: 4});
  });

  it('updateAnnotationsGeometry rewrites every target in a single undo step', () => {
    const ids = useAnnotationEditor.getState().addAnnotations([
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 5, height: 5},
      },
      {
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 5, y: 5, width: 5, height: 5},
      },
    ]);
    useAnnotationEditor.setState({isDirty: false});
    useAnnotationEditor.getState().updateAnnotationsGeometry([
      {id: ids[0], geometry: {x: 1, y: 1, width: 1, height: 1}},
      {id: ids[1], geometry: {x: 2, y: 2, width: 2, height: 2}},
    ]);
    const after = new Map(
      useAnnotationEditor.getState().annotations.map(a => [a.id, a] as const)
    );
    expect(after.get(ids[0])?.geometry).toEqual({x: 1, y: 1, width: 1, height: 1});
    expect(after.get(ids[1])?.geometry).toEqual({x: 2, y: 2, width: 2, height: 2});
    expect(useAnnotationEditor.getState().isDirty).toBe(true);
    // Cleaning up a whole selection is one edit: one Ctrl+Z restores both.
    useAnnotationEditor.temporal.getState().undo();
    const back = new Map(
      useAnnotationEditor.getState().annotations.map(a => [a.id, a] as const)
    );
    expect(back.get(ids[0])?.geometry).toEqual({x: 0, y: 0, width: 5, height: 5});
    expect(back.get(ids[1])?.geometry).toEqual({x: 5, y: 5, width: 5, height: 5});
  });

  it('updateAnnotationsGeometry leaves the sample clean when it changes nothing', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'point',
      geometry: {x: 1, y: 1},
    });
    useAnnotationEditor.setState({isDirty: false});
    useAnnotationEditor.getState().updateAnnotationsGeometry([]);
    expect(useAnnotationEditor.getState().isDirty).toBe(false);
    useAnnotationEditor
      .getState()
      .updateAnnotationsGeometry([{id: 'ghost', geometry: {x: 9, y: 9}}]);
    expect(useAnnotationEditor.getState().isDirty).toBe(false);
    expect(
      useAnnotationEditor.getState().annotations.find(a => a.id === id)?.geometry
    ).toEqual({x: 1, y: 1});
  });

  it('mergeIntoTrack gives distinct-frame objects a shared trackId', () => {
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
    });
    const b = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 5, y: 5, width: 10, height: 10},
      frameIndex: 3,
    });
    const res = useAnnotationEditor.getState().mergeIntoTrack([a, b]);
    expect(res.ok).toBe(true);
    const s = useAnnotationEditor.getState();
    const tid = s.annotations.find(x => x.id === a)?.trackId;
    expect(tid).toBeTruthy();
    expect(s.annotations.find(x => x.id === b)?.trackId).toBe(tid);
    expect(s.isDirty).toBe(true);
  });

  it('mergeIntoTrack refuses mixed geometry types', () => {
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
    });
    const b = useAnnotationEditor.getState().addAnnotation({
      classId: 'c2',
      geometryType: 'point',
      geometry: {x: 5, y: 5},
      frameIndex: 1,
    });
    const res = useAnnotationEditor.getState().mergeIntoTrack([a, b]);
    expect(res).toEqual({ok: false, reason: 'type'});
    expect(useAnnotationEditor.getState().annotations.every(x => !x.trackId)).toBe(
      true
    );
  });

  it('mergeIntoTrack refuses two objects on the same frame', () => {
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 2,
    });
    const b = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 5, y: 5, width: 10, height: 10},
      frameIndex: 2,
    });
    expect(useAnnotationEditor.getState().mergeIntoTrack([a, b])).toEqual({
      ok: false,
      reason: 'frame',
    });
  });

  it('assignToTrack adds an object to an existing track', () => {
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
      trackId: 'track-A',
    });
    const b = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 5, y: 5, width: 10, height: 10},
      frameIndex: 4,
    });
    expect(useAnnotationEditor.getState().assignToTrack(b, 'track-A')).toEqual({
      ok: true,
    });
    expect(
      useAnnotationEditor.getState().annotations.find(x => x.id === b)?.trackId
    ).toBe('track-A');
    // Frame collision is refused.
    const c = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 9, y: 9, width: 10, height: 10},
      frameIndex: 0,
    });
    expect(useAnnotationEditor.getState().assignToTrack(c, 'track-A')).toEqual({
      ok: false,
      reason: 'frame',
    });
    // Leave `a` referenced so linters/readers see it is the frame-0 member.
    expect(
      useAnnotationEditor.getState().annotations.find(x => x.id === a)?.frameIndex
    ).toBe(0);
  });

  it('detachFromTrack dissolves a track that falls to one keyframe', () => {
    const a = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 0, y: 0, width: 10, height: 10},
      frameIndex: 0,
      trackId: 'track-A',
    });
    const b = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'rectangle',
      geometry: {x: 5, y: 5, width: 10, height: 10},
      frameIndex: 1,
      trackId: 'track-A',
    });
    useAnnotationEditor.getState().detachFromTrack([a]);
    const s = useAnnotationEditor.getState();
    expect(s.annotations.find(x => x.id === a)?.trackId).toBeNull();
    // The lone remaining member is dissolved too (a one-frame track is meaningless).
    expect(s.annotations.find(x => x.id === b)?.trackId).toBeNull();
  });

  it('detachFromTrack keeps a track that still has two keyframes', () => {
    const ids = [0, 1, 2].map(f =>
      useAnnotationEditor.getState().addAnnotation({
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: f, y: f, width: 10, height: 10},
        frameIndex: f,
        trackId: 'track-A',
      })
    );
    useAnnotationEditor.getState().detachFromTrack([ids[0]]);
    const s = useAnnotationEditor.getState();
    expect(s.annotations.find(x => x.id === ids[0])?.trackId).toBeNull();
    expect(s.annotations.find(x => x.id === ids[1])?.trackId).toBe('track-A');
    expect(s.annotations.find(x => x.id === ids[2])?.trackId).toBe('track-A');
  });

  it('paste offsets every node of a keypoints annotation', () => {
    const id = useAnnotationEditor.getState().addAnnotation({
      classId: 'c1',
      geometryType: 'keypoints',
      geometry: {
        nodes: [
          {name: 'nose', x: 10, y: 10, visibility: 2 as const},
          {name: 'eye', x: 20, y: 15, visibility: 1 as const},
        ],
        edges: [[0, 1]],
      },
    });
    useAnnotationEditor.setState({selectedIds: [id]});
    useAnnotationEditor.getState().copySelection();
    // Node bounds center is (15, 12.5); centering on (20, 17.5) shifts by (5, 5).
    const [newId] = useAnnotationEditor
      .getState()
      .pasteClipboard({at: {x: 20, y: 17.5}});
    const pasted = useAnnotationEditor.getState().annotations.find(a => a.id === newId);
    expect(pasted?.geometry).toEqual({
      nodes: [
        {name: 'nose', x: 15, y: 15, visibility: 2},
        {name: 'eye', x: 25, y: 20, visibility: 1},
      ],
      edges: [[0, 1]],
    });
  });

  describe('draw order (back → front)', () => {
    // 3 objects, so a step move has a neighbour on either side.
    const seed = () =>
      ['a', 'b', 'c'].map((_, i) =>
        useAnnotationEditor.getState().addAnnotation({
          classId: 'c1',
          geometryType: 'rectangle',
          geometry: {x: i * 10, y: 0, width: 5, height: 5},
        })
      );
    const order = () => useAnnotationEditor.getState().annotations.map(a => a.id);

    it('reorderAnnotations applies the given order', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.getState().reorderAnnotations([c, a, b]);
      expect(order()).toEqual([c, a, b]);
      expect(useAnnotationEditor.getState().isDirty).toBe(true);
    });

    it('reorderAnnotations keeps unlisted objects instead of dropping them', () => {
      const [a, b, c] = seed();
      // A stale list that predates `c` must not delete it.
      useAnnotationEditor.getState().reorderAnnotations([b, a]);
      expect(order()).toEqual([b, a, c]);
    });

    it('reorderAnnotations ignores unknown and duplicated ids', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.getState().reorderAnnotations([c, 'gone', c, b, a]);
      expect(order()).toEqual([c, b, a]);
    });

    it('front and back move the selection to either end', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.getState().moveAnnotationsOrder([a], 'front');
      expect(order()).toEqual([b, c, a]);
      useAnnotationEditor.getState().moveAnnotationsOrder([a], 'back');
      expect(order()).toEqual([a, b, c]);
    });

    it('front keeps the relative order of a multi-selection', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.getState().moveAnnotationsOrder([a, c], 'front');
      expect(order()).toEqual([b, a, c]);
    });

    it('forward and backward move one slot', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.getState().moveAnnotationsOrder([a], 'forward');
      expect(order()).toEqual([b, a, c]);
      useAnnotationEditor.getState().moveAnnotationsOrder([a], 'backward');
      expect(order()).toEqual([a, b, c]);
    });

    it('a selected run steps as a block rather than collapsing', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.getState().moveAnnotationsOrder([a, b], 'forward');
      expect(order()).toEqual([c, a, b]);
    });

    it('moving past the end is a no-op and leaves the state clean', () => {
      const [a, b, c] = seed();
      useAnnotationEditor.setState({isDirty: false});
      useAnnotationEditor.getState().moveAnnotationsOrder([c], 'forward');
      useAnnotationEditor.getState().moveAnnotationsOrder([c], 'front');
      useAnnotationEditor.getState().reorderAnnotations([a, b, c]);
      expect(order()).toEqual([a, b, c]);
      // No move happened, so the sample must not be flagged unsaved.
      expect(useAnnotationEditor.getState().isDirty).toBe(false);
    });
  });

  describe('드래그 제스처', () => {
    function addRect(): string {
      return useAnnotationEditor.getState().addAnnotation({
        classId: 'c1',
        geometryType: 'rectangle',
        geometry: {x: 0, y: 0, width: 10, height: 10},
      });
    }

    function rectX(): number {
      const g = useAnnotationEditor.getState().annotations[0].geometry as {x: number};
      return g.x;
    }

    it('드래그 중 여러 번 옮겨도 undo 한 단계로 남고 최종 위치만 기억한다', () => {
      const id = addRect();
      useAnnotationEditor.getState().selectAnnotation(id);
      const temporal = useAnnotationEditor.temporal;
      const before = temporal.getState().pastStates.length;

      beginEditGesture();
      for (let i = 0; i < 5; i++) useAnnotationEditor.getState().nudgeSelection(3, 0);
      expect(temporal.getState().pastStates).toHaveLength(before);
      endEditGesture();

      expect(rectX()).toBe(15);
      expect(temporal.getState().pastStates).toHaveLength(before + 1);
      temporal.getState().undo();
      expect(rectX()).toBe(0);
      temporal.getState().redo();
      expect(rectX()).toBe(15);
    });

    it('아무것도 바뀌지 않은 드래그는 기록을 남기지 않고 redo 도 지우지 않는다', () => {
      const id = addRect();
      useAnnotationEditor.getState().selectAnnotation(id);
      useAnnotationEditor.getState().nudgeSelection(1, 0);
      const temporal = useAnnotationEditor.temporal;
      temporal.getState().undo();
      const past = temporal.getState().pastStates.length;

      beginEditGesture();
      endEditGesture();

      expect(temporal.getState().pastStates).toHaveLength(past);
      expect(temporal.getState().futureStates).toHaveLength(1);
    });

    it('제스처 중에 기록을 비우면 끝날 때 이전 상태를 되살리지 않는다', () => {
      const id = addRect();
      useAnnotationEditor.getState().selectAnnotation(id);

      beginEditGesture();
      useAnnotationEditor.getState().nudgeSelection(3, 0);
      useAnnotationEditor.getState().loadAnnotations([]);
      endEditGesture();

      const temporal = useAnnotationEditor.temporal;
      expect(temporal.getState().pastStates).toHaveLength(0);
      expect(temporal.getState().isTracking).toBe(true);
    });
  });
});

describe('display settings storage', () => {
  it('keeps the fields another editor stored under the same key', () => {
    localStorage.setItem(
      'cvp.annotate.display',
      JSON.stringify({otherEditorOnly: 7, objectOpacity: 0.2})
    );
    useAnnotationEditor.getState().setObjectOpacity(0.6);
    const stored = JSON.parse(localStorage.getItem('cvp.annotate.display') ?? '{}');
    expect(stored.otherEditorOnly).toBe(7);
    expect(stored.objectOpacity).toBe(0.6);
    localStorage.removeItem('cvp.annotate.display');
  });

  it('replaces a broken stored value instead of failing', () => {
    localStorage.setItem('cvp.annotate.display', '[not json');
    useAnnotationEditor.getState().setShowLabels(false);
    const stored = JSON.parse(localStorage.getItem('cvp.annotate.display') ?? '{}');
    expect(stored.showLabels).toBe(false);
    localStorage.removeItem('cvp.annotate.display');
  });
});
