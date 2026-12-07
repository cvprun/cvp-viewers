import {describe, expect, it} from 'vitest';

import {VIEWER_ICONS, viewerIcon} from '@/components/viewer-icons';
import {VIEWERS} from '@/lib/viewers/registry';

describe('viewer icons', () => {
  it('has an icon for every built-in viewer', () => {
    for (const def of VIEWERS) {
      expect(viewerIcon(def.id), def.id).toBeDefined();
    }
  });

  it('gives nothing for an id it does not know', () => {
    expect(viewerIcon('cvp-scene')).toBeUndefined();
    expect(Object.keys(VIEWER_ICONS)).not.toContain('cvp-scene');
  });
});
