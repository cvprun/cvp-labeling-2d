# 데모 샘플 라이선스

이 폴더는 데모 앱의 "샘플로 해 보기" 가 받는 파일이다(`demo/intake/samples.ts`). 저장소의 MIT 라이선스가 아니라
아래 묶음마다의 조건을 따른다.

## COCO8 · COCO8-seg · COCO8-pose (`coco/`)

파일은 [labeling.cvp.run](https://labeling.cvp.run) 의 공식 데이터셋과 같고, 이미지는 같은 해상도로 다시 압축했다.
미리보기 그림(`coco/thumbs/`)은 그 이미지를 줄인 것이다. 라벨 파일(`coco/*.cvp.json`)은 같은 데이터셋의
어노테이션(COCO8: 물체 상자, COCO8-seg: 물체 폴리곤, COCO8-pose: 사람 키포인트)을 `scripts/official-cvp.mjs` 로 CVP 로
바꾼 것이다.

- 라이선스: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 출처 표기: COCO 2017 images (c) their respective Flickr owners; annotations CC BY 4.0 (COCO Consortium). Subset
  packaged by Ultralytics.
- 출처: <https://docs.ultralytics.com/datasets/detect/coco8/> ·
  <https://docs.ultralytics.com/datasets/segment/coco8-seg/> · <https://docs.ultralytics.com/datasets/pose/coco8-pose/>
- 원본 파일: <https://github.com/ultralytics/assets/releases/download/v0.0.0/coco8.zip> ·
  <https://github.com/ultralytics/assets/releases/download/v0.0.0/coco8-seg.zip> ·
  <https://github.com/ultralytics/assets/releases/download/v0.0.0/coco8-pose.zip>
- 이미지의 저작권은 Flickr 의 각 소유자에게 있고, 사용은 [Flickr 이용 약관](https://www.flickr.com/creativecommons/)과
  [COCO 이용 약관](https://cocodataset.org/#termsofuse)을 따른다

## Traffic · Ponies-seg · Workout-pose (`video/`)

동영상(`video/*.mp4`)과 미리보기 그림(`video/thumbs/`)은 [Wikimedia Commons](https://commons.wikimedia.org) 의 실사
영상을 `scripts/video-samples.mjs` 로 고친 것이다. 원본에서 6초(180 프레임)를 잘라 640 × 360 으로 줄이고 H.264 로 다시
압축했으며 소리를 뺐다. 미리보기 그림은 그 가운데 한 프레임이다. 저작자는 이 저장소나 이 쓰임을 보증하지 않는다.

### Traffic

- 원본: [Temporary traffic signal at Colonel By Drive](https://commons.wikimedia.org/wiki/File:Temporary_traffic_signal_at_Colonel_By_Drive.webm)
- 저작자: Wikimedia Commons 사용자 137a(직접 찍은 것)
- 라이선스: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 바꾼 것: 3.5초부터 잘랐고, 1920 × 1080 화면에서 위쪽의 1600 × 900 영역만 남겼다. 60 fps 인 프레임을 하나씩 걸러
  30 fps 로 놓았다

### Ponies-seg

- 원본: [Dartmoor ponies (Equus ferus caballus)](<https://commons.wikimedia.org/wiki/File:Dartmoor_ponies_(Equus_ferus_caballus).webm>)
- 저작자: Miles Wolstenholme
- 라이선스: [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
- 원본의 출처: <https://www.flickr.com/photos/miles-wolstenholme-uk/25843398892/>
- 바꾼 것: 처음부터 잘랐고, 25 fps 인 프레임을 30 fps 로 놓았다(1.2배 빠르다)

### Workout-pose

- 원본: [Jumping Jacks](https://commons.wikimedia.org/wiki/File:Jumping_Jacks-GcfADxQr0kI.webm)
- 저작자: Paul Sandburg Fitness
- 라이선스: [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)(YouTube 의 "크리에이티브 커먼즈 저작자 표시" 표기다.
  Commons 의 라이선스 검토는 2026-12 에 아직 끝나지 않았다)
- 원본의 출처: YouTube `GcfADxQr0kI`
- 바꾼 것: 6초부터 잘랐다. 미리보기 그림은 윗몸만 남겼다
- 알아볼 수 있는 사람이 나온다. 저작권 라이선스와 따로 초상권이 있을 수 있으니, 이 동영상을 다른 데에 쓸 때는 그 사람이
  보증하거나 관련된 것처럼 보이지 않게 한다

### 라벨

라벨 파일(`video/*.cvp.json`)은 원본에 없던 것이다. 이 저장소의 `scripts/video-labels.py` 가 위 동영상에 모델(YOLO11 ·
SAM 2.1)을 돌려 만든 예측이고(Traffic: 물체 상자, Ponies-seg: 윤곽 폴리곤, Workout-pose: 사람 키포인트), 사람이 그린
정답이 아니다. 저장소의 MIT 라이선스를 따른다.
