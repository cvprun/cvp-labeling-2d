import {memo, useMemo, useState} from 'react';

import {Search} from 'lucide-react';

import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {
  ALL_TOOL_FEATURES,
  shortcutGroupsFor,
  type EditorKind,
  type HelpRow,
  type ToolFeatures,
} from '@/constants/tools';
import {useEditorI18n} from '@/i18n/useEditorI18n';

import HelpRowList from '@/components/ToolHelp';

interface ShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Editor kind — only tools and shortcuts of this editor are listed. */
  kind?: EditorKind;
  /** host 의 선택 묶음. 없는 묶음의 도구 · 단축키 줄은 빠진다. */
  features?: ToolFeatures;
}

/** Full keyboard-shortcut reference, grouped by interaction and searchable. */
function ShortcutsDialog({
  open,
  onOpenChange,
  kind = 'image',
  features = ALL_TOOL_FEATURES,
}: ShortcutsDialogProps) {
  const {t} = useEditorI18n();
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shortcutGroupsFor(kind, features)
      .map(group => {
        const rows: HelpRow[] = group.rows
          .map(r => ({label: r.label, badges: r.keys}))
          .filter(r => {
            if (!q) return true;
            const label = t(r.label as 'annotate.help.zoom').toLowerCase();
            const keys = r.badges
              .map(b => (b.startsWith('key:') ? b.slice(4) : b))
              .join(' ')
              .toLowerCase();
            return label.includes(q) || keys.includes(q);
          });
        return {titleKey: group.titleKey, rows};
      })
      .filter(g => g.rows.length > 0);
  }, [query, t, kind, features]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t('annotate.shortcuts.title')}</DialogTitle>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('annotate.shortcuts.searchPlaceholder')}
            className="h-9 pl-8 text-sm"
            autoFocus
          />
        </div>
        <div className="grid max-h-[60vh] grid-cols-1 gap-x-6 gap-y-4 overflow-y-auto pr-1 sm:grid-cols-2">
          {groups.length === 0 ? (
            <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
              {t('annotate.shortcuts.noResults')}
            </p>
          ) : (
            groups.map(group => (
              <section key={group.titleKey} className="break-inside-avoid">
                <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(group.titleKey as 'annotate.shortcuts.cat.tools')}
                </h4>
                <HelpRowList rows={group.rows} />
              </section>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default memo(ShortcutsDialog);
