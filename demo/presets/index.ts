/**
 * 내장 키포인트 프리셋. 데모 앱에는 프리셋 관리 화면이 없으므로 labeling.cvp.run 의 템플릿 가운데 2D 인 것을
 * 프리셋으로 그대로 준다. 점 크기 · 선 굵기는 labeling 의 기본값(40 · 2)이다.
 */
import type {KeypointPreset} from '@cvprun/labeling-2d';

import {KEYPOINT_PRESET_TEMPLATES} from '~/presets/templates';

export const PRESET_POINT_SIZE = 40;
export const PRESET_LINE_WIDTH = 2;

/** 프리셋의 시각. 내장이라 늘 같다. */
const BUILT_IN_AT = '2026-01-01T00:00:00.000Z';

export const BUILT_IN_PRESETS: readonly KeypointPreset[] =
  KEYPOINT_PRESET_TEMPLATES.filter(template => template.dimensions === 2).map(
    template => ({
      id: `builtin-${template.id}`,
      project_id: 'local',
      name: template.name,
      slug: template.id,
      description: null,
      dimensions: 2,
      nodes: template.nodes,
      edges: template.edges,
      color: template.color,
      point_size: PRESET_POINT_SIZE,
      line_width: PRESET_LINE_WIDTH,
      created_at: BUILT_IN_AT,
      updated_at: BUILT_IN_AT,
    })
  );
