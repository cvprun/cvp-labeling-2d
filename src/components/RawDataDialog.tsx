import {memo, useMemo, useState} from 'react';

import {Download} from 'lucide-react';

import {JsonHighlight} from '@/components/JsonHighlight';
import {Button} from '@/ui/button';
import CopyButton from '@/ui/copy-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {Tabs, TabsList, TabsTrigger} from '@/ui/tabs';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {
  buildFormatPreview,
  previewFormatsFor,
  type PreviewFormat,
} from '@/lib/annotation-formats';
import type {ReplaceAnnotationsItem} from '@/types/annotation';
import type {ClassDef, Sample} from '@/types/dataset';

const FORMAT_LABELS: Record<PreviewFormat, string> = {
  cvp: 'CVP',
  cvat: 'CVAT Video',
  mot: 'MOT',
  coco: 'COCO',
  voc: 'Pascal VOC',
  yolo: 'YOLO',
  labelme: 'LabelMe',
};

interface RawDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sample: Pick<Sample, 'name' | 'sample_type' | 'dataset_id' | 'width' | 'height'>;
  classes: Pick<ClassDef, 'id' | 'name' | 'color' | 'geometry_type'>[];
  /** Snapshot of the items that would be saved, taken when the popover opened. */
  items: ReplaceAnnotationsItem[];
}

/**
 * Read-only popover showing the current sample's annotations converted to the
 * data that would be saved/exported. Images preview the 2D formats (CVP, COCO,
 * Pascal VOC, YOLO, LabelMe); video samples preview the track-aware formats
 * (CVP, CVAT for video, MOTChallenge) instead. Offers per-format copy and
 * download.
 */
function RawDataDialog({
  open,
  onOpenChange,
  sample,
  classes,
  items,
}: RawDataDialogProps) {
  const {t} = useEditorI18n();
  const [format, setFormat] = useState<PreviewFormat>('cvp');

  // 2D-only formats (COCO, VOC, …) are hidden for non-image modalities; clamp
  // the sticky selection in case the available set shrank since last open.
  const formats = previewFormatsFor(sample.sample_type);
  const activeFormat = formats.includes(format) ? format : 'cvp';

  const preview = useMemo(
    () => buildFormatPreview(activeFormat, sample, classes, items),
    [activeFormat, sample, classes, items]
  );

  const handleDownload = () => {
    const type = preview.lang === 'xml' ? 'application/xml' : 'text/plain';
    const blob = new Blob([preview.content], {type});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = preview.downloadName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t('annotate.rawData.title')}</DialogTitle>
          <DialogDescription>{t('annotate.rawData.description')}</DialogDescription>
        </DialogHeader>
        <Tabs
          value={activeFormat}
          onValueChange={v => setFormat(v as PreviewFormat)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList>
              {formats.map(f => (
                <TabsTrigger key={f} value={f}>
                  {FORMAT_LABELS[f]}
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="flex items-center gap-2">
              <CopyButton
                value={preview.content}
                variant="outline"
                text={t('common.copy')}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownload}
              >
                <Download className="mr-1 h-3.5 w-3.5" />
                {t('annotate.rawData.download')}
              </Button>
            </div>
          </div>
          <div className="mt-2 min-h-0 flex-1 overflow-auto rounded-md border bg-muted/30">
            {preview.lang === 'json' ? (
              <JsonHighlight json={preview.content} className="p-3" />
            ) : (
              <pre className="whitespace-pre p-3 font-mono text-[11px] leading-relaxed">
                <code>{preview.content}</code>
              </pre>
            )}
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

export default memo(RawDataDialog);
