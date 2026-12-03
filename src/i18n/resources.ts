import en from '@/i18n/locales/en.json';
import ko from '@/i18n/locales/ko.json';
import {I18N_NS} from '@/i18n/useEditorI18n';

/** host 가 i18next 에 등록할 2D 편집기의 문구 묶음(docs/guides/editor-boundary.md "host 가 갖출 것"). */
export const editor2dI18n = {ns: I18N_NS, resources: {ko, en}} as const;
