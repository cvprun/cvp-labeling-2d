import {useEffect, useRef, useState} from 'react';

import {Button} from '@/ui/button';
import {ISSUE_BODY_MAX} from '@/constants/datasets';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {submitOnModEnter} from '@/lib/submit-on-enter';

interface CommentComposerProps {
  isSubmitting: boolean;
  onSubmit: (body: string) => void;
  onCancel: () => void;
}

/** Inline composer for a freshly dropped pin.
 *  Self-contained state keyed by the draft so each new pin starts empty; focus
 *  is a ref call, not a setState. */
export default function CommentComposer({
  isSubmitting,
  onSubmit,
  onCancel,
}: CommentComposerProps) {
  const {t} = useEditorI18n();
  const [body, setBody] = useState('');
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => ref.current?.focus());
    return () => cancelAnimationFrame(id);
  }, []);

  const submit = () => {
    const trimmed = body.trim();
    if (trimmed.length > 0) onSubmit(trimmed);
  };

  return (
    <>
      <div className="mb-1 text-xs font-semibold">{t('annotate.issues.newTitle')}</div>
      <textarea
        ref={ref}
        value={body}
        onChange={e => setBody(e.target.value)}
        onKeyDown={event => {
          submitOnModEnter(event, submit);
          if (event.key === 'Escape') {
            event.preventDefault();
            onCancel();
          }
        }}
        rows={3}
        maxLength={ISSUE_BODY_MAX}
        placeholder={t('annotate.issues.newPlaceholder')}
        className="w-full resize-none rounded border bg-background px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-primary"
      />
      <div className="mt-1.5 flex justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          onClick={onCancel}
        >
          {t('annotate.issues.cancel')}
        </Button>
        <Button
          type="button"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={isSubmitting || body.trim().length === 0}
          onClick={submit}
        >
          {t('annotate.issues.create')}
        </Button>
      </div>
    </>
  );
}
