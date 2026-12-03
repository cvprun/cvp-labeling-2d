import {memo, useMemo, useState} from 'react';

import {Check, Plus, Search} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Button} from '@/ui/button';
import {Input} from '@/ui/input';
import {GEOMETRY_I18N_KEYS, GEOMETRY_ICONS} from '@/constants/datasetIcons';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {cn} from '@/ui/cn';
import type {ClassDef} from '@/types/dataset';

interface ClassesPanelProps {
  classes?: ClassDef[];
  activeClassId?: string | null;
  onActiveClassChange?: (classId: string) => void;
  /** Open the create-class dialog (header "+" button). */
  onCreateClass?: () => void;
  /** Open the edit-class dialog for a row (double-click). */
  onEditClass?: (cls: ClassDef) => void;
  /** classification class ids currently labeling this sample (checked rows). */
  labeledClassIds?: string[];
  /** Toggle a classification class's sample-level label. Classification classes
   *  draw no shape, so their rows label instead of arming a tool. */
  onToggleLabel?: (classId: string) => void;
}

function ClassesPanel({
  classes = [],
  activeClassId = null,
  onActiveClassChange,
  onCreateClass,
  onEditClass,
  labeledClassIds,
  onToggleLabel,
}: ClassesPanelProps) {
  const {t} = useEditorI18n();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      c =>
        c.name.toLowerCase().includes(q) ||
        c.geometry_type.toLowerCase().includes(q) ||
        (c.hotkey ?? '').toLowerCase().includes(q)
    );
  }, [classes, query]);

  const header = (
    <div className="flex items-center justify-between">
      <h3 className="text-sm font-semibold">{t('annotate.classes.title')}</h3>
      {onCreateClass && (
        <Hint label={t('annotate.classes.add')}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={onCreateClass}
            aria-label={t('annotate.classes.add')}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </Hint>
      )}
    </div>
  );

  if (classes.length === 0) {
    return (
      <div className="flex flex-col gap-2 p-3">
        {header}
        <p className="text-xs text-muted-foreground">{t('annotate.classes.empty')}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 p-3">
      {header}
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={t('annotate.classes.search')}
          className="h-8 pl-8 text-xs"
        />
      </div>
      {filtered.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          {t('annotate.classes.noResults')}
        </p>
      ) : (
        <ul className="flex flex-col gap-1" role="list">
          {filtered.map(cls => {
            // A classification class carries no shape: its row toggles a
            // sample-level label rather than arming a draw tool, so "labeled"
            // — not "active class" — is what the row highlights.
            const isLabelToggle =
              !!onToggleLabel && cls.geometry_type === 'classification';
            const isLabeled = labeledClassIds?.includes(cls.id) ?? false;
            const isActive = isLabelToggle ? isLabeled : cls.id === activeClassId;
            const GeomIcon = GEOMETRY_ICONS[cls.geometry_type];
            return (
              <li key={cls.id} className="flex items-center gap-1">
                <button
                  type="button"
                  className={cn(
                    'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded border px-2 py-1.5 text-left text-xs hover:bg-accent/50',
                    isActive && 'border-primary bg-accent'
                  )}
                  onClick={() =>
                    isLabelToggle
                      ? onToggleLabel(cls.id)
                      : onActiveClassChange?.(cls.id)
                  }
                  onDoubleClick={() => onEditClass?.(cls)}
                  aria-pressed={isActive}
                  title={
                    isLabelToggle
                      ? t('annotate.classes.labelHint')
                      : onEditClass
                        ? t('annotate.classes.editHint')
                        : undefined
                  }
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded"
                    style={{backgroundColor: cls.color}}
                    role="presentation"
                  />
                  <GeomIcon
                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                    aria-label={t(GEOMETRY_I18N_KEYS[cls.geometry_type])}
                  />
                  <span className="flex-1 truncate">{cls.name}</span>
                  {isLabelToggle && isLabeled && (
                    <Check
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-label={t('annotate.classes.labeled')}
                    />
                  )}
                  {cls.hotkey && (
                    <kbd className="shrink-0 rounded border bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {cls.hotkey}
                    </kbd>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default memo(ClassesPanel);
