import {useState} from 'react';

import {Lock} from 'lucide-react';

import ColorPicker from '@/components/ColorPicker';
import CharCount from '@/ui/CharCount';
import {Alert, AlertDescription} from '@/ui/alert';
import {Button} from '@/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/ui/dialog';
import {Input} from '@/ui/input';
import {Label} from '@/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/select';
import {TAG_APPLICABLE_TO_ICONS, TAG_VALUE_TYPE_ICONS} from '@/constants/datasetIcons';
import {TAG_META_NAME_MAX} from '@/constants/datasets';
import {useEditorI18n} from '@/i18n/useEditorI18n';
import {submitOnEnter} from '@/lib/submit-on-enter';
import type {TagApplicableTo, TagMeta, TagValueType} from '@/types/dataset';

const VALUE_TYPE_OPTIONS: TagValueType[] = ['none', 'string', 'number', 'oneof'];
const APPLICABLE_TO_OPTIONS: TagApplicableTo[] = ['both', 'sample', 'annotation'];

export interface TagMetaPayload {
  name: string;
  color: string;
  valueType: TagValueType;
  applicableTo: TagApplicableTo;
  possibleValues: string[] | null;
}

interface TagMetaEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  /** Existing tag definition to edit; ignored in create mode. */
  initial?: TagMeta | null;
  onSubmit: (payload: TagMetaPayload) => void | Promise<void>;
  isSubmitting?: boolean;
}

interface FormState {
  name: string;
  color: string;
  valueType: TagValueType;
  applicableTo: TagApplicableTo;
  possibleValues: string;
}

function seedForm(mode: 'create' | 'edit', initial?: TagMeta | null): FormState {
  if (mode === 'edit' && initial) {
    return {
      name: initial.name,
      color: initial.color,
      valueType: initial.value_type,
      applicableTo: initial.applicable_to,
      possibleValues: initial.possible_values?.join(', ') ?? '',
    };
  }
  return {
    name: '',
    color: '#808080',
    valueType: 'none',
    applicableTo: 'both',
    possibleValues: '',
  };
}

interface TagMetaFormProps {
  mode: 'create' | 'edit';
  initial?: TagMeta | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onSubmit: (payload: TagMetaPayload) => void | Promise<void>;
}

/** The inner form is remounted (via a `key`) whenever the dialog target changes,
 *  so its initial state is seeded without a synchronous setState-in-effect. */
function TagMetaForm({
  mode,
  initial,
  isSubmitting,
  onCancel,
  onSubmit,
}: TagMetaFormProps) {
  const {t} = useEditorI18n();
  const [form, setForm] = useState<FormState>(() => seedForm(mode, initial));

  // Value type and scope are frozen once a tag exists: changing them would break
  // values already attached to samples/annotations under the old shape.
  const isEdit = mode === 'edit';

  const handleSubmit = () => {
    if (!form.name.trim()) return;
    const possibleValues =
      form.valueType === 'oneof'
        ? form.possibleValues
            .split(',')
            .map(v => v.trim())
            .filter(v => v.length > 0)
        : null;
    void onSubmit({
      name: form.name.trim(),
      color: form.color,
      valueType: form.valueType,
      applicableTo: form.applicableTo,
      possibleValues,
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {mode === 'edit' ? t('tagManager.editTitle') : t('tagManager.createTitle')}
        </DialogTitle>
      </DialogHeader>
      {isEdit && (
        <Alert variant="warning">
          <Lock />
          <AlertDescription>{t('tagManager.lockedNotice')}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="tagmeta-name">{t('tagManager.name')}</Label>
          <Input
            id="tagmeta-name"
            value={form.name}
            onChange={e => setForm(prev => ({...prev, name: e.target.value}))}
            placeholder={t('tagManager.namePlaceholder')}
            maxLength={TAG_META_NAME_MAX}
            aria-describedby="tagmeta-name-count"
            onKeyDown={event =>
              submitOnEnter(event, handleSubmit, {
                disabled: !form.name.trim() || isSubmitting,
              })
            }
          />
          <CharCount
            id="tagmeta-name-count"
            value={form.name}
            max={TAG_META_NAME_MAX}
          />
        </div>
        <div className="space-y-1">
          <Label>{t('tagManager.color')}</Label>
          <ColorPicker
            value={form.color}
            onChange={v => setForm(prev => ({...prev, color: v}))}
            label={t('tagManager.color')}
          />
        </div>
        <div className="space-y-1">
          <Label>{t('tagManager.valueType')}</Label>
          <Select
            value={form.valueType}
            onValueChange={v =>
              setForm(prev => ({...prev, valueType: v as TagValueType}))
            }
            disabled={isEdit}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VALUE_TYPE_OPTIONS.map(vt => {
                const Icon = TAG_VALUE_TYPE_ICONS[vt];
                return (
                  <SelectItem key={vt} value={vt}>
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      {t(`tagManager.valueType_${vt}` as const)}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>{t('tagManager.applicableTo')}</Label>
          <Select
            value={form.applicableTo}
            onValueChange={v =>
              setForm(prev => ({...prev, applicableTo: v as TagApplicableTo}))
            }
            disabled={isEdit}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {APPLICABLE_TO_OPTIONS.map(at => {
                const Icon = TAG_APPLICABLE_TO_ICONS[at];
                return (
                  <SelectItem key={at} value={at}>
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" />
                      {t(`tagManager.applicableTo_${at}` as const)}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        {form.valueType === 'oneof' && (
          <div className="space-y-1">
            <Label htmlFor="tagmeta-values">{t('tagManager.possibleValues')}</Label>
            <Input
              id="tagmeta-values"
              value={form.possibleValues}
              onChange={e =>
                setForm(prev => ({...prev, possibleValues: e.target.value}))
              }
              placeholder="small, medium, large"
              disabled={isEdit}
            />
          </div>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          {t('tagManager.cancel')}
        </Button>
        <Button onClick={handleSubmit} disabled={!form.name.trim() || isSubmitting}>
          {t('tagManager.save')}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Create/edit dialog for a tag definition (tag meta), reused by the dataset
 *  tags page and the annotation editor's tag tab. */
export default function TagMetaEditorDialog({
  open,
  onOpenChange,
  mode,
  initial,
  onSubmit,
  isSubmitting = false,
}: TagMetaEditorDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <TagMetaForm
          key={`${mode}:${initial?.id ?? 'new'}`}
          mode={mode}
          initial={initial}
          isSubmitting={isSubmitting}
          onCancel={() => onOpenChange(false)}
          onSubmit={onSubmit}
        />
      </DialogContent>
    </Dialog>
  );
}
