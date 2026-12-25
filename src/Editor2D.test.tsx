import {act, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import type {Editor2DHost} from '@/host/host';
import {createFakeHost, renderWithHost} from '@/host/testing';
import Editor2D from '@/Editor2D';
import {useAnnotationEditor} from '@/store/annotation-editor';
import type {ReplaceAnnotationsItem} from '@/types/annotation';
import type {AnnotationRow, ClassDef, Sample} from '@/types/dataset';

global.URL.createObjectURL = vi.fn(() => 'blob:mock');
global.URL.revokeObjectURL = vi.fn();

vi.mock('@/i18n/useEditorI18n', () => ({
  useEditorI18n: () => ({
    t: (key: string) => key,
    changeLanguage: vi.fn(),
    getCurrentLanguage: () => 'en',
  }),
}));

vi.mock('react-konva', () => ({
  Stage: ({children}: {children: React.ReactNode}) => <div>{children}</div>,
  Layer: ({children}: {children: React.ReactNode}) => <div>{children}</div>,
  Rect: () => null,
  Line: () => null,
  Circle: () => null,
  Image: () => null,
  Transformer: () => null,
}));

const SAMPLE = {
  id: 'sample-1',
  dataset_id: 'dataset-1',
  name: 'frame.jpg',
  sample_type: 'image',
  width: 640,
  height: 480,
} as Sample;
// 가짜 host 의 데이터는 렌더마다 같은 객체여야 한다(새 배열이면 그 값에 걸린 effect 가 되풀이된다).
const SAMPLE_QUERY = {data: SAMPLE, isLoading: false};

const h = {
  classes: {data: [] as ClassDef[], isLoading: false},
  writable: {writable: true, lockReason: null} as ReturnType<
    Editor2DHost['useWritable']
  >,
  openSample: vi.fn(),
  back: vi.fn(),
  openPresets: vi.fn(),
};

const HOST = createFakeHost({
  useSample: () => SAMPLE_QUERY,
  useClasses: () => h.classes,
  useWritable: () => h.writable,
});

const VIDEO_SAMPLE = {
  ...SAMPLE,
  name: 'clip.mp4',
  sample_type: 'video',
  frame_count: 90,
  metadata: {fps: 30},
} as Sample;
const VIDEO_HOST = createFakeHost({
  useSample: () => ({data: VIDEO_SAMPLE, isLoading: false}),
  useClasses: () => h.classes,
  useWritable: () => h.writable,
});

function renderEditor(props: {datasetId?: string; host?: Editor2DHost} = {}) {
  return renderWithHost(
    <Editor2D
      sampleId="sample-1"
      datasetId={props.datasetId ?? 'dataset-1'}
      projectId="proj-1"
      onOpenSample={h.openSample}
      onBack={h.back}
      onOpenKeypointPresets={h.openPresets}
    />,
    props.host ?? HOST
  );
}

async function renderReady() {
  renderEditor();
  await waitFor(() => expect(screen.getByTestId('annotate-root')).toBeInTheDocument());
}

function makeClass(over: Partial<ClassDef> & Pick<ClassDef, 'id' | 'name'>): ClassDef {
  return {
    dataset_id: 'dataset-1',
    color: '#22c55e',
    geometry_type: 'classification',
    hotkey: null,
    settings: {},
    sort_order: 0,
    created_at: '',
    updated_at: '',
    ...over,
  };
}

function labelAnnotations() {
  return useAnnotationEditor
    .getState()
    .annotations.filter(a => a.geometryType === 'classification');
}

describe('Editor2D', () => {
  beforeEach(() => {
    h.classes = {data: [], isLoading: false};
    h.writable = {writable: true, lockReason: null};
    useAnnotationEditor.getState().resetEditor();
  });

  it('잠긴 데이터셋이면 편집기 위에 저장할 수 없다는 띠를 보인다', async () => {
    h.writable = {writable: false, lockReason: 'manual'};
    renderEditor();
    await waitFor(() => {
      expect(screen.getByTestId('editor-lock-banner')).toHaveTextContent(
        'datasetLock.editorLocked'
      );
    });
  });

  it('이미지 샘플에는 시간줄이 없다', async () => {
    await renderReady();
    expect(screen.queryByTestId('timeline-lane')).not.toBeInTheDocument();
  });

  it('동영상 샘플은 시간줄을 보인다', async () => {
    renderEditor({host: VIDEO_HOST});
    expect(await screen.findByTestId('timeline-lane')).toBeInTheDocument();
    expect(useAnnotationEditor.getState()).toMatchObject({
      sampleType: 'video',
      totalFrames: 90,
      fps: 30,
    });
  });

  it('2D 가 그리지 않는 지오메트리의 행은 저장할 때 받은 그대로 돌려보낸다', async () => {
    const row = (over: Partial<AnnotationRow>): AnnotationRow => ({
      id: 'row',
      sample_id: 'sample-1',
      class_id: 'class-1',
      geometry_type: 'classification',
      geometry: {},
      frame_index: null,
      track_id: null,
      is_locked: false,
      is_hidden: false,
      sort_order: 0,
      created_by: null,
      created_at: '',
      updated_at: '',
      ...over,
    });
    const cuboid = row({
      id: 'row-cuboid',
      class_id: 'class-box',
      geometry_type: 'cuboid',
      geometry: {position: [1, 2, 3], dimensions: [4, 5, 6], rotation: [0, 0, 0.5]},
      is_locked: true,
    });
    const rows = {data: [row({id: 'row-label'}), cuboid], isLoading: false};
    const replace = vi.fn((vars: {sampleId: string; items: ReplaceAnnotationsItem[]}) =>
      Promise.resolve(vars.items.map((_, i) => row({id: `saved-${i}`})))
    );
    const host = createFakeHost({
      useSample: () => SAMPLE_QUERY,
      useClasses: () => h.classes,
      useWritable: () => h.writable,
      useAnnotations: () => rows,
      useReplaceAnnotations: () => ({
        mutate: () => {},
        mutateAsync: replace,
        isPending: false,
      }),
    });
    renderEditor({host});
    // 고칠 수 있는 행만 스토어에 들어간다.
    await waitFor(() =>
      expect(useAnnotationEditor.getState().annotations.map(a => a.id)).toEqual([
        'row-label',
      ])
    );

    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    expect(replace.mock.calls[0][0].items).toEqual([
      expect.objectContaining({classId: 'class-1', geometryType: 'classification'}),
      {
        classId: 'class-box',
        geometryType: 'cuboid',
        geometry: {position: [1, 2, 3], dimensions: [4, 5, 6], rotation: [0, 0, 0.5]},
        frameIndex: null,
        trackId: null,
        isLocked: true,
        isHidden: false,
      },
    ]);
  });

  it('draws nothing for a sample of another dataset (the app redirects first)', () => {
    const {container} = renderEditor({datasetId: 'dataset-other'});
    expect(container).toBeEmptyDOMElement();
  });

  describe('classification labels', () => {
    it('adds then removes a sample label as its class hotkey is pressed twice', async () => {
      h.classes.data = [makeClass({id: 'l1', name: 'cat', hotkey: '1'})];
      await renderReady();

      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: '1'}));
      });
      expect(labelAnnotations()).toHaveLength(1);
      expect(labelAnnotations()[0]).toMatchObject({
        classId: 'l1',
        geometryType: 'classification',
        geometry: {},
        frameIndex: null,
        trackId: null,
      });

      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: '1'}));
      });
      expect(labelAnnotations()).toHaveLength(0);
    });

    it('keeps several labels on one sample and leaves the active class alone', async () => {
      h.classes.data = [
        makeClass({id: 'l1', name: 'cat', hotkey: '1'}),
        makeClass({id: 'l2', name: 'dog', hotkey: '2', sort_order: 1}),
      ];
      await renderReady();
      const activeClassBefore = useAnnotationEditor.getState().activeClassId;
      const toolBefore = useAnnotationEditor.getState().activeTool;

      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: '1'}));
        window.dispatchEvent(new KeyboardEvent('keydown', {key: '2'}));
      });

      expect(
        labelAnnotations()
          .map(a => a.classId)
          .sort()
      ).toEqual(['l1', 'l2']);
      expect(useAnnotationEditor.getState().activeClassId).toBe(activeClassBefore);
      expect(useAnnotationEditor.getState().activeTool).toBe(toolBefore);
    });

    it('toggles the label from the Classes panel row', async () => {
      const user = userEvent.setup();
      h.classes.data = [makeClass({id: 'l1', name: 'cat'})];
      await renderReady();

      await user.click(screen.getByRole('tab', {name: 'annotate.tabs.classes'}));
      await user.click(await screen.findByText('cat'));
      expect(labelAnnotations()).toHaveLength(1);

      await user.click(screen.getByText('cat'));
      expect(labelAnnotations()).toHaveLength(0);
    });

    it('arms a draw tool for shape classes instead of labeling', async () => {
      h.classes.data = [
        makeClass({id: 's1', name: 'person', geometry_type: 'rectangle', hotkey: '1'}),
      ];
      await renderReady();

      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: '1'}));
      });

      expect(labelAnnotations()).toHaveLength(0);
      expect(useAnnotationEditor.getState().activeClassId).toBe('s1');
      expect(useAnnotationEditor.getState().activeTool).toBe('rectangle');
    });
  });

  it('샘플을 다시 읽어도 보던 프레임과 받은 원본을 그대로 둔다', async () => {
    // 첫 변경이 상태를 "진행 중" 으로 바꾸면 host 가 샘플을 다시 읽어 새 객체를 준다.
    const query = {current: {...VIDEO_SAMPLE, status: 'unlabeled'} as Sample};
    const getSampleContent = vi.fn(() => Promise.resolve(new Blob(['video'])));
    renderEditor({
      host: createFakeHost({
        useSample: () => ({data: query.current, isLoading: false}),
        useClasses: () => h.classes,
        useWritable: () => h.writable,
        getSampleContent,
      }),
    });
    await waitFor(() => expect(getSampleContent).toHaveBeenCalledTimes(1));
    act(() => useAnnotationEditor.getState().setCurrentFrame(45));

    query.current = {...VIDEO_SAMPLE, status: 'in_progress'} as Sample;
    act(() => {
      useAnnotationEditor.getState().addAnnotation({
        classId: 'class-1',
        geometryType: 'classification',
        geometry: {},
      });
    });
    await act(() => Promise.resolve());

    expect(useAnnotationEditor.getState().currentFrame).toBe(45);
    expect(getSampleContent).toHaveBeenCalledTimes(1);
  });

  describe('host feature bundles', () => {
    const UNLABELED_QUERY = {
      data: {...SAMPLE, status: 'unlabeled'} as Sample,
      isLoading: false,
    };
    const BASE = {
      useSample: () => UNLABELED_QUERY,
      useClasses: () => h.classes,
      useWritable: () => h.writable,
    };

    async function renderWith(host: Editor2DHost) {
      const view = renderEditor({host});
      await waitFor(() =>
        expect(screen.getByTestId('annotate-root')).toBeInTheDocument()
      );
      return view;
    }

    function pressLabelHotkey() {
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: '1'}));
      });
    }

    it('shows the issue tab, comment tool and comment toggle with the issues bundle', async () => {
      const user = userEvent.setup();
      await renderWith(createFakeHost(BASE));
      expect(
        screen.getByRole('tab', {name: 'annotate.tabs.issues'})
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', {name: 'annotate.tools.comment (C)'})
      ).toBeInTheDocument();
      await user.click(screen.getByRole('tab', {name: 'annotate.tabs.settings'}));
      expect(screen.getByText('annotate.display.comments')).toBeInTheDocument();
    });

    it('hides every issue control without the issues bundle', async () => {
      const user = userEvent.setup();
      await renderWith(createFakeHost({...BASE, issues: undefined}));
      expect(
        screen.queryByRole('tab', {name: 'annotate.tabs.issues'})
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', {name: 'annotate.tools.comment (C)'})
      ).not.toBeInTheDocument();
      // C 는 코멘트 도구를 고르지 않는다.
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: 'c'}));
      });
      expect(useAnnotationEditor.getState().activeTool).not.toBe('comment');
      await user.click(screen.getByRole('tab', {name: 'annotate.tabs.settings'}));
      expect(screen.queryByText('annotate.display.comments')).not.toBeInTheDocument();
    });

    it('hides the tag tab without the tags bundle', async () => {
      const view = await renderWith(createFakeHost(BASE));
      expect(screen.getByRole('tab', {name: 'annotate.tabs.tags'})).toBeInTheDocument();
      view.unmount();

      await renderWith(createFakeHost({...BASE, tags: undefined}));
      expect(
        screen.queryByRole('tab', {name: 'annotate.tabs.tags'})
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('tab', {name: 'annotate.tabs.objects'})
      ).toBeInTheDocument();
    });

    it('shows the status buttons and marks the first edit in progress with the bundle', async () => {
      h.classes.data = [makeClass({id: 'l1', name: 'cat', hotkey: '1'})];
      const mutate = vi.fn();
      await renderWith(
        createFakeHost({
          ...BASE,
          sampleStatus: {
            useUpdateSampleStatus: () => ({
              mutate,
              mutateAsync: vi.fn(),
              isPending: false,
            }),
          },
        })
      );
      expect(
        screen.getByRole('radiogroup', {name: 'sampleGallery.tableStatus'})
      ).toBeInTheDocument();
      pressLabelHotkey();
      await waitFor(() => expect(mutate).toHaveBeenCalledWith({status: 'in_progress'}));
    });

    it('hides the status buttons and leaves the status alone without the bundle', async () => {
      h.classes.data = [makeClass({id: 'l1', name: 'cat', hotkey: '1'})];
      await renderWith(createFakeHost({...BASE, sampleStatus: undefined}));
      expect(
        screen.queryByRole('radiogroup', {name: 'sampleGallery.tableStatus'})
      ).not.toBeInTheDocument();
      pressLabelHotkey();
      expect(labelAnnotations()).toHaveLength(1);
    });

    it('labels and saves with every bundle missing', async () => {
      h.classes.data = [makeClass({id: 'l1', name: 'cat', hotkey: '1'})];
      const replace = vi.fn(
        (vars: {sampleId: string; items: ReplaceAnnotationsItem[]}) =>
          Promise.resolve(
            vars.items.map((item, i) => ({
              id: `saved-${i}`,
              sample_id: vars.sampleId,
              class_id: item.classId,
              geometry_type: item.geometryType,
              geometry: item.geometry,
              frame_index: null,
              track_id: null,
              is_locked: false,
              is_hidden: false,
              sort_order: i,
              created_by: null,
              created_at: '',
              updated_at: '',
            }))
          )
      );
      await renderWith(
        createFakeHost({
          ...BASE,
          issues: undefined,
          tags: undefined,
          sampleStatus: undefined,
          useReplaceAnnotations: () => ({
            mutate: () => {},
            mutateAsync: replace,
            isPending: false,
          }),
        })
      );
      pressLabelHotkey();
      await userEvent.keyboard('{Control>}s{/Control}');
      await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
      expect(replace.mock.calls[0][0]).toMatchObject({
        sampleId: 'sample-1',
        items: [
          expect.objectContaining({classId: 'l1', geometryType: 'classification'}),
        ],
      });
    });
  });
});
