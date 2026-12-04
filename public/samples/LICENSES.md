# 데모 샘플 라이선스

이 폴더는 데모 앱의 "샘플로 해 보기" 가 받는 파일이다(`demo/intake/samples.ts`). 저장소의 MIT 라이선스가 아니라
아래 원본의 조건을 따른다. 파일은 [labeling.cvp.run](https://labeling.cvp.run) 의 공식 데이터셋과 같고, 이미지는
같은 해상도로 다시 압축했다. 미리보기 그림(`coco/thumbs/`)은 그 이미지를 줄인 것이다. 라벨 파일(`coco/*.cvp.json`)은 같은
데이터셋의 어노테이션(COCO8: 물체 상자, COCO8-seg: 물체 폴리곤, COCO8-pose: 사람 키포인트)을 `scripts/official-cvp.mjs` 로 CVP 로 바꾼 것이다.

## COCO8 · COCO8-seg · COCO8-pose (`coco/`)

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
