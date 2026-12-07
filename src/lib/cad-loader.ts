/**
 * CAD(STEP/IGES) 로더 어댑터.
 * occt-import-js(OpenCascade WASM)로 B-rep을 테셀레이션해 three.js Group으로 변환한다.
 * WASM은 lazy-load되며, 메시 로더(three addons)와 달리 무거우므로 별도 모듈로 분리한다.
 */

// occt-import-js 결과 타입 (README의 result format 기준). 패키지에 .d.ts가 없어 직접 선언한다.
interface OcctMesh {
  name?: string;
  color?: [number, number, number];
  attributes: {
    position: {array: number[]};
    normal?: {array: number[]};
  };
  index: {array: number[]};
}

interface OcctResult {
  success: boolean;
  meshes: OcctMesh[];
}

interface OcctModule {
  ReadStepFile(content: Uint8Array, params: unknown): OcctResult;
  ReadIgesFile(content: Uint8Array, params: unknown): OcctResult;
}

const CAD_EXTS: ReadonlySet<string> = new Set(['step', 'stp', 'iges', 'igs']);

export function isCadExtension(ext: string): boolean {
  return CAD_EXTS.has(ext);
}

type OcctFactory = (options: {locateFile(path: string): string}) => Promise<unknown>;

let occtPromise: Promise<OcctModule> | null = null;

/**
 * occt-import-js 의 글루(Emscripten 묶음)를 일반 `<script>` 로 붙이고 그것이 낸 전역 팩토리를 돌려준다.
 *
 * 글루를 `import('occt-import-js')` 로 가져오면 소비자의 번들러가 그 안의 Node 갈래(`require('fs' | 'path' |
 * 'crypto')`)를 읽고 "externalized for browser compatibility" 경고를 낸다. 소비자마다 그 경고를 끄는 플러그인을
 * 두게 할 수 없으므로 wasm 과 같이 `?url` 자산으로 받아 번들러가 글루를 읽지 않게 한다. 같은 출처의 스크립트라
 * CSP 는 `script-src 'self'` 로 된다.
 */
function loadGlue(src: string): Promise<OcctFactory> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      const factory = (globalThis as {occtimportjs?: OcctFactory}).occtimportjs;
      if (factory) {
        resolve(factory);
      } else {
        reject(new Error('occt-import-js 가 팩토리를 내지 않았다'));
      }
    };
    script.onerror = () =>
      reject(new Error(`occt-import-js 를 불러오지 못했다: ${src}`));
    document.head.append(script);
  });
}

async function getOcct(): Promise<OcctModule> {
  if (!occtPromise) {
    occtPromise = (async () => {
      const [{default: glueUrl}, {default: wasmUrl}] = await Promise.all([
        import('occt-import-js/dist/occt-import-js.js?url'),
        import('occt-import-js/dist/occt-import-js.wasm?url'),
      ]);
      const occtimportjs =
        (globalThis as {occtimportjs?: OcctFactory}).occtimportjs ??
        (await loadGlue(glueUrl));
      return (await occtimportjs({
        locateFile: () => wasmUrl,
      })) as OcctModule;
    })();
    // 받지 못했으면 다음에 다시 시도한다(네트워크가 잠깐 끊긴 경우).
    occtPromise.catch(() => {
      occtPromise = null;
    });
  }
  return occtPromise;
}

/**
 * STEP/IGES ArrayBuffer를 파싱해 three.js Group을 반환한다.
 * occt 결과의 각 mesh를 BufferGeometry + MeshStandardMaterial로 변환한다.
 */
export async function loadCadModel(
  ext: string,
  data: ArrayBuffer,
  THREE: typeof import('three')
): Promise<import('three').Group> {
  const occt = await getOcct();
  const content = new Uint8Array(data);

  const result =
    ext === 'iges' || ext === 'igs'
      ? occt.ReadIgesFile(content, null)
      : occt.ReadStepFile(content, null);

  if (!result.success || result.meshes.length === 0) {
    throw new Error(`Failed to parse CAD file: .${ext}`);
  }

  const group = new THREE.Group();

  for (const mesh of result.meshes) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(mesh.attributes.position.array, 3)
    );
    if (mesh.attributes.normal) {
      geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(mesh.attributes.normal.array, 3)
      );
    } else {
      geometry.computeVertexNormals();
    }
    geometry.setIndex(mesh.index.array);

    const color = mesh.color
      ? new THREE.Color(mesh.color[0], mesh.color[1], mesh.color[2])
      : new THREE.Color(0xb0b4bd);
    const material = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.2,
      roughness: 0.6,
    });

    group.add(new THREE.Mesh(geometry, material));
  }

  return group;
}
