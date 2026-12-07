import {describe, expect, it} from 'vitest';

import {LANGUAGES, languageById, languageForName} from '@/lib/code-languages';

describe('code languages', () => {
  it('picks the language from the extension', () => {
    expect(languageForName('App.TSX')).toBe('javascript');
    expect(languageForName('data.geojson')).toBe('json');
    expect(languageForName('notes.txt')).toBe('plaintext');
    expect(languageById('sql').id).toBe('sql');
  });

  it('loads a CodeMirror extension for every highlighted language', async () => {
    const loaded = await Promise.all(
      LANGUAGES.filter(lang => lang.load).map(lang => lang.load!())
    );
    expect(loaded).toHaveLength(LANGUAGES.length - 1);
    for (const ext of loaded) expect(ext).toBeTruthy();
  });
});
