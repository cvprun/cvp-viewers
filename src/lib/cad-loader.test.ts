import {describe, expect, it} from 'vitest';

import {isCadExtension} from '@/lib/cad-loader';

describe('isCadExtension', () => {
  it('recognizes STEP and IGES extensions', () => {
    expect(isCadExtension('step')).toBe(true);
    expect(isCadExtension('stp')).toBe(true);
    expect(isCadExtension('iges')).toBe(true);
    expect(isCadExtension('igs')).toBe(true);
  });

  it('rejects mesh and unknown extensions', () => {
    expect(isCadExtension('glb')).toBe(false);
    expect(isCadExtension('stl')).toBe(false);
    expect(isCadExtension('obj')).toBe(false);
    expect(isCadExtension('')).toBe(false);
  });
});
