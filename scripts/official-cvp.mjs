/**
 * labeling.cvp.run 의 공식 데이터셋 manifest(`public/official/<slug>/manifest.json`)를 데모가 읽는 CVP
 * 매니페스트로 바꾼다. 데모 샘플(`public/samples/`)의 라벨 파일을 만들 때 쓴다.
 *
 *   ./node scripts/official-cvp.mjs <manifest.json> <출력.cvp.json>
 *
 * manifest 의 어노테이션은 클래스를 번호(`class`)로 가리킨다. CVP 는 이름(`class_name`)으로 가리키므로 바꾸고,
 * 도형은 그대로 옮긴다(labeling 의 공식 가져오기도 도형을 그대로 넣는다). 클래스는 어노테이션이 쓰는 것만
 * manifest 의 순서대로 남기고, 단축키는 주지 않는다(`hotkey` 칸 없음 → 데모가 빈 단축키를 준다).
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {argv, exit, stdout} from 'node:process';

const [input, output] = argv.slice(2);
if (!input || !output) {
  stdout.write(
    '사용법: ./node scripts/official-cvp.mjs <manifest.json> <출력.cvp.json>\n'
  );
  exit(1);
}

const manifest = JSON.parse(readFileSync(input, 'utf8'));
const used = new Set(manifest.samples.flatMap(s => s.annotations.map(a => a.class)));
const classes = manifest.classes
  .filter((_, index) => used.has(index))
  .map(({name, color, geometry_type, settings}) => ({
    name,
    color,
    geometry_type,
    settings,
  }));
const annotations = manifest.samples.flatMap(sample =>
  sample.annotations.map(a => ({
    sample_name: sample.name,
    class_name: manifest.classes[a.class].name,
    geometry_type: a.geometry_type,
    geometry: a.geometry,
  }))
);

writeFileSync(
  output,
  `${JSON.stringify({
    version: 1,
    source: `labeling.cvp.run official dataset "${manifest.slug}"`,
    classes,
    samples: manifest.samples.map(s => ({name: s.name})),
    annotations,
  })}\n`
);
stdout.write(`${output}: 클래스 ${classes.length}개 · 라벨 ${annotations.length}개\n`);
