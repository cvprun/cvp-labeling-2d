import type {ReplaceAnnotationsItem} from '@/types/annotation';
import type {ClassDef, Sample} from '@/types/dataset';

/**
 * Build a preview of the raw `.cvp.json` data that would be persisted for a
 * single sample, mirroring the CVP export shape (class names resolved, snake_case
 * fields). Pure/read-only — used to show the "view raw data" popover in the editor.
 */
export function buildSampleCvpPreview(
  sample: Pick<Sample, 'name' | 'sample_type' | 'dataset_id' | 'width' | 'height'>,
  classes: Pick<ClassDef, 'id' | 'name' | 'color' | 'geometry_type'>[],
  items: ReplaceAnnotationsItem[]
) {
  const classById = new Map(classes.map(c => [c.id, c]));
  return {
    version: '1.0' as const,
    dataset_id: sample.dataset_id,
    classes: classes.map(c => ({
      id: c.id,
      name: c.name,
      color: c.color,
      geometry_type: c.geometry_type,
    })),
    sample: {
      name: sample.name,
      type: sample.sample_type,
      width: sample.width,
      height: sample.height,
    },
    annotations: items.map(item => ({
      class_name: classById.get(item.classId)?.name ?? null,
      geometry_type: item.geometryType,
      geometry: item.geometry,
      frame_index: item.frameIndex ?? null,
      is_locked: item.isLocked ?? false,
      is_hidden: item.isHidden ?? false,
      track_id: item.trackId ?? null,
    })),
  };
}
