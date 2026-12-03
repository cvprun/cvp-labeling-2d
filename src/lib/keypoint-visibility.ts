import type {KeypointVisibility} from '@/types/dataset';

/**
 * Read a keypoint node's COCO visibility (0 absent / 1 occluded / 2 visible),
 * absorbing the legacy binary `visible` flag so pre-migration JSONB still reads
 * correctly (true→2, false→1). Defaults to visible when neither field is set.
 *
 * The parameter is a loose structural shape (not `KeypointNode`) on purpose so
 * this keeps working after `visible` is dropped from the type but still present
 * on stored geometry.
 */
export function nodeVisibility(n: {
  visibility?: number;
  visible?: boolean;
}): KeypointVisibility {
  if (n.visibility === 0 || n.visibility === 1 || n.visibility === 2) {
    return n.visibility;
  }
  if (typeof n.visible === 'boolean') return n.visible ? 2 : 1;
  return 2;
}

/** Cycle visibility for the toggle interaction: visible → occluded → absent → visible. */
export function cycleVisibility(v: KeypointVisibility): KeypointVisibility {
  return v === 2 ? 1 : v === 1 ? 0 : 2;
}
