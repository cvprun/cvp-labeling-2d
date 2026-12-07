# /// script
# requires-python = ">=3.10"
# dependencies = ["ultralytics>=8.3.200", "lap>=0.5", "scipy>=1.11"]
# ///
"""
데모의 동영상 샘플(`public/samples/video/*.mp4`)에 붙는 라벨(`*.cvp.json`)을 만든다. 결과 파일을 커밋한다.

    uv run scripts/video-labels.py [동영상 폴더] [가중치 폴더]

동영상은 `scripts/video-samples.mjs` 가 만든 것이다. 실사 동영상이라 라벨은 사람이 그린 정답이 아니라 모델의
예측이다. 프레임마다 예측해 트랙으로 묶고 키프레임만 남긴다. 모델(약 0.7 GB)은 가중치 폴더(기본: 임시 폴더)에
받는다. GPU 가 없으면 느리다.

- Traffic(물체 상자): YOLO11x 검출 + BoT-SORT 추적. 승용차 · 버스 · 트럭을 남기고(잘못 잡은 트랙은 신뢰도로
  거른다) 상자의 떨림을 다듬는다
- Ponies-seg(폴리곤): 첫 프레임의 YOLO11x 검출 상자를 SAM 2.1 에 주고 동영상 끝까지 마스크를 잇는다. 마스크의
  윤곽에 꼭짓점을 고른 간격으로 놓아, 트랙 안에서 꼭짓점 수가 같은 폴리곤으로 바꾼다
- Workout-pose(키포인트): YOLO11x-pose 의 COCO 17점. 가장 큰 사람 하나만 남기고 점의 떨림을 다듬는다

편집기는 키프레임 사이를 선형으로 잇는다(`src/lib/interpolation.ts`). 키프레임은 그렇게 이은 도형이 프레임마다의
예측에서 `TOLERANCE`(폴리곤은 `CONTOUR_TOLERANCE`) px 넘게 벗어나지 않도록 고른다. 빠르게 움직이거나 카메라가
흔들리는 동영상은 그래서 키프레임이 촘촘하다. 같은 입력이라도 GPU · 판에 따라 값이 조금 달라질 수 있다.
"""

from __future__ import annotations

import json
import sys
import tempfile
import uuid
from collections import Counter
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import savgol_filter

FRAMES = 180
ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "public" / "samples" / "video"
WEIGHTS_DIR = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(tempfile.gettempdir()) / "cvp-video-labels"

# 키프레임 사이를 이은 값이 프레임마다의 예측(다듬은 것)에서 벗어나도 되는 한도(px).
TOLERANCE = 1.0

COCO_NODES = [
    "nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow",
    "right_elbow", "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle",
    "right_ankle",
]  # fmt: skip
COCO_EDGES = [
    [15, 13], [13, 11], [16, 14], [14, 12], [11, 12], [5, 11], [6, 12], [5, 6], [5, 7], [6, 8], [7, 9], [8, 10],
    [1, 2], [0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6],
]  # fmt: skip
SKELETON = {"nodes": COCO_NODES, "edges": COCO_EDGES}


def read_frames(path: Path) -> list[np.ndarray]:
    """동영상의 프레임 0 … 179(BGR). 끝에 한 번 더 들어 있는 마지막 프레임은 읽지 않는다."""
    capture = cv2.VideoCapture(str(path))
    frames = []
    while len(frames) < FRAMES:
        ok, frame = capture.read()
        if not ok:
            break
        frames.append(frame)
    capture.release()
    if len(frames) != FRAMES:
        raise SystemExit(f"{path}: 프레임이 {len(frames)}개다({FRAMES}개여야 한다)")
    return frames


def smooth(values: np.ndarray, window: int) -> np.ndarray:
    """시간 축(0번 축)의 떨림을 다듬는다. 2차 다항식이라 일정하게 빨라지는 움직임은 그대로 남는다."""
    window = min(window, len(values) if len(values) % 2 else len(values) - 1)
    if window < 5:
        return values
    return savgol_filter(values, window, 2, axis=0, mode="interp")


def between(values: np.ndarray, start: int, end: int) -> np.ndarray:
    """`start` 와 `end` 프레임의 값을 선형으로 이은, 그 사이 프레임들의 값. 편집기가 그리는 값이다."""
    t = np.linspace(0, 1, end - start + 1)[1:-1].reshape(-1, *[1] * (values.ndim - 1))
    return values[start] + (values[end] - values[start]) * t


def keyframes(count: int, fits) -> list[int]:
    """프레임 0 … count - 1 에서 키프레임을 고른다. `fits(start, end)` 가 참인 동안 다음 키프레임을 뒤로 민다."""
    picked, start = [0], 0
    while start < count - 1:
        end = start + 1
        while end + 1 < count and fits(start, end + 1):
            end += 1
        picked.append(end)
        start = end
    return picked


def close(values: np.ndarray):
    """이은 값이 모든 프레임에서 그 프레임의 값과 `TOLERANCE` 안인가(`keyframes` 의 `fits`)."""

    def fits(start: int, end: int) -> bool:
        return bool(np.abs(between(values, start, end) - values[start + 1 : end]).max() <= TOLERANCE)

    return fits


# ── Traffic: 물체 상자 ────────────────────────────────────────────────────────────────────────────────────────

VEHICLES = {2: "car", 5: "bus", 7: "truck"}
# 이보다 작은 상자(화면 가장자리에 조금만 걸친 차)는 라벨하지 않는다.
MIN_SIZE = 8
# 트랙이 끊겨도 잇는 프레임 수, 남기는 트랙의 가장 짧은 길이.
MAX_GAP, MIN_LENGTH = 6, 20
# 평균 신뢰도가 이보다 낮은 트랙(차가 아닌 것을 잘못 잡은 것)은 버린다.
MIN_CONFIDENCE = 0.5


def detect_vehicles(frames: list[np.ndarray]) -> dict[int, dict[int, tuple[list[float], int, float]]]:
    """트랙 id → 프레임 → (상자 xyxy, 클래스, 신뢰도)."""
    from ultralytics import YOLO

    model = YOLO(str(WEIGHTS_DIR / "yolo11x.pt"))
    raw: dict[int, dict[int, tuple[list[float], int, float]]] = {}
    for index, frame in enumerate(frames):
        boxes = model.track(
            frame,
            persist=True,
            imgsz=1280,
            conf=0.25,
            classes=list(VEHICLES),
            tracker="botsort.yaml",
            verbose=False,
        )[0].boxes
        if boxes.id is None:
            continue
        for box, track, cls, conf in zip(boxes.xyxy.tolist(), boxes.id.tolist(), boxes.cls.tolist(), boxes.conf.tolist()):
            raw.setdefault(int(track), {})[index] = (box, int(cls), conf)
    return raw


def iou(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """프레임마다의 상자(xyxy) 두 줄의 IoU."""
    width = np.clip(np.minimum(a[:, 2], b[:, 2]) - np.maximum(a[:, 0], b[:, 0]), 0, None)
    height = np.clip(np.minimum(a[:, 3], b[:, 3]) - np.maximum(a[:, 1], b[:, 1]), 0, None)
    area = lambda v: (v[:, 2] - v[:, 0]) * (v[:, 3] - v[:, 1])  # noqa: E731
    return width * height / (area(a) + area(b) - width * height)


def box_tracks(raw: dict, width: int, height: int) -> list[dict]:
    """검출을 트랙(첫 프레임, 프레임마다의 상자)으로 다듬는다."""
    tracks = []
    for seen in raw.values():
        votes: Counter[int] = Counter()
        for _, cls, conf in seen.values():
            votes[cls] += conf
        # 충분히 큰 동안만 남긴다. 그 사이에 잠깐 놓친 프레임은 앞뒤를 이어 채운다.
        big = [
            f
            for f, (box, _, _) in sorted(seen.items())
            if box[2] - box[0] >= MIN_SIZE and box[3] - box[1] >= MIN_SIZE
        ]
        runs: list[list[int]] = []
        for f in big:
            if runs and f - runs[-1][-1] <= MAX_GAP:
                runs[-1].append(f)
            else:
                runs.append([f])
        run = max(runs, key=len, default=[])
        if not run or run[-1] - run[0] + 1 < MIN_LENGTH:
            continue
        if np.mean([seen[f][2] for f in run]) < MIN_CONFIDENCE:
            continue
        index = np.arange(run[0], run[-1] + 1)
        boxes = np.stack([np.interp(index, run, [seen[f][0][k] for f in run]) for k in range(4)], axis=1)
        boxes = np.clip(smooth(boxes, 9), 0, [width, height, width, height])
        tracks.append({"class": VEHICLES[votes.most_common(1)[0][0]], "first": int(run[0]), "values": boxes})

    # 한 차에 트랙이 둘 붙었으면(같은 프레임들에서 거의 겹친다) 긴 것만 남긴다.
    tracks.sort(key=lambda t: -len(t["values"]))
    kept: list[dict] = []
    for track in tracks:
        start, end = track["first"], track["first"] + len(track["values"])
        duplicate = False
        for other in kept:
            lo, hi = max(start, other["first"]), min(end, other["first"] + len(other["values"]))
            if hi - lo < 5:
                continue
            overlap = iou(track["values"][lo - start : hi - start], other["values"][lo - other["first"] : hi - other["first"]])
            duplicate = duplicate or float(np.median(overlap)) > 0.6
        if not duplicate:
            kept.append(track)
    return kept


def rectangle(values: np.ndarray) -> dict:
    x0, y0, x1, y1 = (round(float(v), 1) for v in values)
    return {"x": x0, "y": y0, "width": round(x1 - x0, 1), "height": round(y1 - y0, 1)}


# ── Ponies-seg: 폴리곤 ───────────────────────────────────────────────────────────────────────────────────────

HORSE = 17
# 윤곽을 따는 배율. 마스크를 이만큼 키워 윤곽이 픽셀 계단을 덜 타게 한다.
UPSCALE = 4
# 꼭짓점 사이의 거리(px)와 꼭짓점 수의 범위.
SPACING, MIN_VERTICES, MAX_VERTICES = 7.0, 32, 128
# 꼭짓점을 꺾이는 점으로 옮기는 문턱(px). 제 자리보다 이만큼 더 튀어나온 점이 둘레에 있을 때만 옮긴다.
CORNER = 0.5
# 이은 폴리곤의 윤곽이 그 프레임의 폴리곤에서 벗어나도 되는 한도(px). 폴리곤이 마스크의 윤곽을 2 px 남짓까지
# 깎으므로(꼭짓점 간격) 그만큼 둔다.
CONTOUR_TOLERANCE = 2.0


def segment_horses(video: Path, first: np.ndarray) -> list[np.ndarray]:
    """말마다의 마스크(프레임 × 높이 × 너비). 큰 말부터다."""
    from ultralytics import YOLO
    from ultralytics.models.sam import SAM2VideoPredictor

    found = YOLO(str(WEIGHTS_DIR / "yolo11x.pt")).predict(first, imgsz=1280, conf=0.4, classes=[HORSE], verbose=False)
    boxes = sorted(found[0].boxes.xyxy.tolist(), key=lambda b: -(b[2] - b[0]) * (b[3] - b[1]))
    if not boxes:
        raise SystemExit(f"{video}: 첫 프레임에서 말을 찾지 못했다")

    predictor = SAM2VideoPredictor(
        overrides={
            "task": "segment",
            "mode": "predict",
            "model": str(WEIGHTS_DIR / "sam2.1_l.pt"),
            "imgsz": 1024,
            "conf": 0.25,
            "save": False,
            "verbose": False,
        }
    )
    masks: list[list[np.ndarray]] = [[] for _ in boxes]
    for index, result in enumerate(predictor(source=str(video), bboxes=boxes, stream=True)):
        if index >= FRAMES:
            break
        data = result.masks.data.cpu().numpy()
        for k in range(len(boxes)):
            masks[k].append(data[k] > 0.5)
    return [np.stack(m) for m in masks]


def contour_of(mask: np.ndarray) -> np.ndarray:
    """마스크의 가장 큰 덩어리의 윤곽(점 × 2, 시계 방향, 촘촘하다)."""
    height, width = mask.shape
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 0.8)
    large = cv2.resize(soft, (width * UPSCALE, height * UPSCALE), interpolation=cv2.INTER_CUBIC) > 0.5
    contours, _ = cv2.findContours(large.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    points = (max(contours, key=cv2.contourArea)[:, 0, :].astype(np.float64) + 0.5) / UPSCALE
    points = gaussian_filter1d(points, UPSCALE, axis=0, mode="wrap")
    x, y = points[:, 0], points[:, 1]
    if np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) < 0:
        points = points[::-1]
    return points


def lengths(contour: np.ndarray) -> np.ndarray:
    """윤곽의 점마다, 첫 점에서 윤곽을 따라 잰 거리. 마지막 값은 둘레다(점보다 하나 많다)."""
    closed = np.vstack([contour, contour[:1]])
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))])


def place(contour: np.ndarray, count: int, shift: float) -> np.ndarray:
    """윤곽에 꼭짓점 `count` 개를 고른 간격으로 놓는다(첫 꼭짓점은 `shift` 만큼 간 곳). 그런 다음 꼭짓점마다 제
    구간(앞뒤로 간격의 반) 안에서 윤곽이 가장 꺾이는 점으로 옮겨, 발굽 · 귀 같은 뾰족한 끝을 건너뛰지 않게 한다."""
    along = lengths(contour)
    perimeter = along[-1]
    closed = np.vstack([contour, contour[:1]])
    at = lambda positions: np.stack(  # noqa: E731
        [np.interp(np.mod(positions, perimeter), along, closed[:, k]) for k in range(2)], axis=1
    )
    spacing = perimeter / count
    even = shift + np.arange(count) * spacing
    points = at(even)
    before, after = np.roll(points, 1, axis=0), np.roll(points, -1, axis=0)
    chord = after - before
    chord /= np.maximum(np.linalg.norm(chord, axis=1, keepdims=True), 1e-9)
    for k in range(count):
        offset = np.mod(along[:-1] - even[k] + perimeter / 2, perimeter) - perimeter / 2
        near = contour[(offset >= -spacing / 2) & (offset < spacing / 2)]
        if len(near) == 0:
            continue
        away = np.abs((near[:, 0] - before[k, 0]) * chord[k, 1] - (near[:, 1] - before[k, 1]) * chord[k, 0])
        here = np.abs((points[k, 0] - before[k, 0]) * chord[k, 1] - (points[k, 1] - before[k, 1]) * chord[k, 0])
        if away.max() - here > CORNER:
            points[k] = near[away.argmax()]
    return points


def outline_distance(points: np.ndarray, polygon: np.ndarray) -> np.ndarray:
    """점마다, 폴리곤의 변까지의 가장 가까운 거리."""
    start, side = polygon[None], (np.roll(polygon, -1, axis=0) - polygon)[None]
    along = np.sum((points[:, None] - start) * side, axis=2) / np.maximum(np.sum(side * side, axis=2), 1e-12)
    nearest = start + np.clip(along, 0, 1)[..., None] * side
    return np.linalg.norm(points[:, None] - nearest, axis=2).min(axis=1)


def follow(previous: np.ndarray, contour: np.ndarray) -> np.ndarray:
    """앞 프레임과 같은 수의 꼭짓점을 이 프레임의 윤곽에 놓는다. 첫 꼭짓점의 자리는 꼭짓점들이 앞 프레임에서 가장
    덜 움직이게 잡는다."""
    along = lengths(contour)
    perimeter = along[-1]
    even = np.arange(len(previous)) * perimeter / len(previous)
    nearest = np.argmin(np.linalg.norm(previous[:, None, :] - contour[None, :, :], axis=2), axis=1)
    # 꼭짓점마다 "가장 가까운 윤곽 위의 자리 - 고른 자리" 를 재고 그 평균(원 위의 평균)만큼 돌린다.
    turn = (along[nearest] - even) * 2 * np.pi / perimeter
    shift = np.arctan2(np.sin(turn).mean(), np.cos(turn).mean()) * perimeter / (2 * np.pi)
    return place(contour, len(previous), shift)


def polygon_track(masks: np.ndarray) -> tuple[np.ndarray, list[int]]:
    """마스크(프레임 × 높이 × 너비) → 꼭짓점 수가 같은 폴리곤(프레임 × 꼭짓점 × 2)과 그 키프레임."""
    contours = [contour_of(mask) for mask in masks]
    count = int(np.clip(round(lengths(contours[0])[-1] / SPACING), MIN_VERTICES, MAX_VERTICES))
    polygons = [place(contours[0], count, 0)]
    for contour in contours[1:]:
        polygons.append(follow(polygons[-1], contour))
    track = np.stack(polygons)

    # 꼭짓점이 윤곽을 따라 미끄러지는 것은 틀린 것이 아니다. 이은 폴리곤과 그 프레임의 폴리곤이 서로의 꼭짓점을
    # `CONTOUR_TOLERANCE` 안에 두면 맞는 것으로 본다.
    def fits(start: int, end: int) -> bool:
        for polygon, actual in zip(between(track, start, end), track[start + 1 : end]):
            if max(outline_distance(polygon, actual).max(), outline_distance(actual, polygon).max()) > CONTOUR_TOLERANCE:
                return False
        return True

    return track, keyframes(len(track), fits)


# ── Workout-pose: 키포인트 ───────────────────────────────────────────────────────────────────────────────────


def detect_pose(frames: list[np.ndarray]) -> tuple[np.ndarray, np.ndarray]:
    """가장 큰 사람의 키포인트(프레임 × 17 × 2)와 신뢰도(프레임 × 17)."""
    from ultralytics import YOLO

    model = YOLO(str(WEIGHTS_DIR / "yolo11x-pose.pt"))
    points, scores = [], []
    for index, frame in enumerate(frames):
        result = model.predict(frame, imgsz=1280, conf=0.5, verbose=False)[0]
        if len(result.boxes) == 0:
            raise SystemExit(f"프레임 {index} 에서 사람을 찾지 못했다")
        size = result.boxes.xywh[:, 2] * result.boxes.xywh[:, 3]
        person = int(size.argmax())
        points.append(result.keypoints.xy[person].cpu().numpy())
        scores.append(result.keypoints.conf[person].cpu().numpy())
    return np.stack(points), np.stack(scores)


# ── CVP ──────────────────────────────────────────────────────────────────────────────────────────────────────


def annotations(file: str, name: str, cls: str, kind: str, first: int, picked: list[int], geometry) -> list[dict]:
    """트랙 하나의 어노테이션. `picked` 는 트랙 안에서 센 키프레임이고 `geometry(k)` 가 그 프레임의 도형이다."""
    track = str(uuid.uuid5(uuid.NAMESPACE_URL, f"cvp-labeling-2d/video-samples/{file}/{name}"))
    return [
        {
            "sample_name": f"{file}.mp4",
            "class_name": cls,
            "geometry_type": kind,
            "geometry": geometry(k),
            "frame_index": first + k,
            "track_id": track,
        }
        for k in picked
    ]


def write(file: str, classes: list[dict], labels: list[dict], tracks: int) -> None:
    manifest = {
        "version": 1,
        "source": "cvp-labeling-2d scripts/video-labels.py",
        "classes": classes,
        "samples": [{"name": f"{file}.mp4"}],
        "annotations": labels,
    }
    path = VIDEO_DIR / f"{file}.cvp.json"
    path.write_text(json.dumps(manifest, separators=(",", ":")) + "\n", encoding="utf-8")
    size = path.stat().st_size + (VIDEO_DIR / f"{file}.mp4").stat().st_size
    print(f"{file}: 트랙 {tracks}개 · 라벨 {len(labels)}개 · {size} 바이트")


def any_class(name: str, color: str) -> dict:
    return {"name": name, "color": color, "geometry_type": "any", "settings": {}}


def label_traffic(file: str = "traffic") -> None:
    frames = read_frames(VIDEO_DIR / f"{file}.mp4")
    height, width = frames[0].shape[:2]
    colors = {"car": "#3B82F6", "bus": "#14B8A6", "truck": "#F97316"}
    # 데모는 어노테이션에 처음 나오는 순서로 클래스를 만든다. 클래스 순서대로, 그 안에서는 나오는 순서대로 적는다.
    tracks = sorted(
        box_tracks(detect_vehicles(frames), width, height),
        key=lambda t: (list(colors).index(t["class"]), t["first"], float(t["values"][0][0])),
    )
    labels = []
    for number, track in enumerate(tracks):
        boxes = track["values"]
        picked = keyframes(len(boxes), close(boxes))
        labels += annotations(
            file, f"{track['class']}-{number}", track["class"], "rectangle", track["first"], picked, lambda k: rectangle(boxes[k])
        )
    used = {track["class"] for track in tracks}
    write(file, [any_class(name, color) for name, color in colors.items() if name in used], labels, len(tracks))


def label_ponies(file: str = "ponies-seg") -> None:
    video = VIDEO_DIR / f"{file}.mp4"
    tracks = [polygon_track(masks) for masks in segment_horses(video, read_frames(video)[0])]
    labels = []
    for number, (polygons, picked) in enumerate(tracks):
        exterior = lambda k: {"exterior": [[round(float(x), 1), round(float(y), 1)] for x, y in polygons[k]]}  # noqa: E731
        labels += annotations(file, f"horse-{number}", "horse", "polygon", 0, picked, exterior)
    write(file, [any_class("horse", "#EC4899")], labels, len(tracks))


def label_workout(file: str = "workout-pose") -> None:
    points, scores = detect_pose(read_frames(VIDEO_DIR / f"{file}.mp4"))
    points = smooth(points, 5)
    # 가려져 모델이 짐작한 점은 "가려짐"(1)으로 적는다. 편집기는 키프레임 사이에서 앞 키프레임의 값을 쓴다.
    visible = np.where(scores >= 0.5, 2, 1)
    picked = keyframes(len(points), close(points))

    def keypoints(k: int) -> dict:
        return {
            "nodes": [
                {"name": name, "x": round(float(x), 1), "y": round(float(y), 1), "visibility": int(v)}
                for name, (x, y), v in zip(COCO_NODES, points[k], visible[k])
            ],
            "edges": COCO_EDGES,
        }

    labels = annotations(file, "person-0", "person", "keypoints", 0, picked, keypoints)
    person = {"name": "person", "color": "#F97316", "geometry_type": "keypoints", "settings": {"skeleton": SKELETON}}
    write(file, [person], labels, 1)


if __name__ == "__main__":
    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    label_traffic()
    label_ponies()
    label_workout()
