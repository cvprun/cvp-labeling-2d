import {FileUp} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {Button} from '~/ui/button';

/** 샘플이 없을 때의 화면: 놓는 곳 안내 · 받는 형식 · 메모리에만 있다는 알림. */
export default function EmptyState({onAddFiles}: {onAddFiles: () => void}) {
  const {t} = useTranslation();
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <div className="flex max-w-lg flex-col items-center gap-4 rounded-xl border-2 border-dashed p-10 text-center">
        <FileUp className="size-10 text-muted-foreground" aria-hidden />
        <p className="text-base font-medium">{t('empty.hint')}</p>
        <Button onClick={onAddFiles}>{t('topbar.addFiles')}</Button>
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>{t('empty.formats')}</li>
          <li>{t('empty.resume')}</li>
          <li>{t('empty.memory')}</li>
        </ul>
      </div>
    </div>
  );
}
