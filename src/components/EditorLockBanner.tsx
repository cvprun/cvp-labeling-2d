import {Loader2, Lock} from 'lucide-react';

import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {DatasetLockReason} from '@/types/annotation';
import {cn} from '@/ui/cn';

interface EditorLockBannerProps {
  reason: DatasetLockReason | null;
}

/**
 * 편집기 위의 얇은 안내 띠. 잠긴 데이터셋은 저장이 막히므로(423) 편집기를 연 순간부터 알린다. 편집기에는
 * 읽기 전용 모드가 없어 그리기 도구는 그대로 쓸 수 있다(docs/plans/public-datasets-roadmap.md Phase 2 함정).
 */
export default function EditorLockBanner({reason}: EditorLockBannerProps) {
  const {t} = useEditorI18n();
  if (!reason) {
    return null;
  }
  const importing = reason === 'importing';
  const Icon = importing ? Loader2 : Lock;
  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b bg-muted px-3 py-1.5 text-xs text-muted-foreground"
      data-testid="editor-lock-banner"
    >
      <Icon
        className={cn('size-3.5 shrink-0', importing && 'animate-spin')}
        aria-hidden="true"
      />
      <span>
        {t(importing ? 'datasetLock.editorImporting' : 'datasetLock.editorLocked')}
      </span>
    </div>
  );
}
