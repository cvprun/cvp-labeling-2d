import {memo, useEffect, useMemo, useRef, useState, type ChangeEvent} from 'react';

import {
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  Tags as TagsIcon,
  X,
} from 'lucide-react';

import Hint from '@/ui/Hint';
import NumberInput from '@/ui/NumberInput';
import {Button} from '@/ui/button';
import {Input} from '@/ui/input';
import {Popover, PopoverContent, PopoverTrigger} from '@/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {TAG_VALUE_TYPE_ICONS} from '@/constants/datasetIcons';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import type {TagMeta} from '@/types/dataset';

/**
 * 태그 값 입력용 로컬 제어 컴포넌트.
 *
 * 값을 서버 상태로만 제어하면 키 입력마다 upsert → refetch 왕복이 끝나야 화면에
 * 반영되어 입력이 끊긴다. 로컬 state 로 즉시 피드백을 주고, 서버 커밋은 디바운스한다.
 *
 * 외부(refetch) 값은 동기화하지 않는다 — 자체 커밋의 refetch 는 방금 입력한 값을
 * 그대로 돌려주므로 덮어쓸 것이 없다. 다른 태그 행/샘플로 전환하면 호출부가 넘기는
 * `key={applied.id}` 로 리마운트되어 최신 값으로 다시 초기화된다.
 */
function TagValueInput({
  value,
  type,
  disabled,
  className,
  wrapperClassName,
  onCommit,
}: {
  value: string | null;
  type: 'string' | 'number';
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  onCommit: (value: string) => void;
}) {
  const [local, setLocal] = useState(value ?? '');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 언마운트 시 대기 중인 디바운스 타이머를 정리한다.
  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  const scheduleCommit = (next: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      onCommit(next);
    }, 400);
  };

  const shared = {
    value: local,
    disabled,
    className,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setLocal(e.target.value);
      scheduleCommit(e.target.value);
    },
    onBlur: () => {
      // 대기 중인 디바운스가 있을 때만 즉시 플러시한다(불필요한 upsert 방지).
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
        onCommit(local);
      }
    },
  };

  if (type === 'number') {
    return (
      <NumberInput {...shared} spinnerSize="xs" wrapperClassName={wrapperClassName} />
    );
  }
  return <Input {...shared} />;
}

export interface AppliedTag {
  id: string;
  tag_meta_id: string;
  value: string | null;
  frame_index?: number | null;
  frame_end?: number | null;
}

interface TagsPanelProps {
  title: string;
  tagMetas?: TagMeta[];
  appliedTags?: AppliedTag[];
  availableScope: 'sample' | 'annotation';
  onAdd?: (tagMetaId: string, value: string | null) => void;
  onRemove?: (appliedTagId: string) => void;
  onValueChange?: (appliedTagId: string, value: string | null) => void;
  onRangeChange?: (
    appliedTagId: string,
    frameIndex: number | null,
    frameEnd: number | null
  ) => void;
  disabled?: boolean;
  showFrameRange?: boolean;
  /** Open the create dialog for a brand-new tag definition (header button). */
  onCreateTagMeta?: () => void;
  /** Edit a tag definition by double-clicking its applied-tag row. */
  onEditTagMeta?: (meta: TagMeta) => void;
  /** Render the title as a fold toggle; collapsing hides the add controls and
   *  the tag list, leaving only the header bar. Fold state is kept internally. */
  collapsible?: boolean;
  /** Initial fold state when collapsible (defaults to open). */
  defaultOpen?: boolean;
}

function TagsPanel({
  title,
  tagMetas = [],
  appliedTags = [],
  availableScope,
  onAdd,
  onRemove,
  onValueChange,
  onRangeChange,
  disabled = false,
  showFrameRange = false,
  onCreateTagMeta,
  onEditTagMeta,
  collapsible = false,
  defaultOpen = true,
}: TagsPanelProps) {
  const {t} = useEditorI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = !collapsible || open;

  const applicable = tagMetas.filter(
    m => m.applicable_to === availableScope || m.applicable_to === 'both'
  );
  const appliedIds = new Set(appliedTags.map(tg => tg.tag_meta_id));
  const available = applicable.filter(m => !appliedIds.has(m.id));
  const filteredAvailable = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return available;
    return available.filter(m => m.name.toLowerCase().includes(q));
  }, [available, query]);

  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex items-center justify-between">
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            className="flex min-w-0 flex-1 items-center gap-1 text-left"
          >
            {open ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            )}
            <h3 className="truncate text-sm font-semibold">{title}</h3>
          </button>
        ) : (
          <h3 className="text-sm font-semibold">{title}</h3>
        )}
        <div className={`flex items-center gap-1 ${isOpen ? '' : 'hidden'}`}>
          {onCreateTagMeta && (
            <Hint label={t('annotate.tags.createMeta')}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                onClick={onCreateTagMeta}
                aria-label={t('annotate.tags.createMeta')}
              >
                <TagsIcon className="h-3.5 w-3.5" />
              </Button>
            </Hint>
          )}
          {!disabled && available.length > 0 && (
            <Popover onOpenChange={open => !open && setQuery('')}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  aria-label={t('annotate.tags.add')}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 p-1">
                <div className="relative p-1">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={t('annotate.tags.search')}
                    className="h-8 pl-8 text-xs"
                    autoFocus
                  />
                </div>
                {filteredAvailable.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-muted-foreground">
                    {t('annotate.tags.noResults')}
                  </p>
                ) : (
                  <ul role="list" className="max-h-56 overflow-auto">
                    {filteredAvailable.map(meta => {
                      const ValueIcon = TAG_VALUE_TYPE_ICONS[meta.value_type];
                      return (
                        <li key={meta.id}>
                          <button
                            type="button"
                            onClick={() =>
                              onAdd?.(meta.id, meta.value_type === 'none' ? null : '')
                            }
                            className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded"
                              style={{backgroundColor: meta.color}}
                            />
                            <ValueIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <span className="truncate">{meta.name}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      {isOpen &&
        (appliedTags.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('annotate.tags.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-1" role="list">
            {appliedTags.map(applied => {
              const meta = tagMetas.find(m => m.id === applied.tag_meta_id);
              if (!meta) return null;
              const ValueIcon = TAG_VALUE_TYPE_ICONS[meta.value_type];
              return (
                <Hint
                  key={applied.id}
                  label={onEditTagMeta ? t('annotate.tags.editHint') : undefined}
                >
                  <li
                    className={`flex items-center gap-2 rounded border px-2 py-1.5 text-xs ${
                      onEditTagMeta ? 'cursor-pointer' : ''
                    }`}
                    onDoubleClick={() => onEditTagMeta?.(meta)}
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded"
                      style={{backgroundColor: meta.color}}
                    />
                    <ValueIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{meta.name}</span>
                    {meta.value_type === 'string' && (
                      <TagValueInput
                        key={applied.id}
                        type="string"
                        value={applied.value}
                        onCommit={v => onValueChange?.(applied.id, v)}
                        disabled={disabled}
                        className="h-6 w-24 text-xs"
                      />
                    )}
                    {meta.value_type === 'number' && (
                      <TagValueInput
                        key={applied.id}
                        type="number"
                        value={applied.value}
                        onCommit={v => onValueChange?.(applied.id, v)}
                        disabled={disabled}
                        className="h-6 text-xs"
                        wrapperClassName="w-20"
                      />
                    )}
                    {meta.value_type === 'oneof' && meta.possible_values && (
                      <Select
                        value={applied.value ?? ''}
                        onValueChange={v => onValueChange?.(applied.id, v)}
                        disabled={disabled}
                      >
                        <SelectTrigger className="h-6 w-24 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {meta.possible_values.map(v => (
                            <SelectItem key={v} value={v}>
                              {v}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {!disabled && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5"
                        onClick={() => onRemove?.(applied.id)}
                        aria-label={t('annotate.tags.remove')}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    )}
                    {showFrameRange && (
                      <div className="flex basis-full items-center gap-1 pt-1 text-[10px] text-muted-foreground">
                        <span>{t('annotate.tags.frameRange')}</span>
                        <NumberInput
                          spinnerSize="xs"
                          wrapperClassName="w-16"
                          value={applied.frame_index ?? ''}
                          onChange={e => {
                            const v =
                              e.target.value === '' ? null : Number(e.target.value);
                            onRangeChange?.(applied.id, v, applied.frame_end ?? null);
                          }}
                          className="h-5 text-[10px]"
                          placeholder="start"
                          disabled={disabled}
                        />
                        <span>–</span>
                        <NumberInput
                          spinnerSize="xs"
                          wrapperClassName="w-16"
                          value={applied.frame_end ?? ''}
                          onChange={e => {
                            const v =
                              e.target.value === '' ? null : Number(e.target.value);
                            onRangeChange?.(applied.id, applied.frame_index ?? null, v);
                          }}
                          className="h-5 text-[10px]"
                          placeholder="end"
                          disabled={disabled}
                        />
                      </div>
                    )}
                  </li>
                </Hint>
              );
            })}
          </ul>
        ))}
    </div>
  );
}

export default memo(TagsPanel);
