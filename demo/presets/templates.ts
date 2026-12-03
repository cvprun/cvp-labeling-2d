/**
 * 키포인트 뼈대 템플릿. labeling.cvp.run 의 `constants/keypointPresetTemplates.ts` 를 그대로 옮겼다(가져오기만 바꿨다).
 * 데모 앱은 이 템플릿을 내장 프리셋(`~/presets`)으로 쓴다.
 */
import type {KeypointPresetNode} from '@cvprun/labeling-2d';

/** Bone as a [from, to] node-index pair. */
type Edge = [number, number];

/** A skeleton defined in a local [0, 1] normalized coordinate box. */
interface NormPart {
  nodes: KeypointPresetNode[];
  edges: Edge[];
}

export type KeypointPresetCategory = 'body' | 'hand' | 'face' | 'animal';

export interface KeypointPresetTemplate {
  /** Stable identifier used for selection state. */
  id: string;
  /** Source dataset / model name (proper noun, not translated). */
  name: string;
  category: KeypointPresetCategory;
  dimensions: 2 | 3;
  color: string;
  nodes: KeypointPresetNode[];
  edges: Edge[];
}

// --- Canvas mapping ----------------------------------------------------------

// Normalized [0, 1] coordinates are scaled onto this schematic canvas so a
// freshly created preset already renders sensibly in the graphical editor.
const CANVAS_W = 360;
const CANVAS_H = 440;
const MARGIN = 24;

function toCanvas(nodes: KeypointPresetNode[]): KeypointPresetNode[] {
  return nodes.map(n => ({
    name: n.name,
    x: Math.round(MARGIN + n.x * CANVAS_W),
    y: Math.round(MARGIN + n.y * CANVAS_H),
  }));
}

/** Remap a part's normalized coords into a sub-box (used when composing). */
function place(part: NormPart, w: number, h: number, ox: number, oy: number): NormPart {
  return {
    nodes: part.nodes.map(n => ({name: n.name, x: ox + n.x * w, y: oy + n.y * h})),
    edges: part.edges,
  };
}

/** Concatenate parts, offsetting each part's edge indices by the running count. */
function compose(parts: NormPart[]): {part: NormPart; offsets: number[]} {
  const nodes: KeypointPresetNode[] = [];
  const edges: Edge[] = [];
  const offsets: number[] = [];
  let offset = 0;
  for (const p of parts) {
    offsets.push(offset);
    for (const n of p.nodes) nodes.push(n);
    for (const [a, b] of p.edges) edges.push([a + offset, b + offset]);
    offset += p.nodes.length;
  }
  return {part: {nodes, edges}, offsets};
}

function template(
  id: string,
  name: string,
  category: KeypointPresetCategory,
  dimensions: 2 | 3,
  color: string,
  part: NormPart
): KeypointPresetTemplate {
  return {
    id,
    name,
    category,
    dimensions,
    color,
    nodes: toCanvas(part.nodes),
    edges: part.edges,
  };
}

const COLOR = {
  body: '#FF3B30',
  hand: '#34C759',
  face: '#0A84FF',
  animal: '#FF9F0A',
} as const;

// --- Human body --------------------------------------------------------------

// COCO person keypoints — 17 joints in canonical COCO order. Left/right follow
// the subject (a front-facing person), so `left_*` sits on the viewer's right.
function cocoBody(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'nose', x: 0.5, y: 0.09},
    {name: 'left_eye', x: 0.54, y: 0.06},
    {name: 'right_eye', x: 0.46, y: 0.06},
    {name: 'left_ear', x: 0.6, y: 0.08},
    {name: 'right_ear', x: 0.4, y: 0.08},
    {name: 'left_shoulder', x: 0.66, y: 0.22},
    {name: 'right_shoulder', x: 0.34, y: 0.22},
    {name: 'left_elbow', x: 0.72, y: 0.38},
    {name: 'right_elbow', x: 0.28, y: 0.38},
    {name: 'left_wrist', x: 0.76, y: 0.54},
    {name: 'right_wrist', x: 0.24, y: 0.54},
    {name: 'left_hip', x: 0.58, y: 0.55},
    {name: 'right_hip', x: 0.42, y: 0.55},
    {name: 'left_knee', x: 0.6, y: 0.75},
    {name: 'right_knee', x: 0.4, y: 0.75},
    {name: 'left_ankle', x: 0.61, y: 0.95},
    {name: 'right_ankle', x: 0.39, y: 0.95},
  ];
  const edges: Edge[] = [
    [15, 13],
    [13, 11],
    [16, 14],
    [14, 12],
    [11, 12],
    [5, 11],
    [6, 12],
    [5, 6],
    [5, 7],
    [6, 8],
    [7, 9],
    [8, 10],
    [1, 2],
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 5],
    [4, 6],
  ];
  return {nodes, edges};
}

// MPII human pose — 16 joints; head-top and thorax included, rooted at pelvis.
function mpii(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'right_ankle', x: 0.39, y: 0.95},
    {name: 'right_knee', x: 0.4, y: 0.75},
    {name: 'right_hip', x: 0.42, y: 0.55},
    {name: 'left_hip', x: 0.58, y: 0.55},
    {name: 'left_knee', x: 0.6, y: 0.75},
    {name: 'left_ankle', x: 0.61, y: 0.95},
    {name: 'pelvis', x: 0.5, y: 0.55},
    {name: 'thorax', x: 0.5, y: 0.25},
    {name: 'upper_neck', x: 0.5, y: 0.15},
    {name: 'head_top', x: 0.5, y: 0.03},
    {name: 'right_wrist', x: 0.24, y: 0.54},
    {name: 'right_elbow', x: 0.28, y: 0.38},
    {name: 'right_shoulder', x: 0.34, y: 0.24},
    {name: 'left_shoulder', x: 0.66, y: 0.24},
    {name: 'left_elbow', x: 0.72, y: 0.38},
    {name: 'left_wrist', x: 0.76, y: 0.54},
  ];
  const edges: Edge[] = [
    [0, 1],
    [1, 2],
    [2, 6],
    [6, 3],
    [3, 4],
    [4, 5],
    [6, 7],
    [7, 8],
    [8, 9],
    [7, 12],
    [12, 11],
    [11, 10],
    [7, 13],
    [13, 14],
    [14, 15],
  ];
  return {nodes, edges};
}

// OpenPose BODY_25 — COCO body plus midpoints, ears/eyes and 6 foot keypoints.
function body25(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'nose', x: 0.5, y: 0.09},
    {name: 'neck', x: 0.5, y: 0.2},
    {name: 'right_shoulder', x: 0.34, y: 0.22},
    {name: 'right_elbow', x: 0.28, y: 0.38},
    {name: 'right_wrist', x: 0.24, y: 0.54},
    {name: 'left_shoulder', x: 0.66, y: 0.22},
    {name: 'left_elbow', x: 0.72, y: 0.38},
    {name: 'left_wrist', x: 0.76, y: 0.54},
    {name: 'mid_hip', x: 0.5, y: 0.55},
    {name: 'right_hip', x: 0.42, y: 0.55},
    {name: 'right_knee', x: 0.4, y: 0.73},
    {name: 'right_ankle', x: 0.39, y: 0.9},
    {name: 'left_hip', x: 0.58, y: 0.55},
    {name: 'left_knee', x: 0.6, y: 0.73},
    {name: 'left_ankle', x: 0.61, y: 0.9},
    {name: 'right_eye', x: 0.46, y: 0.06},
    {name: 'left_eye', x: 0.54, y: 0.06},
    {name: 'right_ear', x: 0.4, y: 0.08},
    {name: 'left_ear', x: 0.6, y: 0.08},
    {name: 'left_big_toe', x: 0.63, y: 0.97},
    {name: 'left_small_toe', x: 0.66, y: 0.97},
    {name: 'left_heel', x: 0.6, y: 0.95},
    {name: 'right_big_toe', x: 0.37, y: 0.97},
    {name: 'right_small_toe', x: 0.34, y: 0.97},
    {name: 'right_heel', x: 0.4, y: 0.95},
  ];
  const edges: Edge[] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [1, 5],
    [5, 6],
    [6, 7],
    [1, 8],
    [8, 9],
    [9, 10],
    [10, 11],
    [8, 12],
    [12, 13],
    [13, 14],
    [0, 15],
    [15, 17],
    [0, 16],
    [16, 18],
    [14, 19],
    [19, 20],
    [14, 21],
    [11, 22],
    [22, 23],
    [11, 24],
  ];
  return {nodes, edges};
}

// CrowdPose — 14 joints (no face beyond head-top), tuned for crowded scenes.
function crowdPose(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'left_shoulder', x: 0.66, y: 0.22},
    {name: 'right_shoulder', x: 0.34, y: 0.22},
    {name: 'left_elbow', x: 0.72, y: 0.38},
    {name: 'right_elbow', x: 0.28, y: 0.38},
    {name: 'left_wrist', x: 0.76, y: 0.54},
    {name: 'right_wrist', x: 0.24, y: 0.54},
    {name: 'left_hip', x: 0.58, y: 0.55},
    {name: 'right_hip', x: 0.42, y: 0.55},
    {name: 'left_knee', x: 0.6, y: 0.75},
    {name: 'right_knee', x: 0.4, y: 0.75},
    {name: 'left_ankle', x: 0.61, y: 0.95},
    {name: 'right_ankle', x: 0.39, y: 0.95},
    {name: 'top_head', x: 0.5, y: 0.03},
    {name: 'neck', x: 0.5, y: 0.18},
  ];
  const edges: Edge[] = [
    [12, 13],
    [13, 0],
    [13, 1],
    [0, 2],
    [2, 4],
    [1, 3],
    [3, 5],
    [0, 6],
    [1, 7],
    [6, 7],
    [6, 8],
    [8, 10],
    [7, 9],
    [9, 11],
  ];
  return {nodes, edges};
}

// MediaPipe Pose (BlazePose) — 33 full-body landmarks incl. face detail & feet.
function blazePose(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'nose', x: 0.5, y: 0.09},
    {name: 'left_eye_inner', x: 0.53, y: 0.075},
    {name: 'left_eye', x: 0.55, y: 0.075},
    {name: 'left_eye_outer', x: 0.57, y: 0.08},
    {name: 'right_eye_inner', x: 0.47, y: 0.075},
    {name: 'right_eye', x: 0.45, y: 0.075},
    {name: 'right_eye_outer', x: 0.43, y: 0.08},
    {name: 'left_ear', x: 0.6, y: 0.1},
    {name: 'right_ear', x: 0.4, y: 0.1},
    {name: 'mouth_left', x: 0.54, y: 0.13},
    {name: 'mouth_right', x: 0.46, y: 0.13},
    {name: 'left_shoulder', x: 0.66, y: 0.24},
    {name: 'right_shoulder', x: 0.34, y: 0.24},
    {name: 'left_elbow', x: 0.72, y: 0.4},
    {name: 'right_elbow', x: 0.28, y: 0.4},
    {name: 'left_wrist', x: 0.77, y: 0.55},
    {name: 'right_wrist', x: 0.23, y: 0.55},
    {name: 'left_pinky', x: 0.8, y: 0.6},
    {name: 'right_pinky', x: 0.2, y: 0.6},
    {name: 'left_index', x: 0.81, y: 0.585},
    {name: 'right_index', x: 0.19, y: 0.585},
    {name: 'left_thumb', x: 0.78, y: 0.585},
    {name: 'right_thumb', x: 0.22, y: 0.585},
    {name: 'left_hip', x: 0.58, y: 0.56},
    {name: 'right_hip', x: 0.42, y: 0.56},
    {name: 'left_knee', x: 0.6, y: 0.75},
    {name: 'right_knee', x: 0.4, y: 0.75},
    {name: 'left_ankle', x: 0.61, y: 0.93},
    {name: 'right_ankle', x: 0.39, y: 0.93},
    {name: 'left_heel', x: 0.6, y: 0.965},
    {name: 'right_heel', x: 0.4, y: 0.965},
    {name: 'left_foot_index', x: 0.64, y: 0.97},
    {name: 'right_foot_index', x: 0.36, y: 0.97},
  ];
  const edges: Edge[] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 7],
    [0, 4],
    [4, 5],
    [5, 6],
    [6, 8],
    [9, 10],
    [11, 12],
    [11, 13],
    [13, 15],
    [15, 17],
    [15, 19],
    [15, 21],
    [17, 19],
    [12, 14],
    [14, 16],
    [16, 18],
    [16, 20],
    [16, 22],
    [18, 20],
    [11, 23],
    [12, 24],
    [23, 24],
    [23, 25],
    [25, 27],
    [27, 29],
    [27, 31],
    [29, 31],
    [24, 26],
    [26, 28],
    [28, 30],
    [28, 32],
    [30, 32],
  ];
  return {nodes, edges};
}

// Human3.6M 3D pose — 17-joint kinematic tree rooted at the pelvis.
function human36m(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'pelvis', x: 0.5, y: 0.55},
    {name: 'right_hip', x: 0.42, y: 0.55},
    {name: 'right_knee', x: 0.4, y: 0.75},
    {name: 'right_ankle', x: 0.39, y: 0.95},
    {name: 'left_hip', x: 0.58, y: 0.55},
    {name: 'left_knee', x: 0.6, y: 0.75},
    {name: 'left_ankle', x: 0.61, y: 0.95},
    {name: 'spine', x: 0.5, y: 0.4},
    {name: 'thorax', x: 0.5, y: 0.25},
    {name: 'neck', x: 0.5, y: 0.15},
    {name: 'head', x: 0.5, y: 0.05},
    {name: 'left_shoulder', x: 0.66, y: 0.24},
    {name: 'left_elbow', x: 0.72, y: 0.4},
    {name: 'left_wrist', x: 0.76, y: 0.55},
    {name: 'right_shoulder', x: 0.34, y: 0.24},
    {name: 'right_elbow', x: 0.28, y: 0.4},
    {name: 'right_wrist', x: 0.24, y: 0.55},
  ];
  const edges: Edge[] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 4],
    [4, 5],
    [5, 6],
    [0, 7],
    [7, 8],
    [8, 9],
    [9, 10],
    [8, 11],
    [11, 12],
    [12, 13],
    [8, 14],
    [14, 15],
    [15, 16],
  ];
  return {nodes, edges};
}

// --- Hand --------------------------------------------------------------------

// 21-joint hand skeleton (MediaPipe / OpenPose topology): wrist + 5 fingers,
// each finger a 4-joint chain, with MCP knuckles linked across the palm.
function hand21(prefix = ''): NormPart {
  const p = (n: string, x: number, y: number): KeypointPresetNode => ({
    name: prefix + n,
    x,
    y,
  });
  const nodes: KeypointPresetNode[] = [
    p('wrist', 0.5, 0.95),
    p('thumb_cmc', 0.36, 0.8),
    p('thumb_mcp', 0.27, 0.68),
    p('thumb_ip', 0.2, 0.57),
    p('thumb_tip', 0.14, 0.48),
    p('index_mcp', 0.4, 0.55),
    p('index_pip', 0.38, 0.4),
    p('index_dip', 0.37, 0.29),
    p('index_tip', 0.36, 0.19),
    p('middle_mcp', 0.5, 0.53),
    p('middle_pip', 0.5, 0.36),
    p('middle_dip', 0.5, 0.24),
    p('middle_tip', 0.5, 0.13),
    p('ring_mcp', 0.6, 0.55),
    p('ring_pip', 0.62, 0.39),
    p('ring_dip', 0.63, 0.28),
    p('ring_tip', 0.64, 0.18),
    p('pinky_mcp', 0.69, 0.6),
    p('pinky_pip', 0.72, 0.48),
    p('pinky_dip', 0.74, 0.39),
    p('pinky_tip', 0.76, 0.31),
  ];
  const edges: Edge[] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [0, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [5, 9],
    [9, 10],
    [10, 11],
    [11, 12],
    [9, 13],
    [13, 14],
    [14, 15],
    [15, 16],
    [13, 17],
    [17, 18],
    [18, 19],
    [19, 20],
    [0, 17],
  ];
  return {nodes, edges};
}

// --- Face --------------------------------------------------------------------

// dlib / iBUG 300-W 68-point facial landmarks, laid out on a schematic frontal
// face: jaw, eyebrows, nose, eyes and inner/outer lips.
function face68(): NormPart {
  const nodes: KeypointPresetNode[] = [];
  const edges: Edge[] = [];
  const poly = (pts: Array<[number, number]>, prefix: string, close: boolean) => {
    const start = nodes.length;
    pts.forEach((pt, i) => {
      nodes.push({name: `${prefix}_${i}`, x: pt[0], y: pt[1]});
      if (i > 0) edges.push([start + i - 1, start + i]);
    });
    if (close) edges.push([start + pts.length - 1, start]);
  };

  // Jaw 0-16
  const jaw: Array<[number, number]> = [];
  for (let i = 0; i < 17; i++) {
    const t = i / 16;
    jaw.push([0.18 + 0.64 * t, 0.42 + 0.5 * Math.sin(Math.PI * t)]);
  }
  poly(jaw, 'jaw', false);

  poly(
    [
      [0.24, 0.34],
      [0.29, 0.31],
      [0.34, 0.3],
      [0.39, 0.31],
      [0.44, 0.33],
    ],
    'right_brow',
    false
  );
  poly(
    [
      [0.56, 0.33],
      [0.61, 0.31],
      [0.66, 0.3],
      [0.71, 0.31],
      [0.76, 0.34],
    ],
    'left_brow',
    false
  );
  poly(
    [
      [0.5, 0.4],
      [0.5, 0.47],
      [0.5, 0.53],
      [0.5, 0.58],
    ],
    'nose_bridge',
    false
  );
  poly(
    [
      [0.43, 0.62],
      [0.465, 0.635],
      [0.5, 0.65],
      [0.535, 0.635],
      [0.57, 0.62],
    ],
    'nose_bottom',
    false
  );
  poly(
    [
      [0.28, 0.46],
      [0.31, 0.44],
      [0.35, 0.44],
      [0.38, 0.46],
      [0.35, 0.48],
      [0.31, 0.48],
    ],
    'right_eye',
    true
  );
  poly(
    [
      [0.62, 0.46],
      [0.65, 0.44],
      [0.69, 0.44],
      [0.72, 0.46],
      [0.69, 0.48],
      [0.65, 0.48],
    ],
    'left_eye',
    true
  );
  poly(
    [
      [0.4, 0.75],
      [0.44, 0.73],
      [0.47, 0.72],
      [0.5, 0.73],
      [0.53, 0.72],
      [0.56, 0.73],
      [0.6, 0.75],
      [0.56, 0.78],
      [0.53, 0.79],
      [0.5, 0.795],
      [0.47, 0.79],
      [0.44, 0.78],
    ],
    'outer_lip',
    true
  );
  poly(
    [
      [0.44, 0.75],
      [0.47, 0.745],
      [0.5, 0.75],
      [0.53, 0.745],
      [0.56, 0.75],
      [0.53, 0.765],
      [0.5, 0.77],
      [0.47, 0.765],
    ],
    'inner_lip',
    true
  );
  return {nodes, edges};
}

// 5-point face — the compact alignment landmark set (eyes, nose, mouth corners).
function face5(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'right_eye', x: 0.35, y: 0.42},
    {name: 'left_eye', x: 0.65, y: 0.42},
    {name: 'nose', x: 0.5, y: 0.55},
    {name: 'right_mouth', x: 0.38, y: 0.72},
    {name: 'left_mouth', x: 0.62, y: 0.72},
  ];
  const edges: Edge[] = [
    [0, 2],
    [1, 2],
    [2, 3],
    [2, 4],
    [3, 4],
  ];
  return {nodes, edges};
}

// WFLW 98-point facial landmarks. Positions are schematic (region-based), the
// point count and region grouping follow the WFLW annotation layout.
function wflw98(): NormPart {
  const nodes: KeypointPresetNode[] = [];
  const edges: Edge[] = [];
  const arc = (
    count: number,
    prefix: string,
    fn: (t: number) => [number, number],
    close: boolean
  ) => {
    const start = nodes.length;
    for (let i = 0; i < count; i++) {
      const [x, y] = fn(count === 1 ? 0 : i / (count - 1));
      nodes.push({name: `${prefix}_${i}`, x, y});
      if (i > 0) edges.push([start + i - 1, start + i]);
    }
    if (close && count > 1) edges.push([start + count - 1, start]);
  };
  const ellipse = (
    count: number,
    prefix: string,
    cx: number,
    cy: number,
    rx: number,
    ry: number
  ) => {
    const start = nodes.length;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      nodes.push({
        name: `${prefix}_${i}`,
        x: cx + rx * Math.cos(a),
        y: cy + ry * Math.sin(a),
      });
      edges.push([start + i, start + ((i + 1) % count)]);
    }
  };

  // Face contour 0-32 (33 points)
  arc(
    33,
    'contour',
    t => [0.14 + 0.72 * t, 0.36 + 0.56 * Math.sin(Math.PI * t)],
    false
  );
  // Eyebrows (9 each)
  arc(
    9,
    'right_brow',
    t => [0.2 + 0.24 * t, 0.32 - 0.05 * Math.sin(Math.PI * t)],
    false
  );
  arc(
    9,
    'left_brow',
    t => [0.56 + 0.24 * t, 0.32 - 0.05 * Math.sin(Math.PI * t)],
    false
  );
  // Nose bridge (4) + lower nose (5) = 9
  arc(4, 'nose_bridge', t => [0.5, 0.4 + 0.16 * t], false);
  arc(
    5,
    'nose_bottom',
    t => [0.42 + 0.16 * t, 0.6 - 0.02 * Math.sin(Math.PI * t)],
    false
  );
  // Eyes (8 each)
  ellipse(8, 'right_eye', 0.33, 0.46, 0.06, 0.03);
  ellipse(8, 'left_eye', 0.67, 0.46, 0.06, 0.03);
  // Mouth: outer (12) + inner (8) = 20
  ellipse(12, 'outer_lip', 0.5, 0.76, 0.11, 0.05);
  ellipse(8, 'inner_lip', 0.5, 0.76, 0.07, 0.025);
  // Pupils (2), no edges
  nodes.push({name: 'right_pupil', x: 0.33, y: 0.46});
  nodes.push({name: 'left_pupil', x: 0.67, y: 0.46});
  return {nodes, edges};
}

// --- Animal ------------------------------------------------------------------

// AP-10K — 17 keypoints for quadruped mammals (side view, head to the left).
function ap10k(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'left_eye', x: 0.14, y: 0.3},
    {name: 'right_eye', x: 0.12, y: 0.34},
    {name: 'nose', x: 0.06, y: 0.36},
    {name: 'neck', x: 0.24, y: 0.34},
    {name: 'root_of_tail', x: 0.82, y: 0.34},
    {name: 'left_shoulder', x: 0.3, y: 0.42},
    {name: 'left_elbow', x: 0.3, y: 0.62},
    {name: 'left_front_paw', x: 0.3, y: 0.85},
    {name: 'right_shoulder', x: 0.34, y: 0.44},
    {name: 'right_elbow', x: 0.34, y: 0.64},
    {name: 'right_front_paw', x: 0.34, y: 0.87},
    {name: 'left_hip', x: 0.76, y: 0.42},
    {name: 'left_knee', x: 0.76, y: 0.62},
    {name: 'left_back_paw', x: 0.76, y: 0.85},
    {name: 'right_hip', x: 0.8, y: 0.44},
    {name: 'right_knee', x: 0.8, y: 0.64},
    {name: 'right_back_paw', x: 0.8, y: 0.87},
  ];
  const edges: Edge[] = [
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 3],
    [3, 4],
    [3, 5],
    [5, 6],
    [6, 7],
    [3, 8],
    [8, 9],
    [9, 10],
    [4, 11],
    [11, 12],
    [12, 13],
    [4, 14],
    [14, 15],
    [15, 16],
  ];
  return {nodes, edges};
}

// Animal-Pose (Cross-Domain) — 20 keypoints for quadrupeds (side view).
function animalPose20(): NormPart {
  const nodes: KeypointPresetNode[] = [
    {name: 'left_eye', x: 0.14, y: 0.28},
    {name: 'right_eye', x: 0.12, y: 0.34},
    {name: 'left_ear', x: 0.2, y: 0.22},
    {name: 'right_ear', x: 0.18, y: 0.26},
    {name: 'nose', x: 0.06, y: 0.36},
    {name: 'throat', x: 0.16, y: 0.44},
    {name: 'withers', x: 0.3, y: 0.34},
    {name: 'tailbase', x: 0.84, y: 0.36},
    {name: 'left_front_elbow', x: 0.32, y: 0.55},
    {name: 'right_front_elbow', x: 0.36, y: 0.57},
    {name: 'left_back_elbow', x: 0.78, y: 0.55},
    {name: 'right_back_elbow', x: 0.82, y: 0.57},
    {name: 'left_front_knee', x: 0.32, y: 0.72},
    {name: 'right_front_knee', x: 0.36, y: 0.74},
    {name: 'left_back_knee', x: 0.78, y: 0.72},
    {name: 'right_back_knee', x: 0.82, y: 0.74},
    {name: 'left_front_paw', x: 0.32, y: 0.9},
    {name: 'right_front_paw', x: 0.36, y: 0.92},
    {name: 'left_back_paw', x: 0.78, y: 0.9},
    {name: 'right_back_paw', x: 0.82, y: 0.92},
  ];
  const edges: Edge[] = [
    [0, 1],
    [0, 2],
    [1, 3],
    [0, 4],
    [1, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [6, 8],
    [8, 12],
    [12, 16],
    [6, 9],
    [9, 13],
    [13, 17],
    [7, 10],
    [10, 14],
    [14, 18],
    [7, 11],
    [11, 15],
    [15, 19],
  ];
  return {nodes, edges};
}

// --- COCO-WholeBody (composite) ----------------------------------------------

// COCO-WholeBody — 133 keypoints: body(17) + feet(6) + face(68) + hands(21×2).
// Sub-parts are shrunk into the head/wrist regions so the whole layout reads.
function wholeBody(): NormPart {
  const body = cocoBody();
  const foot: NormPart = {
    nodes: [
      {name: 'left_big_toe', x: 0.64, y: 0.985},
      {name: 'left_small_toe', x: 0.68, y: 0.985},
      {name: 'left_heel', x: 0.6, y: 0.965},
      {name: 'right_big_toe', x: 0.36, y: 0.985},
      {name: 'right_small_toe', x: 0.32, y: 0.985},
      {name: 'right_heel', x: 0.4, y: 0.965},
    ],
    edges: [
      [2, 0],
      [2, 1],
      [5, 3],
      [5, 4],
    ],
  };
  const face = place(face68(), 0.17, 0.17, 0.415, 0.015);
  const leftHand = place(hand21('left_hand_'), 0.13, 0.17, 0.68, 0.5);
  const rightHand = place(hand21('right_hand_'), 0.13, 0.17, 0.1, 0.5);

  const {part, offsets} = compose([body, foot, face, leftHand, rightHand]);
  const footOff = offsets[1];
  // Link ankles to their heels so the feet hang off the body chain.
  part.edges.push([15, footOff + 2]);
  part.edges.push([16, footOff + 5]);
  return part;
}

// --- Templates ---------------------------------------------------------------

export const KEYPOINT_PRESET_TEMPLATES: KeypointPresetTemplate[] = [
  template('coco', 'COCO', 'body', 2, COLOR.body, cocoBody()),
  template('coco-wholebody', 'COCO-WholeBody', 'body', 2, COLOR.body, wholeBody()),
  template('mpii', 'MPII', 'body', 2, COLOR.body, mpii()),
  template('openpose-body25', 'OpenPose BODY_25', 'body', 2, COLOR.body, body25()),
  template('crowdpose', 'CrowdPose', 'body', 2, COLOR.body, crowdPose()),
  template(
    'blazepose',
    'MediaPipe Pose (BlazePose)',
    'body',
    2,
    COLOR.body,
    blazePose()
  ),
  template('human36m', 'Human3.6M', 'body', 3, COLOR.body, human36m()),
  template('mediapipe-hand', 'MediaPipe Hands', 'hand', 2, COLOR.hand, hand21()),
  template('openpose-hand', 'OpenPose Hand', 'hand', 2, COLOR.hand, hand21()),
  template('interhand', 'InterHand2.6M', 'hand', 3, COLOR.hand, hand21()),
  template('dlib68', 'dlib 68-point', 'face', 2, COLOR.face, face68()),
  template('face5', '5-point face', 'face', 2, COLOR.face, face5()),
  template('wflw', 'WFLW', 'face', 2, COLOR.face, wflw98()),
  template('ap10k', 'AP-10K', 'animal', 2, COLOR.animal, ap10k()),
  template('animalpose', 'Animal-Pose', 'animal', 2, COLOR.animal, animalPose20()),
];

export const KEYPOINT_PRESET_CATEGORY_ORDER: KeypointPresetCategory[] = [
  'body',
  'hand',
  'face',
  'animal',
];
