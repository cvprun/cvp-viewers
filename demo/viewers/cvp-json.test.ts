import {describe, expect, it} from 'vitest';

import {summarizeCvp} from '~/viewers/cvp-json';
import {isCvpJsonName} from '~/viewers/extensions';

describe('summarizeCvp', () => {
  it('counts samples, annotations and classes', () => {
    const summary = summarizeCvp({
      version: 1,
      source: 'demo',
      classes: [
        {name: 'occupied', color: '#F97316', geometry_type: 'time_range'},
        {name: 'vacant', color: 'red'},
      ],
      samples: [{name: 'a'}, {name: 'b'}],
      annotations: [
        {class_name: 'occupied', geometry_type: 'time_range'},
        {class_name: 'occupied', geometry_type: 'time_range'},
        {class_name: 'person', geometry_type: 'bbox'},
      ],
    });
    expect(summary).toEqual({
      version: '1',
      source: 'demo',
      samples: 2,
      annotations: 3,
      classes: [
        {
          name: 'occupied',
          color: '#F97316',
          geometryType: 'time_range',
          annotations: 2,
        },
        {name: 'vacant', color: null, geometryType: null, annotations: 0},
        {name: 'person', color: null, geometryType: null, annotations: 1},
      ],
      geometryTypes: [
        ['time_range', 2],
        ['bbox', 1],
      ],
    });
  });

  it('is not a manifest without an annotations array', () => {
    expect(summarizeCvp({classes: []})).toBeNull();
    expect(summarizeCvp([1, 2])).toBeNull();
  });
});

describe('isCvpJsonName', () => {
  it('matches only the .cvp.json suffix', () => {
    expect(isCvpJsonName('set.CVP.json')).toBe(true);
    expect(isCvpJsonName('set.json')).toBe(false);
  });
});
