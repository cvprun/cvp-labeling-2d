/** 2D 편집기의 공개 진입점(docs/guides/editor-boundary.md). */
export {default as Editor2D, type Editor2DProps} from '@/Editor2D';
export {default as EditorHostProvider} from '@/host/HostProvider';
export {editor2dI18n} from '@/i18n/resources';
export type {HostMutation, HostQuery, Editor2DHost, SaveErrorKind} from '@/host/host';
