import {describe, expect, it} from 'vitest';

import {
  fileTypeContext,
  getExtension,
  getPreviewKinds,
  getViewer,
  isArchiveName,
  pickInitialViewer,
  pickPreferredViewer,
  resolveViewers,
  SCORE_EXT,
  SCORE_MIME,
  SCORE_MIME_PREFIX,
  SCORE_SNIFF,
  type ViewerDef,
  type ViewerPreference,
} from '@/lib/viewers/registry';

/** 후보 뷰어의 id 를 순서대로. 내장 목록은 보기 뷰어뿐이다. */
const ids = (name: string, mime = '', sniffed: string | null = null) =>
  resolveViewers(fileTypeContext(name, mime, {sniffedMime: sniffed})).map(d => d.id);

describe('getExtension', () => {
  it('lowercases and strips the dot', () => {
    expect(getExtension('Photo.PNG')).toBe('png');
  });

  it('folds .tar.gz into a single token', () => {
    expect(getExtension('backup.tar.gz')).toBe('tgz');
    expect(getExtension('backup.tgz')).toBe('tgz');
  });

  it('returns an empty string when there is no extension', () => {
    expect(getExtension('LICENSE')).toBe('');
  });
});

describe('viewer scoring', () => {
  it('ranks an exact extension above an exact mime', () => {
    const image = getViewer('image')!;
    const text = getViewer('text')!;
    expect(image.score(fileTypeContext('a.png', 'application/octet-stream'))).toBe(
      SCORE_EXT
    );
    expect(text.score(fileTypeContext('noext', 'application/xml'))).toBe(SCORE_MIME);
  });

  it('ranks an exact mime above a mime prefix', () => {
    const image = getViewer('image')!;
    expect(image.score(fileTypeContext('noext', 'image/heic'))).toBe(SCORE_MIME_PREFIX);
    expect(SCORE_MIME).toBeGreaterThan(SCORE_MIME_PREFIX);
  });

  it('ranks a sniffed type lowest of the positive scores', () => {
    const image = getViewer('image')!;
    expect(image.score(fileTypeContext('blob', '', {sniffedMime: 'image/png'}))).toBe(
      SCORE_SNIFF
    );
    expect(SCORE_MIME_PREFIX).toBeGreaterThan(SCORE_SNIFF);
  });

  it('scores zero when nothing matches', () => {
    expect(getViewer('image')!.score(fileTypeContext('notes.txt', 'text/plain'))).toBe(
      0
    );
  });
});

describe('resolveViewers', () => {
  it('offers both 3D viewers for .ply with the point cloud first', () => {
    expect(ids('cloud.ply', 'application/octet-stream')).toEqual([
      'pointcloud',
      'model3d',
    ]);
  });

  it('offers the table viewer before the text viewer for csv', () => {
    expect(ids('rows.csv', 'text/csv')).toEqual(['csv', 'text']);
  });

  it('offers image, text and a dedicated source view for svg', () => {
    expect(ids('icon.svg', 'image/svg+xml')).toEqual(['image', 'text', 'svg-source']);
  });

  it('opens markdown as text — the library has no markdown preview', () => {
    expect(ids('readme.md', 'text/markdown')).toEqual(['text']);
    expect(ids('notes.markdown', '')).toEqual(['text']);
  });

  it('opens diagrams as text — the library has no diagram viewer', () => {
    expect(ids('flow.drawio', 'application/xml')).toEqual(['text']);
    expect(ids('flow.dio', '')).toEqual(['text']);
  });

  it('offers the json tree for .json', () => {
    expect(ids('a.json', 'application/json')).toEqual(['json-tree', 'text']);
  });

  it('offers the pdf viewer, which reads by url rather than bytes', () => {
    expect(ids('doc.pdf', 'application/pdf')).toEqual(['pdf']);
    expect(getViewer('pdf')!.input).toBe('url');
  });

  it('offers the font viewer and caps how much it will load', () => {
    expect(ids('Inter.woff2', 'font/woff2')).toEqual(['font']);
    expect(getViewer('font')!.maxBytes).toBeGreaterThan(0);
  });

  it('recognises a pdf by its signature when the name says nothing', () => {
    expect(ids('blob', 'application/octet-stream', 'application/pdf')).toEqual([
      'pdf',
      'hex',
    ]);
  });

  it('offers hex for raw byte files and for files with no name to go on', () => {
    expect(ids('firmware.bin', 'application/octet-stream')).toEqual(['hex']);
    expect(ids('blob', 'application/octet-stream')).toEqual(['hex']);
  });

  it('reads dotfile-style config as text rather than sending it to download', () => {
    // `.gitignore`·`.env` 는 확장자만 보면 낯설지만 글자다. 헥스 폴백을 걷어낸
    // 뒤로는 목록에 없으면 곧바로 내려받기 안내가 되므로 함께 채웠다.
    expect(ids('.gitignore', 'application/octet-stream')).toContain('text');
    expect(ids('.env', 'application/octet-stream')).toContain('text');
    expect(ids('Cargo.lock', 'application/octet-stream')).toContain('text');
  });

  it('keeps hex away from formats it would only misrepresent', () => {
    // 문서를 바이트로 늘어놓는 것은 도움이 아니다. 뷰어가 없으면 후보도 없고,
    // 셸은 "내려받아 여세요" 로 떨어진다.
    expect(ids('sheet.xlsx', 'application/octet-stream')).toEqual([]);
    expect(ids('report.docx', 'application/octet-stream')).toEqual([]);
    expect(ids('notes.txt', 'text/plain')).not.toContain('hex');
    expect(ids('photo.png', 'image/png')).not.toContain('hex');
  });

  it('uses the sniffed type when name and stored mime say nothing', () => {
    expect(ids('blob', 'application/octet-stream', 'image/png')).toEqual([
      'image',
      'hex',
    ]);
    expect(ids('blob', '', 'text/plain')).toEqual(['text', 'hex']);
  });

  it('prefers a more specific signal over a weaker one', () => {
    // 확장자는 텍스트, 스니핑은 이미지 → 확장자가 이긴다.
    expect(ids('weird.txt', '', 'image/png')).toEqual(['text', 'image']);
  });
});

describe('user default viewer', () => {
  const prefs: ViewerPreference[] = [
    {matchKind: 'ext', pattern: 'svg', viewerId: 'text'},
    {matchKind: 'mime', pattern: 'text/csv', viewerId: 'text'},
    {matchKind: 'mime', pattern: 'image/*', viewerId: 'text'},
  ];

  it('pulls the user default to the front of the list', () => {
    const resolved = resolveViewers(
      fileTypeContext('icon.svg', 'image/svg+xml'),
      prefs
    );
    expect(resolved.map(d => d.id)).toEqual(['text', 'image', 'svg-source']);
  });

  it('matches by exact mime when there is no extension rule', () => {
    expect(
      pickPreferredViewer(fileTypeContext('rows.csv', 'text/csv'), [prefs[1]])
    ).toBe('text');
  });

  it('matches a mime wildcard rule', () => {
    expect(
      pickPreferredViewer(fileTypeContext('shot.heic', 'image/heic'), [prefs[2]])
    ).toBe('text');
  });

  it('lets an extension rule win over a mime rule', () => {
    expect(
      pickPreferredViewer(fileTypeContext('icon.svg', 'image/svg+xml'), prefs)
    ).toBe('text');
  });

  it('ignores a rule that points at a viewer this file cannot use', () => {
    const resolved = resolveViewers(fileTypeContext('photo.png', 'image/png'), [
      {matchKind: 'ext', pattern: 'png', viewerId: 'pointcloud'},
    ]);
    expect(resolved.map(d => d.id)).toEqual(['image']);
  });

  it('ignores rules for other files', () => {
    expect(
      pickPreferredViewer(fileTypeContext('a.png', 'image/png'), [prefs[1]])
    ).toBeNull();
  });
});

describe('removed application viewers', () => {
  it('offers nothing for hwp — the editor stays with the host', () => {
    expect(ids('report.hwp', 'application/octet-stream')).toEqual([]);
    expect(getViewer('app:hwp-editor')).toBeUndefined();
  });

  it('keeps no editor or diagram entry in the built-in list', () => {
    for (const id of ['markdown', 'drawio', 'app:code-editor', 'app:hex-editor']) {
      expect(getViewer(id)).toBeUndefined();
    }
  });
});

describe('archive viewer', () => {
  it('is the first choice for a file named like an archive', () => {
    expect(ids('book.cbz', 'application/octet-stream')).toEqual(['archive']);
    expect(ids('pack.zip', 'application/zip')).toEqual(['archive']);
  });

  it('scores a merely-zip document far below a real archive', () => {
    // hwpx·docx·jar 은 ZIP 컨테이너다. 목록에서 폴더처럼 열리면 안 되므로
    // (`isArchiveName` 이 막는다) 매직 점수를 확장자보다 훨씬 낮게 둔다 —
    // 전용 뷰어가 생기면 그 뒤로 밀린다.
    const archive = getViewer('archive')!;
    const byName = archive.score(fileTypeContext('book.cbz', ''));
    const bySniff = archive.score(
      fileTypeContext('report.hwpx', '', {sniffedMime: 'application/zip'})
    );
    expect(byName).toBe(SCORE_EXT);
    expect(bySniff).toBeGreaterThan(0);
    expect(bySniff).toBeLessThan(SCORE_SNIFF);
  });
});

describe('parquet viewer', () => {
  it('opens .parquet files as a table first', () => {
    expect(ids('series.parquet')[0]).toBe('parquet');
    expect(ids('backtest.PARQUET', 'application/octet-stream')[0]).toBe('parquet');
  });

  it('matches the Parquet media types', () => {
    expect(ids('blob', 'application/vnd.apache.parquet')[0]).toBe('parquet');
    expect(ids('blob', 'application/x-parquet')[0]).toBe('parquet');
  });

  it('picks an extensionless file by its PAR1 magic', () => {
    expect(ids('part-0000', '', 'application/vnd.apache.parquet')[0]).toBe('parquet');
  });

  it('leaves CSV alone', () => {
    expect(ids('rows.csv')).not.toContain('parquet');
  });
});

describe('isArchiveName', () => {
  it.each(['book.cbz', 'pack.zip', 'data.tar', 'data.tgz', 'data.tar.gz'])(
    'treats %s as an archive',
    name => {
      expect(isArchiveName(name)).toBe(true);
    }
  );

  it.each(['doc.hwpx', 'report.docx', 'lib.jar', 'photo.png'])(
    'does not treat %s as an archive',
    name => {
      expect(isArchiveName(name)).toBe(false);
    }
  );
});

describe('getPreviewKinds compatibility', () => {
  it('only reports the legacy eight kinds', () => {
    expect(getPreviewKinds('photo.png', 'image/png')).toEqual(['image']);
    expect(getPreviewKinds('doc.pdf', 'application/pdf')).toEqual([]);
    expect(getPreviewKinds('pack.zip', 'application/zip')).toEqual([]);
  });

  it('keeps reporting json for the tree viewer', () => {
    expect(getPreviewKinds('a.json', 'application/json')).toEqual(['json', 'text']);
  });

  it('leaves hex and markdown out of the legacy list', () => {
    expect(getPreviewKinds('readme.md', 'text/markdown')).toEqual(['text']);
    expect(getPreviewKinds('blob.bin', 'application/octet-stream')).toEqual([]);
  });
});

describe('pickInitialViewer', () => {
  const def = (id: string, score: number) =>
    ({id, score: () => score}) as unknown as ViewerDef;
  const text = def('text', SCORE_EXT);
  const other = def('code-view', SCORE_EXT);
  const ctx = fileTypeContext('notes.log');

  it('opens the best match first', () => {
    expect(pickInitialViewer([text, other], ctx)?.id).toBe('text');
  });

  it('opens the viewer the user made the default for that type', () => {
    const prefs: ViewerPreference[] = [
      {matchKind: 'ext', pattern: 'log', viewerId: 'code-view'},
    ];
    expect(pickInitialViewer([text, other], ctx, prefs)?.id).toBe('code-view');
  });

  it('falls back to the best match when the default is not a candidate', () => {
    const prefs: ViewerPreference[] = [
      {matchKind: 'ext', pattern: 'log', viewerId: 'pdf'},
    ];
    expect(pickInitialViewer([text], ctx, prefs)?.id).toBe('text');
    expect(pickInitialViewer([], ctx)).toBeNull();
  });
});

describe('extra viewers', () => {
  const extra = (id: string, exts: string[], score = SCORE_EXT): ViewerDef => ({
    id,
    input: 'range',
    labelKey: '',
    score: ctx => (exts.includes(ctx.ext) ? score : 0),
  });

  it('slots a host viewer in by its score', () => {
    const markdown = extra('markdown', ['md']);
    const ctx = fileTypeContext('readme.md', 'text/markdown');
    // 같은 점수면 host 가 더한 뷰어가 내장 뷰어보다 앞이다.
    expect(resolveViewers(ctx, [], {extra: [markdown]}).map(d => d.id)).toEqual([
      'markdown',
      'text',
    ]);
    // 점수가 낮으면 뒤에 온다.
    const weak = extra('markdown', ['md'], SCORE_SNIFF);
    expect(resolveViewers(ctx, [], {extra: [weak]}).map(d => d.id)).toEqual([
      'text',
      'markdown',
    ]);
  });

  it('leaves files the host viewer does not match alone', () => {
    const markdown = extra('markdown', ['md']);
    expect(
      resolveViewers(fileTypeContext('photo.png', 'image/png'), [], {
        extra: [markdown],
      }).map(d => d.id)
    ).toEqual(['image']);
  });

  it('replaces a built-in viewer that has the same id', () => {
    const ownText = extra('text', ['log']);
    const resolved = resolveViewers(fileTypeContext('server.log', 'text/plain'), [], {
      extra: [ownText],
    });
    expect(resolved).toEqual([ownText]);
    // 바꾼 뷰어는 내장 자리(등록 순서)를 쓴다. 바꾸지 않은 csv 는 text 앞에 그대로 있다.
    const csv = resolveViewers(fileTypeContext('rows.csv', 'text/csv'), [], {
      extra: [extra('text', ['csv'])],
    });
    expect(csv.map(d => d.id)).toEqual(['csv', 'text']);
    expect(getViewer('text', {extra: [ownText]})).toBe(ownText);
  });

  it('lets a user default point at a host viewer', () => {
    const drawio = extra('drawio', ['drawio'], SCORE_SNIFF);
    const ctx = fileTypeContext('flow.drawio', 'application/xml');
    const prefs: ViewerPreference[] = [
      {matchKind: 'ext', pattern: 'drawio', viewerId: 'drawio'},
    ];
    const resolved = resolveViewers(ctx, prefs, {extra: [drawio]});
    expect(resolved.map(d => d.id)).toEqual(['drawio', 'text']);
    expect(pickInitialViewer(resolved, ctx, prefs)?.id).toBe('drawio');
    expect(pickPreferredViewer(ctx, prefs)).toBe('drawio');
  });

  it('is the same as before when there are no extra viewers', () => {
    const ctx = fileTypeContext('cloud.ply', '');
    expect(resolveViewers(ctx, [], {extra: []})).toEqual(resolveViewers(ctx));
  });
});
