import {describe, expect, it} from 'vitest';

import {
  detectDelimiter,
  getPreviewKinds,
  getPreviewMime,
  parseCsv,
} from '@/lib/file-preview';

describe('getPreviewKinds', () => {
  it('detects image by mime type', () => {
    expect(getPreviewKinds('photo.png', 'image/png')).toEqual(['image']);
  });

  it('detects image by extension when mime is octet-stream', () => {
    expect(getPreviewKinds('photo.jpg', 'application/octet-stream')).toEqual(['image']);
  });

  it('detects video and audio', () => {
    expect(getPreviewKinds('clip.mp4', 'video/mp4')).toEqual(['video']);
    expect(getPreviewKinds('song.mp3', 'audio/mpeg')).toEqual(['audio']);
  });

  it('does not offer a viewer for pdf', () => {
    expect(getPreviewKinds('doc.pdf', 'application/pdf')).toEqual([]);
  });

  it('returns csv table viewer first, then text', () => {
    expect(getPreviewKinds('data.csv', 'text/csv')).toEqual(['csv', 'text']);
    expect(getPreviewKinds('data.tsv', 'application/octet-stream')).toEqual([
      'csv',
      'text',
    ]);
  });

  it('returns json viewer first, then text', () => {
    expect(getPreviewKinds('config.json', 'application/json')).toEqual([
      'json',
      'text',
    ]);
  });

  it('returns image and text for svg', () => {
    expect(getPreviewKinds('icon.svg', 'image/svg+xml')).toEqual(['image', 'text']);
  });

  it('detects plain text and code files', () => {
    expect(getPreviewKinds('notes.txt', 'text/plain')).toEqual(['text']);
    expect(getPreviewKinds('script.py', 'application/octet-stream')).toEqual(['text']);
  });

  it('detects point cloud files', () => {
    // .ply는 point cloud와 mesh 뷰어를 모두 제공한다
    expect(getPreviewKinds('scan.ply', 'application/octet-stream')).toEqual([
      'pointcloud',
      'model3d',
    ]);
    expect(getPreviewKinds('scan.pcd', '')).toEqual(['pointcloud']);
  });

  it('detects 3D model files', () => {
    expect(getPreviewKinds('part.glb', 'application/octet-stream')).toEqual([
      'model3d',
    ]);
    expect(getPreviewKinds('part.gltf', '')).toEqual(['model3d']);
    expect(getPreviewKinds('part.stl', '')).toEqual(['model3d']);
    expect(getPreviewKinds('part.obj', 'application/octet-stream')).toEqual([
      'model3d',
    ]);
    expect(getPreviewKinds('part.fbx', '')).toEqual(['model3d']);
    expect(getPreviewKinds('part.dae', '')).toEqual(['model3d']);
    expect(getPreviewKinds('part.3mf', '')).toEqual(['model3d']);
  });

  it('detects CAD files (STEP/IGES)', () => {
    expect(getPreviewKinds('assembly.step', 'application/octet-stream')).toEqual([
      'model3d',
    ]);
    expect(getPreviewKinds('assembly.stp', '')).toEqual(['model3d']);
    expect(getPreviewKinds('part.iges', '')).toEqual(['model3d']);
    expect(getPreviewKinds('part.igs', '')).toEqual(['model3d']);
  });

  it('returns empty array for unsupported types', () => {
    expect(getPreviewKinds('model.pt', 'application/octet-stream')).toEqual([]);
    expect(getPreviewKinds('archive.zip', 'application/zip')).toEqual([]);
  });
});

describe('getPreviewMime', () => {
  it('keeps a specific stored mime type', () => {
    expect(getPreviewMime('photo.png', 'image/png')).toBe('image/png');
  });

  it('infers mime from extension when stored type is octet-stream', () => {
    expect(getPreviewMime('photo.png', 'application/octet-stream')).toBe('image/png');
    expect(getPreviewMime('clip.mov', '')).toBe('video/quicktime');
    // 트윈 모델·평면도. 뷰어는 없지만 파일 정보가 무엇인지는 말해야 한다.
    expect(getPreviewMime('hall.glb', '')).toBe('model/gltf-binary');
    expect(getPreviewMime('floor.dxf', 'application/octet-stream')).toBe(
      'image/vnd.dxf'
    );
  });

  it('falls back to octet-stream for unknown extensions', () => {
    expect(getPreviewMime('model.pt', '')).toBe('application/octet-stream');
  });
});

describe('parseCsv', () => {
  it('parses simple rows', () => {
    expect(parseCsv('a,b,c\n1,2,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('handles quoted fields with delimiters and escaped quotes', () => {
    expect(parseCsv('"a,b","say ""hi"""\nplain,2')).toEqual([
      ['a,b', 'say "hi"'],
      ['plain', '2'],
    ]);
  });

  it('handles CRLF line endings and trailing newline', () => {
    expect(parseCsv('a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('handles newlines inside quoted fields', () => {
    expect(parseCsv('"line1\nline2",x')).toEqual([['line1\nline2', 'x']]);
  });

  it('supports tab delimiter', () => {
    expect(parseCsv('a\tb\n1\t2', '\t')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('detectDelimiter', () => {
  it('always uses tabs for .tsv', () => {
    expect(detectDelimiter('a,b,c', 'tsv')).toBe('\t');
  });

  it('picks the separator that actually appears', () => {
    expect(detectDelimiter('name;age;city', 'csv')).toBe(';');
    expect(detectDelimiter('name\tage', 'csv')).toBe('\t');
    expect(detectDelimiter('name,age', 'csv')).toBe(',');
  });

  it('falls back to a comma when nothing separates', () => {
    expect(detectDelimiter('single', 'csv')).toBe(',');
  });
});
