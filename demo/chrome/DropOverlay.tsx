import {FileUp} from 'lucide-react';
import {useTranslation} from 'react-i18next';

/** 파일을 끌고 있는 동안 화면 전체를 덮는 안내. 포인터를 가로채지 않는다. */
export default function DropOverlay() {
  const {t} = useTranslation();
  return (
    <div
      data-testid="drop-overlay"
      className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-background/80"
    >
      <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-primary px-12 py-10">
        <FileUp className="size-10 text-primary" aria-hidden />
        <p className="text-lg font-medium">{t('drop.overlay')}</p>
      </div>
    </div>
  );
}
