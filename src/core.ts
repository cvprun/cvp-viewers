/**
 * `@cvprun/viewers/core`: 파일 소스 · 아카이브 · Parquet · 종류 판정 · 레지스트리(React 없음). Worker · CLI 처럼
 * 화면이 없는 곳에서도 가져온다(docs/guides/api.md). 이 진입점이 닿는 모듈은 React · 아이콘 · DOM 의 화면 전역을
 * 쓰지 않는다(`src/boundary.test.ts`).
 */

/** 패키지 버전. */
export const VERSION = '0.1.0';

// 파일 소스(docs/guides/file-source.md).
export * from '@/lib/file-source';

// 아카이브(zip · cbz · tar · tgz · gz).
export * from '@/lib/archive';

// Parquet: 설명 · 쪽 읽기 · 소스 버퍼 · 값 표시 · CVP 메타.
export {
  describeParquet,
  type ParquetCellKind,
  type ParquetColumnInfo,
  type ParquetTableInfo,
} from '@/lib/parquet/describe';
export {
  PARQUET_MAX_PAGES,
  PARQUET_PAGE_SIZE,
  PARQUET_PARSERS,
  ParquetPageLoader,
  type ParquetPageLoaderOptions,
  type ParquetRowObject,
} from '@/lib/parquet/pages';
export {PARQUET_SLICE_CACHE_BYTES, fileSourceBuffer} from '@/lib/parquet/source-buffer';
export {
  formatCell,
  formatValue,
  PARQUET_NESTED_MAX,
  type ParquetCellFormat,
} from '@/lib/parquet/format';
export {
  TS_PARQUET_META_KEY,
  type ChannelDtype,
  type ChannelRole,
  type TimeSeriesChannel,
  type TimeSeriesSampleMeta,
} from '@/lib/parquet/cvp-meta';

// 종류 판정과 레지스트리.
export {
  ARCHIVE_EXTS,
  EXTENSION_GROUPS,
  fileTypeContext,
  getExtension,
  getPreviewKinds,
  getViewer,
  isArchiveName,
  isBinaryData,
  pickInitialViewer,
  pickPreferredViewer,
  resolveViewers,
  SCORE_EXT,
  SCORE_FALLBACK,
  SCORE_MIME,
  SCORE_MIME_PREFIX,
  SCORE_SNIFF,
  VIEWERS,
  type BuiltinViewerId,
  type FileTypeContext,
  type LegacyPreviewKind,
  type ResolveOptions,
  type ViewerDef,
  type ViewerId,
  type ViewerInput,
  type ViewerPreference,
} from '@/lib/viewers/registry';
export {
  detectDelimiter,
  getFileCategory,
  getPreviewMime,
  parseCsv,
  type FileCategory,
} from '@/lib/file-preview';
