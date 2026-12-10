# cvp-labeling-2d

[한국어](README.ko.md)

An image and video labeling editor for React, published as
[`@cvprun/labeling-2d`](https://www.npmjs.com/package/@cvprun/labeling-2d), and a server-less demo
app built on it. Drop images or videos into the demo and label them with boxes, rotated boxes,
ellipses, polygons, polylines, points, keypoint skeletons and brush masks, in your browser. Files
never leave your device.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48912
```

- **Files**: images (PNG, JPEG, WebP, BMP, GIF) and videos (MP4, WebM, MOV). Drop them anywhere in
  the window (folders too) or use **Add files**. Each file becomes a sample named after the file.
- **Samples**: with nothing loaded, pick a bundled sample to start right away: photos (COCO8,
  COCO8-seg and COCO8-pose) or 6-second videos (Traffic, Ponies-seg and Workout-pose). Each row covers
  boxes, polygons and keypoints, and the samples open with their labels (model-predicted tracks in the
  videos).
- **Classes**: pick a drawing tool; if no class can draw that shape yet, the editor asks you to create
  one. Keypoint classes take their skeleton from built-in presets (COCO, MPII, MediaPipe Hands, …).
  The **Classes** tab edits them; keys 1–9 pick a class.
- **Video**: the timeline steps through frames (←/→, Home/End, Space to play). Press `I` on a selected
  object to add a keyframe; shapes are interpolated between keyframes of one track.
- **Memory only**: everything lives in the tab. Reloading or closing it loses the work, and the
  browser asks first while there is unexported work.
- **Export and resume**: **Export all** downloads `cvp.json` (the CVP format of
  [labeling.cvp.run](https://labeling.cvp.run), plus `track_id` and class hotkeys). Drop it again
  together with the source files to pick up where you left off. Samples are matched by file name.

The demo app hides features that need a server: issues and comments, tags and the sample status.

## Library

```sh
npm i @cvprun/labeling-2d react react-dom i18next react-i18next sonner
```

The editor reads and writes nothing by itself. You implement a **host port**, a module-level object
of hooks, and hand it to `EditorHostProvider`. See [docs/guides/host-port.md](docs/guides/host-port.md)
for every item; [`demo/host/host.ts`](demo/host/host.ts) is a complete in-memory example.

```tsx
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {Toaster} from 'sonner';

import {
  Editor2D,
  EditorHostProvider,
  editor2dI18n,
  type Editor2DHost,
} from '@cvprun/labeling-2d';
import '@cvprun/labeling-2d/style.css';

// 1. Register the editor strings (ko and en).
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {[editor2dI18n.ns]: editor2dI18n.resources.en},
    ko: {[editor2dI18n.ns]: editor2dI18n.resources.ko},
  },
});

// 2. Implement the host port once, as a module constant (see docs/guides/host-port.md).
const HOST: Editor2DHost = createMyHost();

// 3. Render the editor in a box with a height.
export function Labeling(props: {
  sampleId: string;
  datasetId: string;
  onOpenSample: (sampleId: string) => void;
  onBack: () => void;
}) {
  return (
    <div style={{height: '100vh', display: 'flex', flexDirection: 'column'}}>
      <EditorHostProvider host={HOST}>
        <Editor2D projectId="my-project" {...props} />
      </EditorHostProvider>
      <Toaster />
    </div>
  );
}
```

Issues, tags and the sample status are optional bundles of the host port: leave one out and the
editor hides its controls.

**CSS**, two ways:

- Without Tailwind: import the compiled `@cvprun/labeling-2d/style.css`.
- With Tailwind v4: import `@cvprun/labeling-2d/theme.css` from your own CSS and add
  `@source "../node_modules/@cvprun/labeling-2d/dist-lib";` so the editor's classes are generated
  once, together with yours.

Dark mode follows `<html class="dark">`. `@cvprun/labeling-2d/overlay` renders a sample's labels to
a PNG outside the editor.

## Repository layout

| Path           | What                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | The npm library. Built to `dist-lib/` by `npm run build:lib`                                                                                            |
| `demo/`        | The demo app. Built to `dist/` by `npm run build`                                                                                                       |
| `e2e-tests/`   | Playwright tests against the built demo app (`files/` holds the test files)                                                                             |
| `docs/guides/` | [Host port](docs/guides/host-port.md) · [Demo app](docs/guides/demo-app.md) · [Publishing](docs/guides/publishing.md) · [Origin](docs/guides/origin.md) |

## Scripts

| Script                  | What                                                                 |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Demo app dev server (port 48912)                                     |
| `npm run build`         | Type check and build the demo app to `dist/`                         |
| `npm run build:lib`     | Build the library to `dist-lib/` (ESM, type declarations, CSS)       |
| `npm run preview`       | Serve `dist/` with `wrangler pages dev` (same headers as production) |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run e2e`           | End-to-end tests (Playwright, Chromium) against `dist/`              |
| `npm run pack:check`    | Build the library and check the npm package                          |
| `npm run storybook:dev` | Storybook for the library components (port 6012)                     |
| `./check-all.sh`        | Everything above, in CI order                                        |

The `./node`, `./npm` and `./npx` wrappers install the pinned Node.js version (`.node-version`) into
the repository on first use.

## Deploying the demo app

The demo app is a static site. On Cloudflare Pages, connect this repository with the `React (Vite)`
preset:

| Setting                | Value           |
| ---------------------- | --------------- |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Node.js version        | `.node-version` |

Response headers (Content Security Policy and others) come from `public/_headers`.

## Publishing

Push a version tag (`0.1.0`, no `v`) that matches `version` in `package.json`; `.github/workflows/publish.yml` checks
everything and publishes to npm with Trusted Publishing. See
[docs/guides/publishing.md](docs/guides/publishing.md).

## License

[MIT](LICENSE). The sample data in `public/samples/` has its own licenses; see
[public/samples/LICENSES.md](public/samples/LICENSES.md).
