# host 포트

편집기(`Editor2D`)는 데이터를 직접 읽거나 쓰지 않는다. 편집기를 그리는 쪽(host)이 `Editor2DHost`(`src/host/host.ts`)를
구현해 `EditorHostProvider` 로 준다.

```tsx
import {Editor2D, EditorHostProvider, editor2dI18n} from '@cvprun/labeling-2d';
import '@cvprun/labeling-2d/style.css';

<EditorHostProvider host={HOST}>
  <Editor2D
    sampleId={sampleId}
    datasetId={datasetId}
    projectId={projectId}
    onOpenSample={setSampleId}
    onBack={closeEditor}
  />
</EditorHostProvider>;
```

## 꼴

```ts
export interface HostQuery<T> {
  data: T | undefined;
  isLoading: boolean;
}
export interface HostMutation<V, R = unknown> {
  mutate(
    vars: V,
    options?: {onSuccess?(data: R): void; onError?(error: unknown): void}
  ): void;
  mutateAsync(vars: V): Promise<R>;
  isPending: boolean;
}
```

항목의 이름은 `use` 로 시작하고 React 훅처럼 불린다. 편집기는 렌더마다 같은 순서로 부르므로 항목 안에서 훅을
써도 된다(React Query · `useSyncExternalStore` 등).

## 항목

| 항목                                        | 뜻                                                                                                    | 필수   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------ |
| `useSample(sampleId)`                       | 샘플 행(`Sample`). `sample_type` 이 `video` 면 동영상, 그 밖은 이미지다                               | 예     |
| `useSiblingSamples(datasetId)`              | 같은 데이터셋의 샘플 목록(`Sample[]`, 순서대로). 이전 · 다음 이동과 위치 표시에 쓴다                  | 예     |
| `useAnnotations(sampleId)`                  | 샘플의 어노테이션 행(`AnnotationRow[]`)                                                               | 예     |
| `useReplaceAnnotations()`                   | `{sampleId, items}` 로 샘플의 어노테이션을 통째로 바꾸고 저장한 행을 돌려준다. 편집기가 자동 저장한다 | 예     |
| `useWritable(datasetId)`                    | 쓸 수 있는가와 잠긴 까닭(`manual` · `importing`). 잠기면 편집기 위에 띠가 뜨고 저장하지 않는다        | 예     |
| `useCurrentUserId()`                        | 지금 사용자의 id. 이슈 · 코멘트의 지우기 권한에 쓴다. 없으면 `null`                                   | 예     |
| `useClasses(datasetId)`                     | 클래스 행(`ClassRow[]`). 편집기는 2D 지오메트리 · `any` · `classification` 인 것을 그린다             | 예     |
| `useCreateClass()` · `useUpdateClass(id)`   | 클래스 만들기 · 고치기(`ClassInput`). 도구를 눌렀는데 맞는 클래스가 없으면 편집기가 만들기 창을 연다  | 예     |
| `useClassGeometryUsage(datasetId, classId)` | 클래스의 지오메트리별 어노테이션 수. 쓰는 지오메트리는 바꿀 수 없게 막는다                            | 예     |
| `useKeypointPresets(projectId)`             | 키포인트 뼈대 프리셋(`KeypointPreset[]`). 키포인트 클래스를 만들 때 고른다                            | 예     |
| `useUploadSampleOverlay()`                  | 저장 뒤 라벨 그림(PNG `Blob`, 라벨이 없으면 `null`)을 받는다. 쓸 곳이 없으면 받아서 버린다            | 예     |
| `useSampleThumbnailUrl(sample, width)`      | 샘플 위치 팝오버의 썸네일 주소(blob · data URL). 없으면 `null`                                        | 예     |
| `useFetchAnnotations()`                     | 어노테이션을 한 번 읽는 함수. 이전 샘플에서 복제 · 저장 충돌 뒤 다시 읽기에 쓴다                      | 예     |
| `usePrefetchNeighbor()`                     | 이웃 샘플을 미리 받아 두는 함수. 할 일이 없으면 아무것도 하지 않는다                                  | 예     |
| `useRefreshAnnotations()`                   | 다른 곳에서 바뀐 어노테이션을 다시 읽게 하는 함수                                                     | 예     |
| `getSampleContent(datasetId, sampleId)`     | 원본(이미지 · 동영상)의 `Blob`. 편집기가 blob 주소를 만들어 그린다                                    | 예     |
| `saveErrorKind(error)`                      | 저장 실패의 갈래(`conflict` · `locked` · `failed`)                                                    | 예     |
| `errorText(error)`                          | 오류를 사람이 읽을 문구로                                                                             | 예     |
| `issues?` · `tags?` · `sampleStatus?`       | 선택 묶음. 아래 절                                                                                    | 아니오 |

- host 객체는 모듈 상수로 둔다. 렌더마다 바뀌면 훅 호출 순서가 보장되지 않는다
- 목록을 돌려주는 항목은 데이터가 바뀌지 않으면 같은 배열을 돌려준다. 렌더마다 새 배열이면 그 값에 걸린 effect 가 되풀이된다
- host 가 주는 행은 넓은 꼴이다(`geometry_type: string`). 편집기가 좁힌다
- 저장은 샘플의 어노테이션을 통째로 바꾼다. 편집기는 자기가 다루지 않는 `geometry_type`(3D 의 `cuboid` 등)의 행을 받은 그대로 돌려보낸다
- 동영상 샘플은 `frame_count` 와 `metadata.fps` 로 시간줄을 그린다. 어노테이션의 `frame_index` 는 0 부터의 프레임 번호, `track_id` 는 같은 객체의 키프레임을 잇는다
- 주소 · 불러오는 중 · 없는 샘플은 host 가 맡는다. 편집기는 받은 영역을 채운다

## 선택 묶음

묶음을 주면 그 기능이 켜지고 빼면 꺼진다. 편집기는 `useHostFeatures()` 로 묶음의 있고 없음을 읽고, 없는 묶음의
훅은 빈 목록 · 아무 일도 하지 않는 변경(모듈 상수)을 돌려준다. 묶음은 편집기가 떠 있는 동안 바꾸지 않는다.

| 묶음            | 항목                                                                                                                                                                                                | 없을 때 감추는 것                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `issues?`       | `useSampleIssues` · `useIssueComments` · `useCreateIssue` · `useUpdateIssueStatus` · `useDeleteIssue` · `useAddIssueComment` · `useDeleteIssueComment`                                              | 코멘트 도구와 단축키 C · Shift+C · 이슈 탭 · 캔버스의 이슈 표시 · 표시 설정의 "코멘트 보기" · 단축키 창의 줄 |
| `tags?`         | `useTagMetas` · `useCreateTagMeta` · `useUpdateTagMeta` · `useSampleTags` · `useUpsertSampleTag` · `useRemoveSampleTag` · `useAnnotationTags` · `useUpsertAnnotationTag` · `useRemoveAnnotationTag` | 태그 탭 · 객체 속성의 태그 칸 · 동영상 시간줄의 태그 줄 · 태그 정의 창                                       |
| `sampleStatus?` | `useUpdateSampleStatus(sampleId)`                                                                                                                                                                   | 머리줄의 작업 상태 단추. 처음 고칠 때 `unlabeled` 를 `in_progress` 로 바꾸는 동작                            |

데모 앱은 세 묶음을 모두 주지 않는다.

## props

| prop                     | 뜻                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `sampleId`               | 그릴 샘플                                                                             |
| `datasetId`              | 샘플의 데이터셋. 샘플의 `dataset_id` 와 다르면 아무것도 그리지 않는다                 |
| `projectId`              | 키포인트 프리셋을 읽는 열쇠                                                           |
| `onOpenSample`           | 다른 샘플을 연다(이전 · 다음 · 위치 팝오버에서 고르기)                                |
| `onBack`                 | 편집기를 떠난다(머리줄의 뒤로 단추)                                                   |
| `onOpenKeypointPresets?` | 키포인트 프리셋 관리 화면을 연다. 없으면 클래스 만들기 창의 "프리셋 관리" 링크가 없다 |

## host 가 갖출 것

| 항목      | 내용                                                                                                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| host 포트 | `EditorHostProvider` 에 위 포트를 구현한 모듈 상수를 준다                                                                                                                                       |
| 문구      | `editor2dI18n`(`{ns, resources: {ko, en}}`)을 i18next 에 등록한다                                                                                                                               |
| 토스트    | `sonner` 의 `<Toaster>` 를 그린다. 편집기는 `toast` 를 직접 부른다                                                                                                                              |
| CSS       | Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/labeling-2d/theme.css` 를 가져오고 `@source` 로 패키지를 가리킨다. 쓰지 않으면 컴파일한 `style.css` 를 가져온다. 어두운 화면은 `<html class="dark">` |
| 화면 크기 | 편집기는 받은 영역을 채운다. 부모에 높이를 준다                                                                                                                                                 |

## 라벨 그림(`@cvprun/labeling-2d/overlay`)

`renderAnnotationOverlayBlob(annotations, options)` 은 편집기 밖에서 라벨 그림(PNG)을 만든다(샘플 목록의 오버레이
다시 만들기 등). `readOverlayDisplay()` 는 편집기에서 마지막으로 고른 표시 설정(불투명도 · 채우기 · 색)을 돌려준다.
