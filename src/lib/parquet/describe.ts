/**
 * What a Parquet file holds, for the viewer's header and toolbar: its columns
 * (with a kind that decides how cells are shown), row and row group counts,
 * key-value metadata keys and — for a CVP normalized series — `metadata.ts`.
 * Design: docs/plans/time-series-table-view-roadmap.md §4.4 (D9, D12).
 */
import {type FileMetaData, parquetSchema, type SchemaTree} from 'hyparquet';

import {TS_PARQUET_META_KEY, type TimeSeriesSampleMeta} from '@/lib/parquet/cvp-meta';

export type ParquetCellKind =
  | 'number'
  | 'bigint'
  | 'string'
  | 'boolean'
  | 'timestamp'
  | 'date'
  | 'bytes'
  | 'nested';

export interface ParquetColumnInfo {
  /** Top-level field name (the key of an object row). */
  name: string;
  kind: ParquetCellKind;
  /** Short type note for the header, e.g. `int64`, `timestamp[ms]`, `list`. */
  type: string;
}

export interface ParquetTableInfo {
  rows: number;
  rowGroups: number;
  columns: ParquetColumnInfo[];
  /** Keys of the file's key-value metadata. */
  kv: string[];
  /** Compression codecs used by the column chunks. */
  codecs: string[];
  createdBy?: string;
  /** Present when the file is a CVP normalized time series (`cvp.ts`). */
  cvp?: TimeSeriesSampleMeta;
}

const UNIT = {MILLIS: 'ms', MICROS: 'us', NANOS: 'ns'} as const;

function leafInfo(node: SchemaTree): Omit<ParquetColumnInfo, 'name'> {
  const {type, logical_type: logical, converted_type: converted} = node.element;
  if (logical?.type === 'TIMESTAMP')
    return {kind: 'timestamp', type: `timestamp[${UNIT[logical.unit]}]`};
  if (converted === 'TIMESTAMP_MILLIS')
    return {kind: 'timestamp', type: 'timestamp[ms]'};
  if (converted === 'TIMESTAMP_MICROS')
    return {kind: 'timestamp', type: 'timestamp[us]'};
  if (type === 'INT96') return {kind: 'timestamp', type: 'int96'};
  if (logical?.type === 'DATE' || converted === 'DATE')
    return {kind: 'date', type: 'date'};
  if (logical?.type === 'DECIMAL' || converted === 'DECIMAL') {
    const {precision, scale} = node.element;
    return {kind: 'number', type: `decimal(${precision ?? '?'},${scale ?? 0})`};
  }
  if (
    logical?.type === 'JSON' ||
    converted === 'JSON' ||
    logical?.type === 'GEOMETRY' ||
    logical?.type === 'GEOGRAPHY' ||
    logical?.type === 'VARIANT'
  )
    return {kind: 'nested', type: (logical?.type ?? 'json').toLowerCase()};
  if (
    logical?.type === 'STRING' ||
    logical?.type === 'ENUM' ||
    logical?.type === 'UUID' ||
    converted === 'UTF8' ||
    converted === 'ENUM'
  )
    return {kind: 'string', type: logical?.type === 'UUID' ? 'uuid' : 'string'};
  switch (type) {
    case 'BOOLEAN':
      return {kind: 'boolean', type: 'bool'};
    case 'INT32':
      return {kind: 'number', type: converted === 'TIME_MILLIS' ? 'time[ms]' : 'int32'};
    case 'INT64': {
      const unsigned =
        converted === 'UINT_64' ||
        (logical?.type === 'INTEGER' && logical.bitWidth === 64 && !logical.isSigned);
      return {kind: 'bigint', type: unsigned ? 'uint64' : 'int64'};
    }
    case 'FLOAT':
      return {kind: 'number', type: 'float'};
    case 'DOUBLE':
      return {kind: 'number', type: 'double'};
    case 'FIXED_LEN_BYTE_ARRAY':
      if (logical?.type === 'FLOAT16') return {kind: 'number', type: 'float16'};
      return {kind: 'bytes', type: 'fixed_bytes'};
    default:
      return {kind: 'bytes', type: 'bytes'};
  }
}

function groupType(node: SchemaTree): string {
  const {logical_type: logical, converted_type: converted} = node.element;
  if (logical?.type === 'LIST' || converted === 'LIST') return 'list';
  if (logical?.type === 'MAP' || converted === 'MAP' || converted === 'MAP_KEY_VALUE')
    return 'map';
  return 'struct';
}

/** `metadata.ts` in the file's key-value metadata, or undefined. */
function cvpMeta(metadata: FileMetaData): TimeSeriesSampleMeta | undefined {
  const entry = metadata.key_value_metadata?.find(e => e.key === TS_PARQUET_META_KEY);
  if (!entry?.value) return undefined;
  try {
    const meta = JSON.parse(entry.value) as TimeSeriesSampleMeta;
    return Array.isArray(meta?.channels) ? meta : undefined;
  } catch {
    return undefined;
  }
}

export function describeParquet(metadata: FileMetaData): ParquetTableInfo {
  const root = parquetSchema(metadata);
  const columns = root.children.map(node => ({
    name: node.element.name,
    ...(node.children.length > 0
      ? {kind: 'nested' as const, type: groupType(node)}
      : leafInfo(node)),
  }));
  const codecs = new Set<string>();
  for (const group of metadata.row_groups) {
    for (const chunk of group.columns) {
      if (chunk.meta_data) codecs.add(chunk.meta_data.codec);
    }
  }
  const cvp = cvpMeta(metadata);
  return {
    rows: Number(metadata.num_rows),
    rowGroups: metadata.row_groups.length,
    columns,
    kv: (metadata.key_value_metadata ?? []).map(e => e.key),
    codecs: [...codecs],
    ...(metadata.created_by ? {createdBy: metadata.created_by} : {}),
    ...(cvp ? {cvp} : {}),
  };
}
