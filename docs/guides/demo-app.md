# 데모 앱

`demo/` 는 라이브러리를 쓰는 서버 없는 정적 웹 앱이다. 이미지 · 동영상을 끌어다 놓으면 브라우저 메모리에서
라벨링하고, 결과는 CVP JSON 으로 내려받는다. 새로 고치면 작업이 사라진다.

## 구조

| 자리                    | 내용                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `demo/App.tsx`          | 화면 하나(라우터 없음). 위 띠 · 빈 화면 · 샘플 목록 또는 편집기 · 지우기 확인 · 놓기 덮개 · 토스트를 조립한다            |
| `demo/EditorScreen.tsx` | 편집기 화면. 처음 샘플을 열 때 늦게 읽는다(`React.lazy`). 편집기 문구 묶음(`editor2dI18n`)도 이때 등록한다               |
| `demo/host/`            | 메모리 스토어(`store.ts`) · 변경 동작(`actions.ts`) · host 포트 구현(`host.ts`) · 메모리 변경(`mutation.ts`)             |
| `demo/intake/`          | 이미지 · 동영상 가리기와 크기 읽기(`media.ts`), 놓인 파일 넣기(`ingest.ts`), 데모 샘플(`samples.ts` · `demo-samples.ts`) |
| `demo/cvp/`             | CVP 매니페스트 쓰기(`build.ts`) · 읽기(`parse.ts`)                                                                       |
| `demo/presets/`         | 내장 키포인트 프리셋. labeling.cvp.run 의 템플릿 사본(`templates.ts`) 가운데 2D 인 것(`index.ts`)                        |
| `demo/chrome/`          | 위 띠(CVP 로고 · 언어 · 테마 · 저장소) · 샘플 고르기 · 빈 화면 · 샘플 목록 · 놓기 · 내려받기 · 테마 · 떠나기 확인        |
| `demo/ui/`              | 단추 · 대화상자 · 입력 칸 · 선택 상자(라이브러리의 `ui/` 는 공개 진입점이 아니라 데모가 사본을 둔다)                     |
| `demo/i18n/`            | 데모 문구(`demo` 네임스페이스, ko · en)와 편집기 문구 등록 함수(`registerEditorStrings`)                                 |

## 흐름

1. 파일을 놓거나(창 어디든, 폴더도) "파일 추가" 로 고른다. 처음 놓으면 첫 샘플을 편집기로 연다
2. `ingest.ts` 가 이미지 · 동영상을 먼저 샘플로 더하고, 그 뒤에 `.json`(CVP)을 적용한다. 그래서 놓는 순서와
   무관하게 CVP 의 라벨이 같은 이름의 샘플을 찾는다
3. 종류는 확장자로 가린다: 이미지 `png` · `jpg` · `jpeg` · `webp` · `bmp` · `gif`, 동영상 `mp4` · `webm` · `mov`.
   확장자가 없으면 MIME 을 본다. 브라우저가 풀지 못하는 파일은 "읽기 실패" 로 건너뛴다
4. 샘플 행은 labeling.cvp.run 의 업로드(`lib/metadata-extract.ts`)가 만드는 값과 같다: 이미지는 폭 · 높이,
   동영상은 폭 · 높이 · 길이(초). `frame_count` 는 비우고 `metadata` 는 빈 객체다. 편집기가 동영상을 열 때 길이 ×
   30 fps 로 프레임 수를 정한다. 샘플 이름은 파일 이름이고, 같은 이름은 건너뛴다(폴더 안의 경로는 쓰지 않는다)
5. 클래스는 편집기가 만들고 고친다(도구를 눌렀는데 맞는 클래스가 없으면 만들기 창이 뜬다). 키포인트 클래스는 내장
   프리셋에서 뼈대를 고른다. 프리셋 관리 화면은 없다
6. 편집기의 뒤로 가기와 위 띠 고르기의 첫 항목은 샘플 목록(썸네일 · 라벨 수)으로 간다
7. 편집기가 자동 저장하면 스토어의 어노테이션이 바뀌고 "내보내지 않은 작업" 이 켜진다. 이 동안 탭을 닫거나 새로
   고치면 브라우저가 묻는다. "모두 내보내기" 가 이를 끈다("이 샘플 내보내기" 는 끄지 않는다)

샘플을 옮겨도 편집기를 다시 만들지 않는다(`EditorScreen` 의 `key` 는 `loadRevision` 뿐이다). labeling 의 화면과
같다. CVP 를 읽으면 다시 만든다.

## 위 띠

왼쪽의 CVP 로고는 <https://www.cvp.run> 을 새 탭으로 연다(데모의 작업을 잃지 않게). 로고는 글자 없는 올빼미 얼굴로,
도형은 app.cvp.run 의 `assets/cvp-face.svg` 사본이다(`demo/chrome/CvpLogo.tsx`). 오른쪽의 언어 · 테마는 아이콘만
보이는 선택 상자(Radix Select, labeling.cvp.run 의 `Switchers.tsx` 와 같은 모양)이고 테마 아이콘은 고른 값(해 · 달 ·
모니터)을 따른다. 저장소 링크는 GitHub 마크다. lucide-react 1.x 는 상표 아이콘을 싣지 않으므로 이 마크만
Octicons(MIT)의 도형을 `demo/chrome/Switchers.tsx` 에 둔다.

탭 아이콘(`public/favicon.svg`)은 app.cvp.run 의 `favicon.svg` 에 이 라이브러리의 배지(파란색 바탕의 경계 상자)를
얹은 것이다. 배지의 색과 그림은 `cvp-*` 라이브러리마다 달라 데모를 여럿 열어도 탭에서 구분된다.

## 데모 샘플

샘플이 없으면 빈 화면이 "샘플로 해 보기" 카드를 보인다. 카드를 고르면 `public/samples/` 의 파일을 같은 출처에서
받아(`fetch`) `File` 로 만든 뒤 놓은 파일과 같은 길(`ingestFiles`)로 넣는다. 그래서 CSP 는 `connect-src 'self'` 로
충분하다. 받는 동안 카드가 돌고 다른 카드는 막히며, 받지 못하면 토스트로 알린다. 카드는 한 줄에 세 장씩 놓이고(좁은
화면에서는 세로로 쌓인다) 놓는 곳은 카드 세 장의 너비다. 원본 데이터셋에 라벨이 있으면 묶음에 라벨 파일(`.cvp.json`, CVP
매니페스트)이 함께 들어 있어, 놓은 CVP 처럼 같은 이름의 샘플에 붙는다. 사진의 라벨 파일은 labeling.cvp.run 의 공식
데이터셋 manifest 를 `scripts/official-cvp.mjs` 로 바꾼 것이다(클래스 번호를 이름으로 바꾸고 도형은 그대로 옮기며, 쓰는 클래스만
남긴다). 한 줄 JSON 이라 Prettier 는 `public/samples/` 를 보지 않는다(`.prettierignore`).

목록은 `demo/intake/samples.ts`(저장소마다 다르다)이고 여섯 묶음이라 카드가 두 줄이다. 첫 줄은 사진, 둘째 줄은
동영상이고 두 줄 모두 물체 상자 · 폴리곤 · 키포인트 순서다.

첫 줄은 COCO8(물체 상자 라벨 30개) · COCO8-seg(같은 사진, 물체 폴리곤 라벨 30개) · COCO8-pose(COCO 사람 키포인트 17점
라벨 21개)다. 사진은 8장씩이다. COCO8 과 COCO8-seg 는
같은 사진이고 COCO8-pose 는 그중 2장을 같이 써 파일은 14장이다. 받기(`demo/intake/demo-samples.ts`)와
카드(`demo/chrome/SamplePicker.tsx`)는 세 저장소에서 같은 파일이다. 파일은 labeling.cvp.run 의 공식
데이터셋(`public/official/`)에서 옮겼고, 저장소의 MIT 가 아니라 원본의 라이선스를 따른다(`public/samples/LICENSES.md`).
카드는 출처 링크를 함께 보인다. `demo/intake/samples.test.ts` 가 목록의 파일이 있고 크기 합이 맞는지 본다. 라이브러리
빌드는 `public/` 을 옮기지 않으므로(`copyPublicDir: false`) npm 패키지에는 들어가지 않는다.

### 동영상 샘플

둘째 줄은 Traffic(물가 도로를 줄지어 달리는 승용차, 물체 상자 트랙 6개) · Ponies-seg(풀을 뜯는 조랑말 어미와 망아지, 윤곽
폴리곤 트랙 2개) · Workout-pose(팔벌려뛰기를 하는 사람, COCO 사람 키포인트 17점 트랙 1개)다. 묶음마다 동영상 하나와 그
라벨 파일이 있다. 라벨은 트랙의 키프레임이라(`frame_index` · `track_id`) 카드의 라벨 수는 키프레임 수다.

동영상은 Wikimedia Commons 의 실사 영상(CC0 · CC BY)에서 6초를 잘라 낸 것이고, 저장소의 MIT 가 아니라 원본의
라이선스를 따른다(`public/samples/LICENSES.md` 에 제목 · 저작자 · 바꾼 것을 적는다). 실사 영상이라 라벨은 사람이 그린
정답이 아니라 모델의 예측이다. 결과 파일을 커밋하며, 만드는 일은 둘로 나뉜다.

1. `./node scripts/video-samples.mjs <원본 폴더>` 가 원본에서 동영상과 카드 그림을 잘라 낸다(ffmpeg 가 필요하다). 원본의
   주소 · 시작 시각 · 남기는 영역은 스크립트에 있다
2. `uv run scripts/video-labels.py` 가 그 동영상에 모델을 돌려 라벨 파일을 만든다(uv 가 Python 패키지를 따로 받는다. GPU
   가 없으면 느리다). 모델은 임시 폴더에 받고 저장소에 넣지 않는다

다시 만들면 `samples.ts` 의 `bytes` · `labels` 와 E2E(`e2e-tests/2d.spec.ts`)의 라벨 · 트랙 수를 스크립트가 적는 값에
맞춘다(ffmpeg · 모델 · GPU 가 다르면 값이 달라진다). `demo/intake/video-samples.test.ts` 가 줄의 순서와 트랙의 꼴을 본다.

| 항목     | 값                                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------------ |
| 화면     | 640 × 360, 30 fps, 6초(프레임 0 … 179)                                                                 |
| 코덱     | H.264(High, `yuv420p`, B 프레임 없음, 1초마다 키 프레임). 소리는 없다                                  |
| 상자     | YOLO11x 검출 + BoT-SORT 추적. 승용차 · 버스 · 트럭을 남기고, 신뢰도가 낮은 트랙(잘못 잡은 것)은 버린다 |
| 폴리곤   | 첫 프레임의 검출 상자를 SAM 2.1 에 주어 마스크를 잇고, 그 윤곽에 꼭짓점을 고른 간격으로 놓는다         |
| 키포인트 | YOLO11x-pose 의 COCO 17점. 가장 큰 사람 하나만 남긴다                                                  |
| 키프레임 | 사이를 선형으로 이은 도형이 프레임마다의 예측에서 1 px(폴리곤은 윤곽에서 2 px) 안이 되도록 고른다      |

편집기에서 라벨이 그림과 맞도록 세 가지를 맞췄다.

- 편집기는 동영상을 30 fps 로 읽는다. 그래서 원본의 프레임을 하나씩 30 fps 로 놓았다. 60 fps 인 Traffic 의 원본은 한
  프레임씩 걸러 속도를 지켰고, 25 fps 인 Ponies-seg 의 원본은 1.2배 빨라진다
- 편집기는 키프레임 사이를 선형으로 잇는다. 프레임마다의 예측을 그대로 싣지 않고, 이어도 벗어나지 않는 키프레임만
  남겼다. 차가 고르게 움직이는 Traffic 은 키프레임이 드물고, 동작이 빠른 Workout-pose 와 카메라를 손으로 든 Ponies-seg
  는 촘촘하다. 폴리곤은 꼭짓점 수가 달라지면 잇지 못하므로 트랙 안에서 꼭짓점 수를 같게 했다
- 편집기는 프레임 i 를 i/30 초로 찾아간다. 브라우저가 이 시각을 마이크로초로 자르면 프레임의 시작보다 앞서 앞
  프레임이 보인다(i 가 3 으로 나눠 2 가 남을 때). 그래서 프레임 i 를 i/30 초보다 2 ms 먼저 시작하게 하고, 길이가
  6초보다 짧아지지 않도록 마지막 프레임을 한 번 더 넣었다(편집기의 프레임 수는 길이 × 30 을 내린 값이다). 놓은
  동영상에는 이 보정이 없어, 30 fps 동영상은 세 프레임에 한 번 앞 프레임이 보일 수 있다

## host 포트 구현

| 항목                                                                       | 데모의 값                                                                         |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `useWritable` · `useCurrentUserId`                                         | 늘 쓰기 가능 · `'local'`                                                          |
| `useKeypointPresets`                                                       | 내장 프리셋(모듈 상수)                                                            |
| `useSampleThumbnailUrl`                                                    | 이미지면 원본의 `blob:` 주소(더할 때 만들고 모두 지울 때 돌려준다). 동영상은 없다 |
| `useUploadSampleOverlay` · `usePrefetchNeighbor` · `useRefreshAnnotations` | 아무것도 하지 않는다                                                              |
| `getSampleContent`                                                         | 놓은 `File` 을 그대로 준다                                                        |
| `useCreateClass` · `useUpdateClass`                                        | 이름이 비었거나 겹치면 번역된 문구로 던진다(편집기가 토스트로 띄운다)             |
| `issues` · `tags` · `sampleStatus`                                         | 주지 않는다. 편집기가 해당 화면을 감춘다                                          |

## CVP

`build.ts` 는 labeling.cvp.run 의 CVP 내보내기와 같은 꼴에 어노테이션의 `track_id` 와 클래스의 `hotkey` 를 더한다.
클래스의 `settings` 에는 키포인트 뼈대가 있다. `parse.ts` 는 이 칸들을 읽고 모르는 칸은 무시한다. 클래스는 이름으로
맞추고, 없으면 힌트(색 · 도형 · 설정 · 단축키)로 만든다. 단축키가 `null` 이면 단축키 없는 클래스로, 칸이
없으면(labeling 의 CVP) 빈 단축키를 준다.

## 경계

| 자리         | 가져올 수 있는 것                                                          |
| ------------ | -------------------------------------------------------------------------- |
| `src/`       | `@/…`(자기 `src/`)와 npm 패키지                                            |
| `demo/`      | `~/…`(자기 `demo/`) · `@cvprun/labeling-2d` 와 그 공개 진입점 · npm 패키지 |
| `e2e-tests/` | Playwright 와 Node 내장 모듈                                               |

ESLint `no-restricted-imports` 가 편집 중에 알리고, `src/boundary.test.ts` 가 동적 `import()` · `new URL()` ·
`vi.mock()` 의 경로까지 본다. 데모는 패키지 이름으로만 라이브러리를 가져오므로 공개 진입점에 없는 것은 쓰지
못한다. 개발 · 빌드에서는 `scripts/package-info.mjs` 의 별칭이 패키지 이름을 `src/` 로 잇는다.

## 덩어리

첫 화면(빈 화면 · 샘플 목록)은 React 와 데모 코드만 받는다. 편집기 화면 · Konva · dnd-kit 은 처음 샘플을 열 때
받는다. 그래서 첫 화면이 읽는 모듈(`demo/i18n/` 등)은 라이브러리를 가져오지 않는다. 라이브러리 진입점을 하나라도
가져오면 부수 효과가 있는 Konva 까지 첫 화면에 실린다. 덩어리 나누기는 `package.json` 의 `config.demoChunks` 에
둔다(`vite.config.ts` 는 세 저장소에서 같은 파일이고 `scripts/package-info.mjs` 가 이 값을 `codeSplitting.groups` 로
바꾼다). React 를 먼저 떼어 내고(그러지 않으면 Konva 그룹이 React 를 끌어간다) Konva(`konva` · `react-konva` ·
`react-reconciler` · `its-fine`) · dnd-kit 을 따로 둔다. 가장 큰 덩어리는 편집기 화면(~445 kB)이라 조각 한도는 Vite
기본 500 그대로다.

## 부수 효과

루트 `package.json` 의 `"sideEffects": ["**/*.css"]` 는 라이브러리 소비자를 위한 값이다. 데모 파일까지
부수 효과가 없다고 읽히면 데모 빌드가 비어 버리므로 `demo/package.json` 이 `"sideEffects": true` 로 덮는다.

## 헤더

`public/_headers` 가 Cloudflare Pages 의 응답 헤더(CSP 등)다. `./dev` 는 이 파일을 쓰지 않으므로 E2E 는
`npm run preview`(`wrangler pages dev dist`)로 띄운 결과를 본다.
