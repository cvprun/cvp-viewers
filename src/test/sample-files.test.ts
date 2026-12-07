import {describe, expect, it} from 'vitest';

import {createArchiveEntrySource, openArchive} from '@/lib/archive';
import {createBlobSource} from '@/lib/file-source';
import {
  make3mf,
  makeFbx,
  makeGlb,
  makeGltf,
  makeIgesSurface,
  makeKnotMesh,
  makeObj,
  makePcd,
  makeStl,
  makeTar,
  makeTexturedGlb,
  makeWasm,
  makeZip,
} from '@/test/sample-files';

import type {BufferGeometry, Mesh, Object3D} from 'three';

describe('makeZip', () => {
  it('writes a zip the archive reader opens, folders included', async () => {
    const bytes = makeZip({'a.txt': 'alpha', 'docs/2024/b.md': '# b'});
    const parent = createBlobSource(new Blob([bytes]), {id: 'zip', name: 'x.zip'});
    const index = await openArchive(parent);
    expect(index.entries.map(e => e.path)).toEqual(['a.txt', 'docs/2024/b.md']);
    const entry = index.entries[1];
    const source = createArchiveEntrySource({parent, index, entry});
    expect(new TextDecoder().decode(await source.readAll())).toBe('# b');
  });

  it('gives the same bytes for the same input', () => {
    expect(makeZip({'a.txt': 'x'})).toEqual(makeZip({'a.txt': 'x'}));
  });
});

describe('makeTexturedGlb', () => {
  it('writes a GLB header, a JSON chunk and the image in the binary chunk', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const glb = makeTexturedGlb(png);
    const view = new DataView(glb.buffer);
    expect(view.getUint32(0, true)).toBe(0x46546c67);
    expect(view.getUint32(8, true)).toBe(glb.length);
    const jsonLength = view.getUint32(12, true);
    const json = JSON.parse(
      new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))
    ) as {
      bufferViews: {byteOffset: number; byteLength: number}[];
      images: {bufferView: number}[];
    };
    const image = json.bufferViews[json.images[0].bufferView];
    const binStart = 20 + jsonLength + 8;
    expect([
      ...glb.subarray(
        binStart + image.byteOffset,
        binStart + image.byteOffset + image.byteLength
      ),
    ]).toEqual([...png]);
  });
});

// COLLADA 는 여기서 읽지 않는다: ColladaLoader 가 읽은 판을 콘솔에 남기고(시험 출력에 남는다), E2E 가 데모 견본의
// `knot.dae` 를 브라우저에서 연다.
describe('mesh samples', () => {
  const mesh = makeKnotMesh();
  const triangleCount = mesh.indices.length / 3;

  /** 읽은 장면의 삼각형 수(번호가 없으면 꼭짓점 셋이 한 면). */
  function triangles(object: Object3D): number {
    let total = 0;
    object.traverse(child => {
      const geometry = (child as Mesh).geometry as BufferGeometry | undefined;
      if (!geometry) return;
      total += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
    });
    return total;
  }

  it('reads back as OBJ, STL, glTF, GLB, 3MF and FBX with every face', async () => {
    const {OBJLoader} = await import('three/addons/loaders/OBJLoader.js');
    const {STLLoader} = await import('three/addons/loaders/STLLoader.js');
    const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
    const {ThreeMFLoader} = await import('three/addons/loaders/3MFLoader.js');
    const {FBXLoader} = await import('three/addons/loaders/FBXLoader.js');
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    const buffer = (bytes: Uint8Array) => bytes.slice().buffer;

    const obj = new OBJLoader().parse(text(makeObj(mesh)));
    expect(triangles(obj)).toBe(triangleCount);
    expect(
      ((obj.children[0] as Mesh).geometry as BufferGeometry).attributes.color
    ).toBeDefined();

    expect(new STLLoader().parse(buffer(makeStl(mesh))).attributes.position.count).toBe(
      triangleCount * 3
    );

    const gltf = await new GLTFLoader().parseAsync(text(makeGltf(mesh)), '');
    expect(triangles(gltf.scene)).toBe(triangleCount);
    const glb = await new GLTFLoader().parseAsync(buffer(makeGlb(mesh)), '');
    expect(triangles(glb.scene)).toBe(triangleCount);

    expect(triangles(new ThreeMFLoader().parse(buffer(make3mf(mesh))))).toBe(
      triangleCount
    );

    const fbx = new FBXLoader().parse(buffer(makeFbx(mesh)), '');
    expect(triangles(fbx)).toBe(triangleCount);
  });
});

describe('makePcd', () => {
  it.each(['ascii', 'binary'] as const)('writes %s points with colors', async data => {
    const {PCDLoader} = await import('three/addons/loaders/PCDLoader.js');
    const points = new PCDLoader().parse(makePcd(data).slice().buffer);
    expect(points.geometry.attributes.position.count).toBe(
      data === 'ascii' ? 2500 : 10_000
    );
    const colors = points.geometry.attributes.color.array;
    expect(Math.max(...colors)).toBeGreaterThan(0.5);
  });
});

describe('makeTar', () => {
  it('writes a tar the archive reader opens, folders included', async () => {
    const bytes = makeTar({'a.txt': 'alpha', 'docs/2026/b.md': '# b'});
    const parent = createBlobSource(new Blob([bytes]), {id: 'tar', name: 'x.tar'});
    const index = await openArchive(parent);
    expect(index.entries.filter(e => !e.dir).map(e => e.path)).toEqual([
      'a.txt',
      'docs/2026/b.md',
    ]);
    const entry = index.entries.find(e => e.path === 'docs/2026/b.md')!;
    const source = createArchiveEntrySource({parent, index, entry});
    expect(new TextDecoder().decode(await source.readAll())).toBe('# b');
  });
});

describe('makeZip with deflate', () => {
  it('writes deflated entries the archive reader inflates', async () => {
    const {deflateRawSync} = await import('node:zlib');
    const text = 'deflate me '.repeat(200);
    const bytes = makeZip({'a.txt': text}, data => deflateRawSync(data));
    expect(bytes.length).toBeLessThan(text.length);
    // 목차는 소스 id 로 캐시되므로 위 시험과 다른 id 를 쓴다.
    const parent = createBlobSource(new Blob([bytes]), {
      id: 'deflated-zip',
      name: 'x.zip',
    });
    const index = await openArchive(parent);
    const source = createArchiveEntrySource({parent, index, entry: index.entries[0]});
    expect(new TextDecoder().decode(await source.readAll())).toBe(text);
  });
});

describe('makeWasm', () => {
  it('compiles to a module whose add adds', async () => {
    const {instance} = await WebAssembly.instantiate(makeWasm());
    expect((instance.exports.add as (a: number, b: number) => number)(19, 23)).toBe(42);
  });
});

describe('makeIgesSurface', () => {
  it('keeps every line 80 columns wide with the section letter in column 73', () => {
    const lines = new TextDecoder().decode(makeIgesSurface()).trimEnd().split('\n');
    for (const line of lines) {
      expect(line).toHaveLength(80);
      expect('SGDPT').toContain(line[72]);
    }
    expect(lines.at(-1)).toMatch(/^S {6}1G {6}\dD {6}2P {5,6}\d+ +T {6}1$/);
  });
});
