/** `@cvprun/viewers`: 뷰어 셸 · 형식별 pane(docs/guides/api.md). `core` 진입점의 것도 모두 다시 낸다. */
export * from '@/core';

export {default as ViewerShell} from '@/components/ViewerShell';
export type {ViewerShellProps} from '@/components/ViewerShell';
export type {ToolbarSlot, ViewerExtension, ViewerPaneProps} from '@/components/types';
export {
  hasViewerComponent,
  preloadViewer,
  viewerComponent,
} from '@/components/viewer-components';
export type {ViewerComponent} from '@/components/viewer-components';
export {VIEWER_ICONS, viewerIcon} from '@/components/viewer-icons';
export {default as FileIcon} from '@/components/FileIcon';
export {default as PaneStatus} from '@/components/panes/PaneStatus';
export {default as PaneToolbarSlot} from '@/components/panes/PaneToolbarSlot';
export {default as ReadMoreBar} from '@/components/panes/ReadMoreBar';
export {useSourceText} from '@/hooks/useSourceText';

export {viewersI18n} from '@/i18n/resources';
export {I18N_NS as VIEWERS_I18N_NS} from '@/i18n/useViewersI18n';
