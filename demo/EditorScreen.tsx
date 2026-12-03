import {Editor2D, EditorHostProvider, editor2dI18n} from '@cvprun/labeling-2d';

import {closeSample, openSample} from '~/host/actions';
import {DEMO_HOST} from '~/host/host';
import {DATASET_ID, demoStore} from '~/host/store';
import {registerEditorStrings} from '~/i18n';

registerEditorStrings(editor2dI18n);

/** 데모의 프로젝트 id. 키포인트 프리셋을 읽는 열쇠다(내장 프리셋은 이 값을 보지 않는다). */
const PROJECT_ID = 'local';

/**
 * 편집기 화면. 캔버스(Konva)와 편집기 코드가 커서 `App` 이 처음 샘플을 열 때 늦게 읽는다(빈 화면 · 샘플 목록은
 * 가볍게 뜬다). 뒤로 가기는 샘플 목록으로 간다. 키포인트 프리셋 관리 화면은 없다(내장 프리셋만 쓴다).
 */
export default function EditorScreen({sampleId}: {sampleId: string}) {
  return (
    <EditorHostProvider host={DEMO_HOST}>
      <Editor2D
        sampleId={sampleId}
        datasetId={DATASET_ID}
        projectId={PROJECT_ID}
        onOpenSample={id => openSample(demoStore, id)}
        onBack={() => closeSample(demoStore)}
      />
    </EditorHostProvider>
  );
}
