import {PLYLoader} from 'three/addons/loaders/PLYLoader.js';
import {describe, expect, it} from 'vitest';

function toArrayBuffer(text: string): ArrayBuffer {
  const encoded = new TextEncoder().encode(text);
  // Copy into a fresh ArrayBuffer sized exactly to the content
  // (Uint8Array.buffer may be larger than the encoded view)
  const buf = new ArrayBuffer(encoded.byteLength);
  new Uint8Array(buf).set(encoded);
  return buf;
}

describe('PLYLoader.parse integration', () => {
  it('parses ASCII PLY with positions only', () => {
    const ply = [
      'ply',
      'format ascii 1.0',
      'element vertex 4',
      'property float x',
      'property float y',
      'property float z',
      'end_header',
      '0.0 0.0 0.0',
      '1.0 0.0 0.0',
      '0.0 1.0 0.0',
      '0.0 0.0 1.0',
    ].join('\n');

    const loader = new PLYLoader();
    const geometry = loader.parse(toArrayBuffer(ply));

    const position = geometry.attributes['position'];
    expect(position).toBeDefined();
    expect(position.count).toBe(4);

    // Verify first vertex (0, 0, 0)
    expect(position.getX(0)).toBeCloseTo(0.0);
    expect(position.getY(0)).toBeCloseTo(0.0);
    expect(position.getZ(0)).toBeCloseTo(0.0);

    // Verify second vertex (1, 0, 0)
    expect(position.getX(1)).toBeCloseTo(1.0);
    expect(position.getY(1)).toBeCloseTo(0.0);
    expect(position.getZ(1)).toBeCloseTo(0.0);

    // Verify fourth vertex (0, 0, 1)
    expect(position.getX(3)).toBeCloseTo(0.0);
    expect(position.getY(3)).toBeCloseTo(0.0);
    expect(position.getZ(3)).toBeCloseTo(1.0);

    geometry.dispose();
  });

  it('parses ASCII PLY with RGB colors', () => {
    const ply = [
      'ply',
      'format ascii 1.0',
      'element vertex 3',
      'property float x',
      'property float y',
      'property float z',
      'property uchar red',
      'property uchar green',
      'property uchar blue',
      'end_header',
      '0.0 0.0 0.0 255 0 0',
      '1.0 0.0 0.0 0 255 0',
      '0.0 1.0 0.0 0 0 255',
    ].join('\n');

    const loader = new PLYLoader();
    const geometry = loader.parse(toArrayBuffer(ply));

    const position = geometry.attributes['position'];
    expect(position).toBeDefined();
    expect(position.count).toBe(3);

    const color = geometry.attributes['color'];
    expect(color).toBeDefined();
    expect(color.count).toBe(3);

    // PLYLoader normalizes uchar [0,255] → float [0,1]
    // First vertex: red (255, 0, 0) → (1.0, 0.0, 0.0)
    expect(color.getX(0)).toBeCloseTo(1.0, 1);
    expect(color.getY(0)).toBeCloseTo(0.0, 1);
    expect(color.getZ(0)).toBeCloseTo(0.0, 1);

    // Second vertex: green (0, 255, 0) → (0.0, 1.0, 0.0)
    expect(color.getX(1)).toBeCloseTo(0.0, 1);
    expect(color.getY(1)).toBeCloseTo(1.0, 1);
    expect(color.getZ(1)).toBeCloseTo(0.0, 1);

    geometry.dispose();
  });

  it('parses PLY with negative and decimal coordinates', () => {
    const ply = [
      'ply',
      'format ascii 1.0',
      'element vertex 2',
      'property float x',
      'property float y',
      'property float z',
      'end_header',
      '-1.5 2.75 -0.001',
      '100.0 -200.0 300.0',
    ].join('\n');

    const loader = new PLYLoader();
    const geometry = loader.parse(toArrayBuffer(ply));

    const position = geometry.attributes['position'];
    expect(position.count).toBe(2);

    expect(position.getX(0)).toBeCloseTo(-1.5);
    expect(position.getY(0)).toBeCloseTo(2.75);
    expect(position.getZ(0)).toBeCloseTo(-0.001);

    expect(position.getX(1)).toBeCloseTo(100.0);
    expect(position.getY(1)).toBeCloseTo(-200.0);
    expect(position.getZ(1)).toBeCloseTo(300.0);

    geometry.dispose();
  });

  it('parses single-vertex PLY', () => {
    const ply = [
      'ply',
      'format ascii 1.0',
      'element vertex 1',
      'property float x',
      'property float y',
      'property float z',
      'end_header',
      '42.0 0.0 -7.5',
    ].join('\n');

    const loader = new PLYLoader();
    const geometry = loader.parse(toArrayBuffer(ply));

    const position = geometry.attributes['position'];
    expect(position.count).toBe(1);
    expect(position.getX(0)).toBeCloseTo(42.0);
    expect(position.getZ(0)).toBeCloseTo(-7.5);

    geometry.dispose();
  });
});
