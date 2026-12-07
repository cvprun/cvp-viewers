/**
 * Parquet files built in memory for tests, plus a byte source that records
 * which ranges were read.
 *
 * hyparquet-writer checks `instanceof Uint8Array`; jsdom's TextEncoder hands
 * out arrays from another realm, so tests that write strings stub it with
 * {@link RealmTextEncoder} (`vi.stubGlobal('TextEncoder', RealmTextEncoder)`).
 */
import {parquetWriteBuffer} from 'hyparquet-writer';

import type {SchemaElement} from 'hyparquet';

export class RealmTextEncoder extends TextEncoder {
  encode(input?: string): Uint8Array<ArrayBuffer> {
    return new Uint8Array(super.encode(input));
  }
}

/** `rows` rows of an INT64 id and a DOUBLE value, `rowGroupSize` rows per group. */
export function numbersParquet(rows: number, rowGroupSize = 250): ArrayBuffer {
  return parquetWriteBuffer({
    columnData: [
      {
        name: 'id',
        data: BigInt64Array.from({length: rows}, (_, i) => BigInt(i)),
        type: 'INT64',
        nullable: false,
      },
      {
        name: 'value',
        data: Float64Array.from({length: rows}, (_, i) => i / 2),
        type: 'DOUBLE',
        nullable: false,
      },
    ],
    rowGroupSize,
  });
}

/** One column of each kind the viewer tells apart (three rows). */
export function mixedParquet(): ArrayBuffer {
  const schema: SchemaElement[] = [
    {name: 'root', num_children: 9},
    {name: 'big', type: 'INT64', repetition_type: 'REQUIRED'},
    {name: 'f', type: 'DOUBLE', repetition_type: 'OPTIONAL'},
    {
      name: 's',
      type: 'BYTE_ARRAY',
      converted_type: 'UTF8',
      repetition_type: 'OPTIONAL',
    },
    {name: 'ok', type: 'BOOLEAN', repetition_type: 'OPTIONAL'},
    {
      name: 'at_ms',
      type: 'INT64',
      converted_type: 'TIMESTAMP_MILLIS',
      repetition_type: 'OPTIONAL',
    },
    {
      name: 'at_us',
      type: 'INT64',
      converted_type: 'TIMESTAMP_MICROS',
      repetition_type: 'OPTIONAL',
    },
    {name: 'day', type: 'INT32', converted_type: 'DATE', repetition_type: 'OPTIONAL'},
    {name: 'raw', type: 'BYTE_ARRAY', repetition_type: 'OPTIONAL'},
    {
      name: 'tags',
      repetition_type: 'OPTIONAL',
      num_children: 1,
      converted_type: 'LIST',
    },
    {name: 'list', repetition_type: 'REPEATED', num_children: 1},
    {
      name: 'element',
      type: 'BYTE_ARRAY',
      converted_type: 'UTF8',
      repetition_type: 'OPTIONAL',
    },
  ];
  const t0 = Date.UTC(2026, 8, 24, 3, 4, 5);
  return parquetWriteBuffer({
    // hyparquet-writer 가 자기 hyparquet 판의 타입을 쓴다(같은 모양).
    schema: schema as never,
    columnData: [
      {name: 'big', data: BigInt64Array.from([2n ** 53n + 1n, -1n, 0n])},
      {name: 'f', data: [1.5, null, 1 / 3]},
      {name: 's', data: ['a', null, 'c']},
      {name: 'ok', data: [true, false, null]},
      {name: 'at_ms', data: [BigInt(t0), null, BigInt(t0 + 1)]},
      {name: 'at_us', data: [BigInt(t0) * 1000n, null, null]},
      {name: 'day', data: [20_720, null, 0]},
      {name: 'raw', data: [new Uint8Array([1, 2, 3]), null, new Uint8Array(0)]},
      {name: 'tags', data: [['x', 'y'], null, ['z'.repeat(200)]]},
    ] as never,
  });
}

/** A byte source over `buf` that records every read range. */
export function recordingSource(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  const reads: Array<{offset: number; length: number}> = [];
  return {
    reads,
    size: bytes.byteLength,
    read: async ({offset, length}: {offset: number; length?: number}) => {
      const len = length ?? bytes.byteLength - offset;
      reads.push({offset, length: len});
      return bytes.subarray(offset, offset + len);
    },
  };
}
