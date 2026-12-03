import {buildSampleCvpPreview} from '@/lib/cvp-preview';
import type {ReplaceAnnotationsItem} from '@/types/annotation';
import {nodeVisibility} from '@/lib/keypoint-visibility';
import type {
  BitmapGeometry,
  ClassDef,
  KeypointsGeometry,
  PointGeometry,
  PolygonGeometry,
  PolylineGeometry,
  RectangleGeometry,
  Sample,
} from '@/types/dataset';

/** Export formats the raw-data popover can preview for a single sample. */
export type PreviewFormat =
  'cvp' | 'coco' | 'voc' | 'yolo' | 'labelme' | 'cvat' | 'mot';

export const PREVIEW_FORMATS: PreviewFormat[] = [
  'cvp',
  'coco',
  'voc',
  'yolo',
  'labelme',
];

/**
 * Formats that can actually represent a sample of the given type. COCO, Pascal
 * VOC, YOLO and LabelMe are 2D-image formats; video previews only the
 * track-aware formats (CVAT for video, MOTChallenge) since per-frame image
 * formats can't represent frame-indexed tracks. Every other sample type
 * previews CVP only.
 */
export function previewFormatsFor(sampleType: Sample['sample_type']): PreviewFormat[] {
  if (sampleType === 'image') {
    return PREVIEW_FORMATS;
  }
  if (sampleType === 'video') {
    return ['cvp', 'cvat', 'mot'];
  }
  return ['cvp'];
}

export type PreviewLang = 'json' | 'xml' | 'text';

export interface FormatPreview {
  content: string;
  lang: PreviewLang;
  /** File name used by the download action (already includes the extension). */
  downloadName: string;
}

type FormatSample = Pick<
  Sample,
  'name' | 'sample_type' | 'dataset_id' | 'width' | 'height'
>;
type FormatClass = Pick<ClassDef, 'id' | 'name' | 'color' | 'geometry_type'>;

// ---------------------------------------------------------------------------
// Geometry helpers (2D). Preview only — bitmap/ellipse are skipped by the
// callers that can't represent them, so we keep these focused on the common
// rectangle/polygon/point/polyline shapes.
// ---------------------------------------------------------------------------

/** Axis-aligned bounds [x, y, w, h] of a (possibly rotated) rectangle. */
function rectBounds(r: RectangleGeometry): [number, number, number, number] {
  if (!r.rotation) return [r.x, r.y, r.width, r.height];
  const rad = (r.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = r.x + r.width / 2;
  const cy = r.y + r.height / 2;
  const hw = r.width / 2;
  const hh = r.height / 2;
  const corners: Array<[number, number]> = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos]);
  const xs = corners.map(c => c[0]);
  const ys = corners.map(c => c[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return [minX, minY, Math.max(...xs) - minX, Math.max(...ys) - minY];
}

function ringBounds(ring: Array<[number, number]>): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!isFinite(minX)) return [0, 0, 0, 0];
  return [minX, minY, maxX - minX, maxY - minY];
}

function flattenRing(ring: Array<[number, number]>): number[] {
  const out: number[] = [];
  for (const [x, y] of ring) out.push(x, y);
  return out;
}

function ringArea(ring: Array<[number, number]>): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[j];
    sum += x2 * y1 - x1 * y2;
  }
  return Math.abs(sum) / 2;
}

function stripExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function classNameById(classes: FormatClass[]) {
  return new Map(classes.map(c => [c.id, c.name]));
}

// ---------------------------------------------------------------------------
// COCO (single image)
// ---------------------------------------------------------------------------

function buildCoco(
  sample: FormatSample,
  classes: FormatClass[],
  items: ReplaceAnnotationsItem[]
) {
  const categoryIdByClassId = new Map(classes.map((c, i) => [c.id, i + 1]));
  const imgW = sample.width ?? 0;
  const imgH = sample.height ?? 0;

  const annotations: Array<Record<string, unknown>> = [];
  let nextId = 1;
  for (const item of items) {
    const categoryId = categoryIdByClassId.get(item.classId);
    if (!categoryId) continue;
    const base = {id: nextId, image_id: 1, category_id: categoryId, iscrowd: 0};

    if (item.geometryType === 'rectangle') {
      const bbox = rectBounds(item.geometry as RectangleGeometry);
      annotations.push({...base, bbox, area: bbox[2] * bbox[3], segmentation: []});
      nextId++;
    } else if (item.geometryType === 'polygon') {
      const p = item.geometry as PolygonGeometry;
      const segmentation = [flattenRing(p.exterior)];
      for (const ring of p.interiors ?? []) segmentation.push(flattenRing(ring));
      annotations.push({
        ...base,
        bbox: ringBounds(p.exterior),
        area: ringArea(p.exterior),
        segmentation,
      });
      nextId++;
    } else if (item.geometryType === 'point') {
      const pt = item.geometry as PointGeometry;
      annotations.push({
        ...base,
        bbox: [pt.x, pt.y, 0, 0],
        area: 0,
        segmentation: [],
        keypoints: [pt.x, pt.y, 2],
        num_keypoints: 1,
      });
      nextId++;
    } else if (item.geometryType === 'keypoints') {
      const g = item.geometry as KeypointsGeometry;
      const keypoints: number[] = [];
      for (const n of g.nodes) {
        // Absent joints export as (0, 0, 0) per COCO convention.
        const v = nodeVisibility(n);
        keypoints.push(v === 0 ? 0 : n.x, v === 0 ? 0 : n.y, v);
      }
      const present = g.nodes.filter(n => nodeVisibility(n) > 0);
      annotations.push({
        ...base,
        bbox: ringBounds((present.length ? present : g.nodes).map(n => [n.x, n.y])),
        area: 0,
        segmentation: [],
        keypoints,
        num_keypoints: present.length,
      });
      nextId++;
    }
    // bitmap / ellipse / polyline and rows the 2D editor does not draw have no
    // COCO equivalent here.
  }

  return {
    info: {description: 'CVP annotation preview', version: '1.0'},
    images: [{id: 1, file_name: sample.name, width: imgW, height: imgH}],
    categories: classes.map((c, i) => ({id: i + 1, name: c.name})),
    annotations,
  };
}

// ---------------------------------------------------------------------------
// Pascal VOC (single XML file, bounding boxes)
// ---------------------------------------------------------------------------

function buildVoc(
  sample: FormatSample,
  classes: FormatClass[],
  items: ReplaceAnnotationsItem[]
): string {
  const nameById = classNameById(classes);
  const objects: string[] = [];
  for (const item of items) {
    const name = nameById.get(item.classId);
    if (!name) continue;
    let bounds: [number, number, number, number] | null = null;
    if (item.geometryType === 'rectangle') {
      bounds = rectBounds(item.geometry as RectangleGeometry);
    } else if (item.geometryType === 'polygon') {
      bounds = ringBounds((item.geometry as PolygonGeometry).exterior);
    }
    if (!bounds) continue;
    const xmin = Math.round(bounds[0]);
    const ymin = Math.round(bounds[1]);
    const xmax = Math.round(bounds[0] + bounds[2]);
    const ymax = Math.round(bounds[1] + bounds[3]);
    objects.push(
      `  <object>\n` +
        `    <name>${escapeXml(name)}</name>\n` +
        `    <pose>Unspecified</pose>\n` +
        `    <truncated>0</truncated>\n` +
        `    <difficult>0</difficult>\n` +
        `    <bndbox>\n` +
        `      <xmin>${xmin}</xmin>\n` +
        `      <ymin>${ymin}</ymin>\n` +
        `      <xmax>${xmax}</xmax>\n` +
        `      <ymax>${ymax}</ymax>\n` +
        `    </bndbox>\n` +
        `  </object>`
    );
  }
  return (
    `<annotation>\n` +
    `  <folder>images</folder>\n` +
    `  <filename>${escapeXml(sample.name)}</filename>\n` +
    `  <size>\n` +
    `    <width>${sample.width ?? 0}</width>\n` +
    `    <height>${sample.height ?? 0}</height>\n` +
    `    <depth>3</depth>\n` +
    `  </size>\n` +
    `  <segmented>0</segmented>\n` +
    (objects.length ? objects.join('\n') + '\n' : '') +
    `</annotation>\n`
  );
}

// ---------------------------------------------------------------------------
// YOLO (single label file, normalized coordinates)
// ---------------------------------------------------------------------------

function buildYolo(
  sample: FormatSample,
  classes: FormatClass[],
  items: ReplaceAnnotationsItem[]
): string {
  const classIndexById = new Map(classes.map((c, i) => [c.id, i]));
  const imgW = sample.width ?? 0;
  const imgH = sample.height ?? 0;
  const fmt = (n: number) => n.toFixed(6);

  const lines: string[] = [];
  // Leading comment maps indices to names — not part of the label file, but
  // makes the standalone preview readable.
  classes.forEach((c, i) => lines.push(`# ${i}: ${c.name}`));
  lines.push('');

  if (imgW === 0 || imgH === 0) {
    lines.push('# image has no width/height — cannot normalize coordinates');
  } else {
    for (const item of items) {
      const idx = classIndexById.get(item.classId);
      if (idx === undefined) continue;
      if (item.geometryType === 'rectangle') {
        const r = item.geometry as RectangleGeometry;
        const cx = (r.x + r.width / 2) / imgW;
        const cy = (r.y + r.height / 2) / imgH;
        lines.push(
          `${idx} ${fmt(cx)} ${fmt(cy)} ${fmt(r.width / imgW)} ${fmt(r.height / imgH)}`
        );
      } else if (item.geometryType === 'polygon') {
        const p = item.geometry as PolygonGeometry;
        if (!p.exterior.length) continue;
        const coords = p.exterior
          .map(([x, y]) => `${fmt(x / imgW)} ${fmt(y / imgH)}`)
          .join(' ');
        lines.push(`${idx} ${coords}`);
      }
    }
  }
  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// LabelMe (single JSON file)
// ---------------------------------------------------------------------------

function buildLabelme(
  sample: FormatSample,
  classes: FormatClass[],
  items: ReplaceAnnotationsItem[]
) {
  const nameById = classNameById(classes);
  const shapes: Array<Record<string, unknown>> = [];
  const shape = (
    label: string,
    points: Array<[number, number]>,
    shapeType: string
  ) => ({label, points, group_id: null, shape_type: shapeType, flags: {}});

  for (const item of items) {
    const label = nameById.get(item.classId);
    if (!label) continue;
    if (item.geometryType === 'rectangle') {
      const r = item.geometry as RectangleGeometry;
      shapes.push(
        shape(
          label,
          [
            [r.x, r.y],
            [r.x + r.width, r.y + r.height],
          ],
          'rectangle'
        )
      );
    } else if (item.geometryType === 'polygon') {
      shapes.push(shape(label, (item.geometry as PolygonGeometry).exterior, 'polygon'));
    } else if (item.geometryType === 'polyline') {
      shapes.push(
        shape(label, (item.geometry as PolylineGeometry).points, 'linestrip')
      );
    } else if (item.geometryType === 'point') {
      const pt = item.geometry as PointGeometry;
      shapes.push(shape(label, [[pt.x, pt.y]], 'point'));
    } else if (item.geometryType === 'keypoints') {
      for (const n of (item.geometry as KeypointsGeometry).nodes) {
        // Absent joints have no LabelMe point representation.
        if (nodeVisibility(n) === 0) continue;
        shapes.push(
          shape(n.name ? `${label}:${n.name}` : label, [[n.x, n.y]], 'point')
        );
      }
    }
  }

  return {
    version: '5.0.1',
    flags: {},
    shapes,
    imagePath: sample.name,
    imageData: null,
    imageHeight: sample.height ?? 0,
    imageWidth: sample.width ?? 0,
  };
}

// ---------------------------------------------------------------------------
// CVAT for video (single XML, schema 1.1) — mirrors src/worker/lib/formats/cvat.ts
// but operates on the editor's in-memory items.
// ---------------------------------------------------------------------------

function fmtNum(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function cvatPointsAttr(pts: Array<[number, number]>): string {
  return pts.map(([x, y]) => `${fmtNum(x)},${fmtNum(y)}`).join(';');
}

interface PreviewTrack {
  id: number;
  label: string;
  keyframes: ReplaceAnnotationsItem[];
}

/** Group one video's items into tracks; a null trackId is its own single-frame
 *  track. Numeric ids are assigned by first appearance. */
function buildPreviewTracks(
  items: ReplaceAnnotationsItem[],
  labelOf: (item: ReplaceAnnotationsItem) => string
): PreviewTrack[] {
  const groups = new Map<string, ReplaceAnnotationsItem[]>();
  let standalone = 0;
  for (const item of items) {
    const key = item.trackId ?? `__single_${standalone++}`;
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  let nextId = 0;
  return [...groups.values()].map(list => {
    const keyframes = [...list].sort(
      (a, b) => (a.frameIndex ?? 0) - (b.frameIndex ?? 0)
    );
    return {id: nextId++, label: labelOf(keyframes[0]), keyframes};
  });
}

/** One keyframe as its CVAT shape element, or null when the geometry has no
 *  CVAT-for-video equivalent (bitmap, ellipse, rows the 2D editor does not draw). */
function cvatShapeElement(
  item: ReplaceAnnotationsItem,
  frame: number,
  outside: boolean
): string | null {
  const common = `frame="${frame}" keyframe="1" outside="${outside ? 1 : 0}" occluded="0"`;
  if (item.geometryType === 'rectangle' || item.geometryType === 'rotated_rectangle') {
    const r = item.geometry as RectangleGeometry;
    const rot = r.rotation ? ` rotation="${fmtNum(r.rotation)}"` : '';
    return (
      `      <box ${common} xtl="${fmtNum(r.x)}" ytl="${fmtNum(r.y)}" ` +
      `xbr="${fmtNum(r.x + r.width)}" ybr="${fmtNum(r.y + r.height)}"${rot}></box>`
    );
  }
  if (item.geometryType === 'polygon') {
    const p = item.geometry as PolygonGeometry;
    return `      <polygon ${common} points="${cvatPointsAttr(p.exterior)}"></polygon>`;
  }
  if (item.geometryType === 'polyline') {
    const p = item.geometry as PolylineGeometry;
    return `      <polyline ${common} points="${cvatPointsAttr(p.points)}"></polyline>`;
  }
  if (item.geometryType === 'point') {
    const p = item.geometry as PointGeometry;
    return `      <points ${common} points="${fmtNum(p.x)},${fmtNum(p.y)}"></points>`;
  }
  if (item.geometryType === 'keypoints') {
    const k = item.geometry as KeypointsGeometry;
    return `      <points ${common} points="${cvatPointsAttr(
      k.nodes.map(n => [n.x, n.y] as [number, number])
    )}"></points>`;
  }
  return null;
}

function cvatTrackXml(track: PreviewTrack): string | null {
  const lines: string[] = [];
  for (const kf of track.keyframes) {
    const el = cvatShapeElement(kf, kf.frameIndex ?? 0, false);
    if (el) {
      lines.push(el);
    }
  }
  if (lines.length === 0) {
    return null;
  }
  // Close the track one frame past its last keyframe (CVAT's `outside` marker).
  const last = track.keyframes[track.keyframes.length - 1];
  const closing = cvatShapeElement(last, (last.frameIndex ?? 0) + 1, true);
  if (closing) {
    lines.push(closing);
  }
  return (
    `    <track id="${track.id}" label="${escapeXml(track.label)}">\n` +
    `${lines.join('\n')}\n` +
    `    </track>`
  );
}

function buildCvat(
  sample: FormatSample,
  classes: FormatClass[],
  items: ReplaceAnnotationsItem[]
): string {
  const nameById = classNameById(classes);
  const labelOf = (item: ReplaceAnnotationsItem) =>
    nameById.get(item.classId) ?? 'object';
  const tracks = buildPreviewTracks(items, labelOf);
  const labels = [...new Set(items.map(labelOf))];
  const maxFrame = items.reduce((m, item) => Math.max(m, item.frameIndex ?? 0), 0);

  const labelXml = labels
    .map(
      l => `        <label>\n          <name>${escapeXml(l)}</name>\n        </label>`
    )
    .join('\n');

  const trackBlocks = tracks
    .map(cvatTrackXml)
    .filter((x): x is string => x !== null)
    .join('\n');

  return (
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<annotations>\n` +
    `  <version>1.1</version>\n` +
    `  <meta>\n` +
    `    <task>\n` +
    `      <name>${escapeXml(stripExt(sample.name))}</name>\n` +
    `      <size>${maxFrame + 1}</size>\n` +
    `      <mode>interpolation</mode>\n` +
    `      <original_size>\n` +
    `        <width>${sample.width ?? 0}</width>\n` +
    `        <height>${sample.height ?? 0}</height>\n` +
    `      </original_size>\n` +
    `      <labels>\n${labelXml}\n      </labels>\n` +
    `    </task>\n` +
    `  </meta>\n` +
    (trackBlocks ? `${trackBlocks}\n` : '') +
    `</annotations>\n`
  );
}

// ---------------------------------------------------------------------------
// MOTChallenge (single gt.txt) — mirrors src/worker/lib/formats/mot.ts.
// ---------------------------------------------------------------------------

/** Axis-aligned bounding box of any 2D geometry, or null when it has no extent. */
function motBbox(
  item: ReplaceAnnotationsItem
): {left: number; top: number; width: number; height: number} | null {
  const fromPoints = (pts: Array<[number, number]>) => {
    if (pts.length === 0) {
      return null;
    }
    const [left, top, width, height] = ringBounds(pts);
    return {left, top, width, height};
  };
  if (item.geometryType === 'rectangle' || item.geometryType === 'rotated_rectangle') {
    const r = item.geometry as RectangleGeometry;
    return {left: r.x, top: r.y, width: r.width, height: r.height};
  }
  if (item.geometryType === 'bitmap') {
    const b = item.geometry as BitmapGeometry;
    return {left: b.origin[0], top: b.origin[1], width: b.width, height: b.height};
  }
  if (item.geometryType === 'polygon') {
    return fromPoints((item.geometry as PolygonGeometry).exterior);
  }
  if (item.geometryType === 'polyline') {
    return fromPoints((item.geometry as PolylineGeometry).points);
  }
  if (item.geometryType === 'point') {
    const p = item.geometry as PointGeometry;
    return {left: p.x, top: p.y, width: 0, height: 0};
  }
  if (item.geometryType === 'keypoints') {
    const k = item.geometry as KeypointsGeometry;
    return fromPoints(k.nodes.map(n => [n.x, n.y] as [number, number]));
  }
  return null;
}

/** Assign a stable 1-based track number per trackId (null = its own track). */
function numberPreviewTracks(
  items: ReplaceAnnotationsItem[]
): Map<ReplaceAnnotationsItem, number> {
  const idByKey = new Map<string, number>();
  const result = new Map<ReplaceAnnotationsItem, number>();
  let next = 1;
  let standalone = 0;
  for (const item of items) {
    const key = item.trackId ?? `__single_${standalone++}`;
    let id = idByKey.get(key);
    if (id === undefined) {
      id = next++;
      idByKey.set(key, id);
    }
    result.set(item, id);
  }
  return result;
}

/** Per-column legend prepended to the preview — not part of a real gt.txt,
 *  same spirit as the YOLO preview's class-map comment. */
const MOT_HEADER = [
  '# MOTChallenge gt.txt columns:',
  '#   frame      1-indexed frame number',
  '#   id         1-indexed track id',
  '#   bb_left    bounding box left edge (px)',
  '#   bb_top     bounding box top edge (px)',
  '#   bb_width   bounding box width (px)',
  '#   bb_height  bounding box height (px)',
  '#   conf       confidence flag (1 = considered)',
  '#   x, y, z    3D world position (unused in 2D → -1)',
  '',
].join('\n');

function buildMot(items: ReplaceAnnotationsItem[]): string {
  const trackNo = numberPreviewTracks(items);
  const rows: Array<[number, number, string]> = [];
  for (const item of items) {
    const b = motBbox(item);
    if (!b) {
      continue;
    }
    const frame = (item.frameIndex ?? 0) + 1;
    const id = trackNo.get(item) as number;
    rows.push([
      frame,
      id,
      [
        frame,
        id,
        fmtNum(b.left),
        fmtNum(b.top),
        fmtNum(b.width),
        fmtNum(b.height),
        1,
        -1,
        -1,
        -1,
      ].join(','),
    ]);
  }
  rows.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return rows.length ? `${MOT_HEADER}${rows.map(r => r[2]).join('\n')}\n` : MOT_HEADER;
}

// ---------------------------------------------------------------------------

/** Convert a single sample's annotations into the requested preview format. */
export function buildFormatPreview(
  format: PreviewFormat,
  sample: FormatSample,
  classes: FormatClass[],
  items: ReplaceAnnotationsItem[]
): FormatPreview {
  const base = stripExt(sample.name);
  switch (format) {
    case 'coco':
      return {
        content: JSON.stringify(buildCoco(sample, classes, items), null, 2),
        lang: 'json',
        downloadName: `${base}.coco.json`,
      };
    case 'voc':
      return {
        content: buildVoc(sample, classes, items),
        lang: 'xml',
        downloadName: `${base}.xml`,
      };
    case 'yolo':
      return {
        content: buildYolo(sample, classes, items),
        lang: 'text',
        downloadName: `${base}.txt`,
      };
    case 'labelme':
      return {
        content: JSON.stringify(buildLabelme(sample, classes, items), null, 2),
        lang: 'json',
        downloadName: `${base}.labelme.json`,
      };
    case 'cvat':
      return {
        content: buildCvat(sample, classes, items),
        lang: 'xml',
        downloadName: `${base}.cvat.xml`,
      };
    case 'mot':
      return {
        content: buildMot(items),
        lang: 'text',
        downloadName: `${base}.gt.txt`,
      };
    case 'cvp':
    default:
      return {
        content: JSON.stringify(buildSampleCvpPreview(sample, classes, items), null, 2),
        lang: 'json',
        downloadName: `${base}.cvp.json`,
      };
  }
}
