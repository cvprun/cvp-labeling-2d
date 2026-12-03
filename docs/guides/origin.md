# 이식 기준

이 저장소의 라이브러리(`src/`)와 데모의 키포인트 템플릿(`demo/presets/templates.ts`) · CVP 읽기(`demo/cvp/parse.ts`)는
[labeling.cvp.run](https://labeling.cvp.run) 의 코드를 옮겨 온 것이다. 그쪽과 차이를 따질 때 아래 기준을 쓴다.

| 항목            | 값                                                                                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 기준 커밋       | labeling.cvp.run `16c20aa`(2026-12-03)                                                                                                                |
| 편집기          | `src/react-app/editor/2d/` → `src/`(별칭 `@/editor/2d/` → `@/`)                                                                                       |
| 키포인트 템플릿 | `src/react-app/constants/keypointPresetTemplates.ts` → `demo/presets/templates.ts`(가져오기만 바꿨다)                                                 |
| 샘플 행의 값    | `src/react-app/lib/metadata-extract.ts` · 업로드 화면 → `demo/intake/media.ts`(같은 칸을 같게 채운다)                                                 |
| CVP 읽기        | `src/react-app/lib/dataset-import/cvp.ts` → `demo/cvp/parse.ts`(`track_id` · `is_locked` · `is_hidden` · 클래스의 `settings` · `hotkey` 를 더 읽는다) |
| CVP 쓰기        | `src/worker/formats/cvp.ts` 의 꼴 → `demo/cvp/build.ts`(`track_id` · 클래스의 `hotkey` 를 더한다)                                                     |
| 화면 토큰       | `src/react-app/index.css` → `src/styles/theme.css`(첫 줄 `@import 'tailwindcss'` 만 뺐다)                                                             |

옮기며 바꾼 것:

- `react-router-dom` 을 걷어 냈다(`ui/button.tsx` 의 `ButtonLink` 삭제)
- 이슈 · 태그 · 샘플 작업 상태를 선택 묶음 `issues` · `tags` · `sampleStatus` 로 옮겼다(`useUpdateSample` 삭제).
  묶음이 없으면 해당 화면을 감춘다. [host 포트](host-port.md)
- 코멘트 도구 · 단축키 목록이 묶음을 따르도록 `constants/tools.ts` 에 `kindTools(kind, features)` 를 더했다
- `onOpenKeypointPresets` 는 선택 prop 이다. 없으면 클래스 창의 프리셋 관리 링크를 그리지 않는다
- 공개 진입점이 host 가 쓰는 행 · 입력 · 묶음 타입을 더 내보낸다
