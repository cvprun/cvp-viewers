/**
 * 견본 파일을 코드로 만든다: 작은 PDF(벡터 도형만) · 색 있는 점 PLY(ASCII) · PCD(ASCII · 이진) · 상자 하나의
 * STEP(AP214) · B-스플라인 곡면 하나의 IGES · ZIP(무압축, 또는 부르는 쪽이 준 deflate) · TAR · 그림을 박은 사각형
 * GLB · 한 매듭(`makeKnotMesh`)의 glTF · GLB · OBJ · STL · DAE · 3MF · FBX · 작은 wasm. 스토리 · 브라우저 스모크 ·
 * 데모 견본(`scripts/samples.mjs`) · E2E 준비물(`e2e-tests/files/make.mjs`)이 같은 것을 쓴다. 바깥 자료를 들이지 않아
 * 라이선스가 따로 없다. 다른 모듈을 가져오지 않는다 — Node 가 타입만 지우고 바로 읽는다(`scripts/*.mjs`).
 */

const encoder = new TextEncoder();

function bytesOf(text: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(text);
}

/**
 * 쪽마다 색 띠와 쪽 번호만큼의 막대를 그린 PDF. 글자를 쓰지 않는다 — 표준 글꼴을 쓰면 pdf.js 가 글꼴 자료를
 * 따로 받으려 하고 그 경고가 스모크의 콘솔에 남는다.
 */
export function makePdf(pages = 2): Uint8Array<ArrayBuffer> {
  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1: 카탈로그, 2: 쪽 묶음, 그 뒤로 쪽마다 [쪽, 내용].
  for (let i = 0; i < pages; i++) {
    const pageId = 3 + i * 2;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    const hue = [
      [0.15, 0.39, 0.92],
      [0.09, 0.64, 0.29],
      [0.92, 0.35, 0.05],
    ][i % 3];
    const bars = Array.from(
      {length: i + 1},
      (_, b) => `${72 + b * 40} 560 24 120 re f`
    ).join('\n');
    const stream = [
      `${hue[0]} ${hue[1]} ${hue[2]} rg`,
      '0 742 612 50 re f',
      '0.2 0.2 0.2 rg',
      bars,
      '0.5 w 0.6 0.6 0.6 RG',
      ...Array.from(
        {length: 10},
        (_, l) => `72 ${480 - l * 36} m 540 ${480 - l * 36} l S`
      ),
    ].join('\n');
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << >> >>`;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  }
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pages} >>`;

  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return bytesOf(body);
}

/** 색이 높이를 따라 바뀌는 원환면(torus) 위의 점들. ASCII PLY 다. */
export function makePly(count = 4000): Uint8Array<ArrayBuffer> {
  const lines = [
    'ply',
    'format ascii 1.0',
    `element vertex ${count}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'end_header',
  ];
  // 피보나치 격자로 고르게 흩는다. 난수를 쓰지 않아 매번 같은 파일이 나온다.
  const phi = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < count; i++) {
    const u = 2 * Math.PI * ((i * phi) % 1);
    const v = (2 * Math.PI * i) / count - Math.PI;
    const x = (1 + 0.35 * Math.cos(v)) * Math.cos(u);
    const y = (1 + 0.35 * Math.cos(v)) * Math.sin(u);
    const z = 0.35 * Math.sin(v);
    const t = (z + 0.35) / 0.7;
    const red = Math.round(40 + 215 * t);
    const green = Math.round(120 + 80 * (1 - Math.abs(t - 0.5) * 2));
    const blue = Math.round(255 - 215 * t);
    lines.push(
      `${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)} ${red} ${green} ${blue}`
    );
  }
  return bytesOf(`${lines.join('\n')}\n`);
}

type Vec3 = readonly [number, number, number];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** STEP 의 실수는 소수점이 있어야 한다(`10.` · `0.5`). */
function real(n: number): string {
  return Number.isInteger(n) ? `${n}.` : String(n);
}

/**
 * 가로 · 세로 · 높이가 `size` mm 인 상자 하나의 STEP(AP214, `MANIFOLD_SOLID_BREP`). 꼭짓점 8 · 모서리 12 · 면 6 이고
 * 면마다 바깥을 향하는 평면이다. occt-import-js(XCAF 읽기)가 제품 구조를 따라 모양을 찾으므로 제품 정의도 함께 적는다.
 */
export function makeBoxStep(size = 20): Uint8Array<ArrayBuffer> {
  const lines: string[] = [];
  let next = 1;
  const add = (entity: string) => {
    const id = next++;
    lines.push(`#${id}=${entity};`);
    return `#${id}`;
  };
  const point = (p: Vec3) => add(`CARTESIAN_POINT('',(${p.map(real).join(',')}))`);
  const direction = (d: Vec3) => add(`DIRECTION('',(${d.map(real).join(',')}))`);

  const corners: Vec3[] = Array.from({length: 8}, (_, i) => [
    (i & 1) * size,
    ((i >> 1) & 1) * size,
    ((i >> 2) & 1) * size,
  ]);
  const vertices = corners.map(c => add(`VERTEX_POINT('',${point(c)})`));

  const edges = new Map<string, string>();
  const edge = (a: number, b: number) => {
    const [lo, hi] = a < b ? [a, b] : [b, a];
    const key = `${lo}-${hi}`;
    let id = edges.get(key);
    if (!id) {
      const delta = sub(corners[hi], corners[lo]);
      const length = Math.hypot(...delta);
      const unit = delta.map(n => n / length) as unknown as Vec3;
      const line = add(
        `LINE('',${point(corners[lo])},${add(`VECTOR('',${direction(unit)},${real(length)})`)})`
      );
      id = add(`EDGE_CURVE('',${vertices[lo]},${vertices[hi]},${line},.T.)`);
      edges.set(key, id);
    }
    return {id, forward: a < b};
  };

  // 면: [바깥 법선, 네 꼭짓점]. 꼭짓점의 돌림 방향은 아래에서 법선에 맞춘다.
  const faces: [Vec3, number[]][] = [
    [
      [0, 0, -1],
      [0, 1, 3, 2],
    ],
    [
      [0, 0, 1],
      [4, 5, 7, 6],
    ],
    [
      [0, -1, 0],
      [0, 1, 5, 4],
    ],
    [
      [0, 1, 0],
      [2, 3, 7, 6],
    ],
    [
      [-1, 0, 0],
      [0, 2, 6, 4],
    ],
    [
      [1, 0, 0],
      [1, 3, 7, 5],
    ],
  ];
  const faceIds = faces.map(([normal, ring]) => {
    const turn = cross(
      sub(corners[ring[1]], corners[ring[0]]),
      sub(corners[ring[2]], corners[ring[1]])
    );
    const loop = dot(turn, normal) > 0 ? ring : [...ring].reverse();
    const oriented = loop.map((a, i) => {
      const {id, forward} = edge(a, loop[(i + 1) % loop.length]);
      return add(`ORIENTED_EDGE('',*,*,${id},${forward ? '.T.' : '.F.'})`);
    });
    const edgeLoop = add(`EDGE_LOOP('',(${oriented.join(',')}))`);
    const bound = add(`FACE_OUTER_BOUND('',${edgeLoop},.T.)`);
    const reference: Vec3 = normal[0] === 0 ? [1, 0, 0] : [0, 1, 0];
    const placement = add(
      `AXIS2_PLACEMENT_3D('',${point(corners[loop[0]])},${direction(normal)},${direction(reference)})`
    );
    const plane = add(`PLANE('',${placement})`);
    return add(`ADVANCED_FACE('',(${bound}),${plane},.T.)`);
  });
  const shell = add(`CLOSED_SHELL('',(${faceIds.join(',')}))`);
  const solid = add(`MANIFOLD_SOLID_BREP('box',${shell})`);

  const lengthUnit = add('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
  const angleUnit = add('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
  const solidAngleUnit = add('(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT())');
  const uncertainty = add(
    `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),${lengthUnit},'distance_accuracy_value','confusion accuracy')`
  );
  const context = add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${uncertainty}))GLOBAL_UNIT_ASSIGNED_CONTEXT((${lengthUnit},${angleUnit},${solidAngleUnit}))REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`
  );
  const origin = add(
    `AXIS2_PLACEMENT_3D('',${point([0, 0, 0])},${direction([0, 0, 1])},${direction([1, 0, 0])})`
  );
  const representation = add(
    `ADVANCED_BREP_SHAPE_REPRESENTATION('box',(${solid},${origin}),${context})`
  );

  const application = add("APPLICATION_CONTEXT('automotive design')");
  add(
    `APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${application})`
  );
  const productContext = add(`PRODUCT_CONTEXT('',${application},'mechanical')`);
  const product = add(`PRODUCT('box','box','',(${productContext}))`);
  const formation = add(`PRODUCT_DEFINITION_FORMATION('','',${product})`);
  const definitionContext = add(
    `PRODUCT_DEFINITION_CONTEXT('part definition',${application},'design')`
  );
  const definition = add(
    `PRODUCT_DEFINITION('design','',${formation},${definitionContext})`
  );
  const definitionShape = add(`PRODUCT_DEFINITION_SHAPE('','',${definition})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(${definitionShape},${representation})`);

  const text = [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('box'),'2;1');",
    "FILE_NAME('box.step','2026-01-01T00:00:00',(''),(''),'','','');",
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
  return bytesOf(text);
}

const CRC_TABLE = Array.from({length: 256}, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

function u32(value: number): number[] {
  return [
    value & 0xff,
    (value >> 8) & 0xff,
    (value >> 16) & 0xff,
    (value >>> 24) & 0xff,
  ];
}

function concat(parts: readonly (Uint8Array | number[])[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/**
 * ZIP(경로 → 내용). 폴더 항목은 쓰지 않는다(경로에서 폴더가 생긴다). CRC 를 적어 다른 도구로도 풀린다. 시각은
 * 1980-01-01 로 고정해 같은 입력이면 같은 바이트다. `deflate`(raw deflate 함수)를 주면 항목을 deflate 로 줄여
 * 넣고, 주지 않으면 무압축이다 — 이 모듈은 압축기를 가져오지 않으므로 부르는 쪽이 준다(Node 의 `deflateRawSync`).
 */
export function makeZip(
  files: Record<string, string | Uint8Array>,
  deflate?: (bytes: Uint8Array) => Uint8Array
): Uint8Array<ArrayBuffer> {
  const local: (Uint8Array | number[])[] = [];
  const central: (Uint8Array | number[])[] = [];
  let offset = 0;
  let count = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    const stored = deflate ? deflate(data) : data;
    // UTF-8 플래그 · 방식(0 무압축, 8 deflate) · 시각 · 날짜 · CRC · 크기 둘 · 이름 길이 · extra 길이.
    const common = [
      ...u16(0x0800),
      ...u16(deflate ? 8 : 0),
      ...u16(0),
      ...u16(0x21),
      ...u32(crc32(data)),
      ...u32(stored.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ];
    const header = [...u32(0x04034b50), ...u16(20), ...common];
    local.push(header, name, stored);
    central.push(
      [...u32(0x02014b50), ...u16(20), ...u16(20), ...common],
      [...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)],
      name
    );
    offset += header.length + name.length + stored.length;
    count++;
  }
  const centralBytes = concat(central);
  const end = [
    ...u32(0x06054b50),
    ...u16(0),
    ...u16(0),
    ...u16(count),
    ...u16(count),
    ...u32(centralBytes.length),
    ...u32(offset),
    ...u16(0),
  ];
  return concat([...local, centralBytes, end]);
}

/**
 * 그림(PNG)을 박은 사각형 하나의 GLB(glTF 2.0 바이너리). three 의 GLTFLoader 는 박힌 그림을 `blob:` 주소로 읽으므로
 * host 의 CSP `img-src blob:` 을 확인하는 데 쓴다.
 */
export function makeTexturedGlb(png: Uint8Array): Uint8Array<ArrayBuffer> {
  const position = new Uint8Array(
    new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]).buffer
  );
  const uv = new Uint8Array(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]).buffer);
  const indices = new Uint8Array(new Uint16Array([0, 1, 2, 0, 2, 3]).buffer);
  const pad4 = (bytes: Uint8Array) =>
    concat([bytes, new Uint8Array((4 - (bytes.length % 4)) % 4)]);
  const views = [position, uv, pad4(indices), pad4(png)];
  const offsets: number[] = [];
  let at = 0;
  for (const view of views) {
    offsets.push(at);
    at += view.length;
  }
  const bin = concat(views);
  const json = {
    asset: {version: '2.0', generator: 'cvp-viewers sample-files'},
    scene: 0,
    scenes: [{nodes: [0]}],
    nodes: [{mesh: 0}],
    meshes: [
      {
        primitives: [
          {attributes: {POSITION: 0, TEXCOORD_0: 1}, indices: 2, material: 0},
        ],
      },
    ],
    materials: [
      {pbrMetallicRoughness: {baseColorTexture: {index: 0}}, doubleSided: true},
    ],
    textures: [{source: 0}],
    images: [{bufferView: 3, mimeType: 'image/png'}],
    buffers: [{byteLength: bin.length}],
    bufferViews: [
      {buffer: 0, byteOffset: offsets[0], byteLength: position.length},
      {buffer: 0, byteOffset: offsets[1], byteLength: uv.length},
      {buffer: 0, byteOffset: offsets[2], byteLength: 12},
      {buffer: 0, byteOffset: offsets[3], byteLength: png.length},
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 4,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
      {bufferView: 1, componentType: 5126, count: 4, type: 'VEC2'},
      {bufferView: 2, componentType: 5123, count: 6, type: 'SCALAR'},
    ],
  };
  const jsonText = JSON.stringify(json);
  const jsonBytes = encoder.encode(
    jsonText + ' '.repeat((4 - (jsonText.length % 4)) % 4)
  );
  const total = 12 + 8 + jsonBytes.length + 8 + bin.length;
  return concat([
    [...u32(0x46546c67), ...u32(2), ...u32(total)],
    [...u32(jsonBytes.length), ...u32(0x4e4f534a)],
    jsonBytes,
    [...u32(bin.length), ...u32(0x004e4942)],
    bin,
  ]);
}

/** 삼각형 메시. 꼭짓점마다 위치 · 법선 · 색(0–1 RGB)이 있고, 면은 꼭짓점 번호 셋이다. */
export interface SampleMesh {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

function hslToRgb(h: number, s: number, l: number): Vec3 {
  const k = (n: number) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

const normalize = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

/** 소수 넷째 자리로 줄인 수(글 형식의 크기를 줄이고 매번 같은 글이 나오게). */
const fixed = (n: number) => String(Math.round(n * 1e4) / 1e4);

/**
 * (2, 3) 토러스 매듭. 관을 따라 색이 무지개로 바뀐다. 메시 형식들(OBJ · STL · glTF · DAE · 3MF · FBX)이 같은 모양을
 * 쓴다 — 뷰어마다 같은 것이 보이는지 견주기 쉽다.
 */
export function makeKnotMesh(tubular = 96, radial = 10): SampleMesh {
  const p = 2;
  const q = 3;
  const tube = 0.3;
  const curve = (u: number): Vec3 => {
    const quOverP = (q / p) * u;
    const cs = Math.cos(quOverP);
    return [
      (2 + cs) * 0.5 * Math.cos(u),
      (2 + cs) * 0.5 * Math.sin(u),
      0.5 * Math.sin(quOverP),
    ];
  };
  const mesh: SampleMesh = {positions: [], normals: [], colors: [], indices: []};
  for (let i = 0; i <= tubular; i++) {
    const u = (i / tubular) * p * Math.PI * 2;
    const p1 = curve(u);
    const p2 = curve(u + 0.01);
    const tangent = sub(p2, p1);
    const binormal = normalize(
      cross(tangent, [p2[0] + p1[0], p2[1] + p1[1], p2[2] + p1[2]])
    );
    const normal = normalize(cross(binormal, tangent));
    const color = hslToRgb(i / tubular, 0.75, 0.55);
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      const cx = -tube * Math.cos(v);
      const cy = tube * Math.sin(v);
      const point: Vec3 = [
        p1[0] + cx * normal[0] + cy * binormal[0],
        p1[1] + cx * normal[1] + cy * binormal[1],
        p1[2] + cx * normal[2] + cy * binormal[2],
      ];
      mesh.positions.push(...point.map(n => Number(fixed(n))));
      mesh.normals.push(...normalize(sub(point, p1)).map(n => Number(fixed(n))));
      mesh.colors.push(...color.map(n => Number(fixed(n))));
    }
  }
  for (let i = 1; i <= tubular; i++) {
    for (let j = 1; j <= radial; j++) {
      const a = (radial + 1) * (i - 1) + (j - 1);
      const b = (radial + 1) * i + (j - 1);
      const c = (radial + 1) * i + j;
      const d = (radial + 1) * (i - 1) + j;
      mesh.indices.push(a, b, d, b, c, d);
    }
  }
  return mesh;
}

/** `[x, y, z, x, y, z, …]` 을 세 개씩 묶는다. */
function triples(values: readonly number[]): Vec3[] {
  return Array.from({length: values.length / 3}, (_, i) => [
    values[i * 3],
    values[i * 3 + 1],
    values[i * 3 + 2],
  ]);
}

/** Wavefront OBJ. 꼭짓점 색을 `v x y z r g b` 로 적는다(재질 파일 없이 색이 보인다). */
export function makeObj(mesh: SampleMesh): Uint8Array<ArrayBuffer> {
  const positions = triples(mesh.positions);
  const colors = triples(mesh.colors);
  const lines = ['# torus knot, cvp-viewers sample-files (CC0)', 'o knot'];
  positions.forEach((p, i) =>
    lines.push(`v ${p.map(fixed).join(' ')} ${colors[i].map(fixed).join(' ')}`)
  );
  for (const n of triples(mesh.normals)) lines.push(`vn ${n.map(fixed).join(' ')}`);
  for (const [a, b, c] of triples(mesh.indices)) {
    lines.push(`f ${a + 1}//${a + 1} ${b + 1}//${b + 1} ${c + 1}//${c + 1}`);
  }
  return bytesOf(`${lines.join('\n')}\n`);
}

/** 이진 STL(면마다 법선과 꼭짓점 셋). STL 에는 색이 없다. */
export function makeStl(mesh: SampleMesh): Uint8Array<ArrayBuffer> {
  const positions = triples(mesh.positions);
  const faces = triples(mesh.indices);
  const out = new Uint8Array(84 + faces.length * 50);
  out.set(encoder.encode('torus knot, cvp-viewers sample-files (CC0)'.padEnd(80, ' ')));
  const view = new DataView(out.buffer);
  view.setUint32(80, faces.length, true);
  faces.forEach(([a, b, c], i) => {
    const at = 84 + i * 50;
    const normal = normalize(
      cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]))
    );
    [normal, positions[a], positions[b], positions[c]].forEach((v, k) =>
      v.forEach((n, axis) => view.setFloat32(at + k * 12 + axis * 4, n, true))
    );
  });
  return out;
}

function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
}

/** glTF 2.0 의 JSON 과 이진 묶음: 위치 · 법선 · 꼭짓점 색 · 번호. `uri` 는 부르는 쪽이 정한다. */
function gltfParts(mesh: SampleMesh) {
  const position = new Uint8Array(new Float32Array(mesh.positions).buffer);
  const normal = new Uint8Array(new Float32Array(mesh.normals).buffer);
  const color = new Uint8Array(new Float32Array(mesh.colors).buffer);
  const indices = new Uint8Array(new Uint16Array(mesh.indices).buffer);
  const views = [position, normal, color, indices];
  const offsets: number[] = [];
  let at = 0;
  for (const view of views) {
    offsets.push(at);
    at += Math.ceil(view.length / 4) * 4;
  }
  const bin = new Uint8Array(at);
  views.forEach((view, i) => bin.set(view, offsets[i]));
  const count = mesh.positions.length / 3;
  const points = triples(mesh.positions);
  const json = {
    asset: {version: '2.0', generator: 'cvp-viewers sample-files'},
    scene: 0,
    scenes: [{nodes: [0]}],
    nodes: [{mesh: 0, name: 'knot'}],
    meshes: [
      {
        name: 'knot',
        primitives: [
          {attributes: {POSITION: 0, NORMAL: 1, COLOR_0: 2}, indices: 3, material: 0},
        ],
      },
    ],
    materials: [{pbrMetallicRoughness: {metallicFactor: 0.1, roughnessFactor: 0.6}}],
    buffers: [{byteLength: bin.length} as {byteLength: number; uri?: string}],
    bufferViews: views.map((view, i) => ({
      buffer: 0,
      byteOffset: offsets[i],
      byteLength: view.length,
      target: i === 3 ? 34963 : 34962,
    })),
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count,
        type: 'VEC3',
        min: [0, 1, 2].map(k => Math.min(...points.map(p => p[k]))),
        max: [0, 1, 2].map(k => Math.max(...points.map(p => p[k]))),
      },
      {bufferView: 1, componentType: 5126, count, type: 'VEC3'},
      {bufferView: 2, componentType: 5126, count, type: 'VEC3'},
      {bufferView: 3, componentType: 5123, count: mesh.indices.length, type: 'SCALAR'},
    ],
  };
  return {json, bin};
}

/** glTF 2.0 JSON. 버퍼를 `data:` 주소로 박아 파일 하나로 열린다. */
export function makeGltf(mesh: SampleMesh): Uint8Array<ArrayBuffer> {
  const {json, bin} = gltfParts(mesh);
  json.buffers[0].uri = `data:application/octet-stream;base64,${base64(bin)}`;
  return bytesOf(`${JSON.stringify(json, null, 2)}\n`);
}

/** glTF 2.0 바이너리(GLB). `makeGltf` 와 같은 장면을 JSON 덩어리와 이진 덩어리로 담는다. */
export function makeGlb(mesh: SampleMesh): Uint8Array<ArrayBuffer> {
  const {json, bin} = gltfParts(mesh);
  const text = JSON.stringify(json);
  const jsonBytes = encoder.encode(text + ' '.repeat((4 - (text.length % 4)) % 4));
  const total = 12 + 8 + jsonBytes.length + 8 + bin.length;
  return concat([
    [...u32(0x46546c67), ...u32(2), ...u32(total)],
    [...u32(jsonBytes.length), ...u32(0x4e4f534a)],
    jsonBytes,
    [...u32(bin.length), ...u32(0x004e4942)],
    bin,
  ]);
}

/** COLLADA 1.4.1(`.dae`). 위치 · 법선 · 색을 한 번호로 묶은 삼각형 목록이고, 재질은 파랑이다(three 의 ColladaLoader 는 꼭짓점 색보다 재질 색을 쓴다). */
export function makeDae(mesh: SampleMesh): Uint8Array<ArrayBuffer> {
  const count = mesh.positions.length / 3;
  const source = (id: string, values: readonly number[], params: string) =>
    [
      `        <source id="${id}">`,
      `          <float_array id="${id}-array" count="${values.length}">${values.map(fixed).join(' ')}</float_array>`,
      '          <technique_common>',
      `            <accessor source="#${id}-array" count="${count}" stride="3">${[
        ...params,
      ]
        .map(name => `<param name="${name}" type="float"/>`)
        .join('')}</accessor>`,
      '          </technique_common>',
      '        </source>',
    ].join('\n');
  const text = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">',
    '  <asset>',
    '    <contributor><authoring_tool>cvp-viewers sample-files (CC0)</authoring_tool></contributor>',
    '    <created>2026-01-01T00:00:00</created>',
    '    <modified>2026-01-01T00:00:00</modified>',
    '    <unit name="meter" meter="1"/>',
    '    <up_axis>Y_UP</up_axis>',
    '  </asset>',
    '  <library_effects>',
    '    <effect id="knot-effect"><profile_COMMON><technique sid="common"><lambert><diffuse><color sid="diffuse">0.15 0.39 0.92 1</color></diffuse></lambert></technique></profile_COMMON></effect>',
    '  </library_effects>',
    '  <library_materials>',
    '    <material id="knot-material" name="knot"><instance_effect url="#knot-effect"/></material>',
    '  </library_materials>',
    '  <library_geometries>',
    '    <geometry id="knot-mesh" name="knot">',
    '      <mesh>',
    source('knot-positions', mesh.positions, 'XYZ'),
    source('knot-normals', mesh.normals, 'XYZ'),
    source('knot-colors', mesh.colors, 'RGB'),
    '        <vertices id="knot-vertices"><input semantic="POSITION" source="#knot-positions"/></vertices>',
    `        <triangles material="material" count="${mesh.indices.length / 3}">`,
    '          <input semantic="VERTEX" source="#knot-vertices" offset="0"/>',
    '          <input semantic="NORMAL" source="#knot-normals" offset="0"/>',
    '          <input semantic="COLOR" source="#knot-colors" offset="0"/>',
    `          <p>${mesh.indices.join(' ')}</p>`,
    '        </triangles>',
    '      </mesh>',
    '    </geometry>',
    '  </library_geometries>',
    '  <library_visual_scenes>',
    '    <visual_scene id="scene" name="scene">',
    '      <node id="knot" name="knot">',
    '        <instance_geometry url="#knot-mesh"><bind_material><technique_common><instance_material symbol="material" target="#knot-material"/></technique_common></bind_material></instance_geometry>',
    '      </node>',
    '    </visual_scene>',
    '  </library_visual_scenes>',
    '  <scene><instance_visual_scene url="#scene"/></scene>',
    '</COLLADA>',
    '',
  ].join('\n');
  return bytesOf(text);
}

/** 3MF(3D 인쇄 묶음, 무압축 ZIP). 단위는 mm 이고 재질 하나(주황)를 입힌다. */
export function make3mf(mesh: SampleMesh, scale = 20): Uint8Array<ArrayBuffer> {
  const vertices = triples(mesh.positions)
    .map(
      ([x, y, z]) =>
        `<vertex x="${fixed(x * scale)}" y="${fixed(y * scale)}" z="${fixed(z * scale)}"/>`
    )
    .join('');
  const triangles = triples(mesh.indices)
    .map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`)
    .join('');
  return makeZip({
    '[Content_Types].xml':
      '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>\n',
    '_rels/.rels':
      '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>\n',
    '3D/3dmodel.model': [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
      '<metadata name="Title">torus knot</metadata>',
      '<metadata name="Designer">cvp-viewers sample-files (CC0)</metadata>',
      '<resources>',
      '<basematerials id="1"><base name="orange" displaycolor="#F97316FF"/></basematerials>',
      `<object id="2" type="model" pid="1" pindex="0"><mesh><vertices>${vertices}</vertices><triangles>${triangles}</triangles></mesh></object>`,
      '</resources>',
      '<build><item objectid="2"/></build>',
      '</model>',
      '',
    ].join('\n'),
  });
}

/** ASCII FBX 7.4. 기하 하나와 그것을 단 모델 하나, 꼭짓점 법선 · 색이 있다. */
export function makeFbx(mesh: SampleMesh): Uint8Array<ArrayBuffer> {
  const polygon = triples(mesh.indices).flatMap(([a, b, c]) => [a, b, -(c + 1)]);
  const rgba = triples(mesh.colors).flatMap(c => [...c, 1]);
  const array = (name: string, values: readonly (number | string)[], indent: string) =>
    [
      `${indent}${name}: *${values.length} {`,
      `${indent}\ta: ${values.join(',')}`,
      `${indent}}`,
    ].join('\n');
  const text = [
    '; FBX 7.4.0 project file',
    '; torus knot, cvp-viewers sample-files (CC0)',
    '; ----------------------------------------------------',
    '',
    'FBXHeaderExtension:  {',
    '\tFBXHeaderVersion: 1003',
    '\tFBXVersion: 7400',
    '\tCreator: "cvp-viewers sample-files"',
    '}',
    'GlobalSettings:  {',
    '\tVersion: 1000',
    '\tProperties70:  {',
    '\t\tP: "UpAxis", "int", "Integer", "",1',
    '\t\tP: "UpAxisSign", "int", "Integer", "",1',
    '\t\tP: "FrontAxis", "int", "Integer", "",2',
    '\t\tP: "FrontAxisSign", "int", "Integer", "",1',
    '\t\tP: "CoordAxis", "int", "Integer", "",0',
    '\t\tP: "CoordAxisSign", "int", "Integer", "",1',
    '\t\tP: "UnitScaleFactor", "double", "Number", "",1',
    '\t}',
    '}',
    'Objects:  {',
    '\tGeometry: 1000, "Geometry::knot", "Mesh" {',
    array('Vertices', mesh.positions.map(fixed), '\t\t'),
    array('PolygonVertexIndex', polygon, '\t\t'),
    '\t\tGeometryVersion: 124',
    '\t\tLayerElementNormal: 0 {',
    '\t\t\tVersion: 101',
    '\t\t\tName: ""',
    '\t\t\tMappingInformationType: "ByVertice"',
    '\t\t\tReferenceInformationType: "Direct"',
    array('Normals', mesh.normals.map(fixed), '\t\t\t'),
    '\t\t}',
    '\t\tLayerElementColor: 0 {',
    '\t\t\tVersion: 101',
    '\t\t\tName: ""',
    '\t\t\tMappingInformationType: "ByVertice"',
    '\t\t\tReferenceInformationType: "Direct"',
    array('Colors', rgba.map(fixed), '\t\t\t'),
    '\t\t}',
    '\t\tLayer: 0 {',
    '\t\t\tVersion: 100',
    '\t\t\tLayerElement:  {',
    '\t\t\t\tType: "LayerElementNormal"',
    '\t\t\t\tTypedIndex: 0',
    '\t\t\t}',
    '\t\t\tLayerElement:  {',
    '\t\t\t\tType: "LayerElementColor"',
    '\t\t\t\tTypedIndex: 0',
    '\t\t\t}',
    '\t\t}',
    '\t}',
    '\tModel: 2000, "Model::knot", "Mesh" {',
    '\t\tVersion: 232',
    '\t\tProperties70:  {',
    '\t\t}',
    '\t\tShading: T',
    '\t\tCulling: "CullingOff"',
    '\t}',
    '}',
    'Connections:  {',
    '\tC: "OO",2000,0',
    '\tC: "OO",1000,2000',
    '}',
    '',
  ].join('\n');
  return bytesOf(text);
}

/**
 * IGES 5.3 의 B-스플라인 곡면(엔티티 128) 하나: 물결치는 50 mm 판. 줄은 80 칸이고 칸 73 이 구역(S · G · D · P · T),
 * 74–80 이 줄 번호다.
 */
export function makeIgesSurface(): Uint8Array<ArrayBuffer> {
  const n = 6;
  const degree = 3;
  const knots = [0, 0, 0, 0, 1, 2, 3, 3, 3, 3];
  const points: number[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 50;
      const y = (j / (n - 1)) * 50;
      const z =
        8 * Math.sin((i / (n - 1)) * Math.PI * 2) * Math.cos((j / (n - 1)) * Math.PI);
      points.push(x, y, Math.round(z * 1e4) / 1e4);
    }
  }
  const line = (text: string, section: string, seq: number) =>
    `${text.padEnd(72)}${section}${String(seq).padStart(7)}`;
  /** 매개변수를 구분자 뒤에서만 끊어 `width` 칸 줄로 채운다. */
  const fill = (tokens: readonly string[], width: number) => {
    const rows: string[] = [];
    let row = '';
    tokens.forEach((token, i) => {
      const piece = token + (i === tokens.length - 1 ? ';' : ',');
      if (row.length + piece.length > width) {
        rows.push(row);
        row = '';
      }
      row += piece;
    });
    rows.push(row);
    return rows;
  };
  const hollerith = (s: string) => `${s.length}H${s}`;
  const date = hollerith('20260101.000000');

  const start = [line('Wavy B-spline surface, cvp-viewers sample-files (CC0)', 'S', 1)];
  const global = fill(
    [
      '1H,',
      '1H;',
      hollerith('cvp-viewers'),
      hollerith('surface.igs'),
      hollerith('cvp-viewers sample-files'),
      hollerith('1.0'),
      '32',
      '38',
      '6',
      '308',
      '15',
      hollerith('cvp-viewers'),
      '1.',
      '2',
      hollerith('MM'),
      '1',
      '0.1',
      date,
      '1.E-06',
      '100.',
      hollerith('cvp-viewers'),
      hollerith('cvp-viewers'),
      '11',
      '0',
      date,
    ],
    72
  ).map((row, i) => line(row, 'G', i + 1));
  const params = fill(
    [
      '128',
      String(n - 1),
      String(n - 1),
      String(degree),
      String(degree),
      '0',
      '0',
      '1',
      '0',
      '0',
      ...knots.map(real),
      ...knots.map(real),
      ...Array.from({length: n * n}, () => '1.'),
      ...points.map(real),
      '0.',
      '3.',
      '0.',
      '3.',
    ],
    64
  ).map(
    (row, i) => `${row.padEnd(64)} ${'1'.padStart(7)}P${String(i + 1).padStart(7)}`
  );
  const field = (value: string | number) => String(value).padStart(8);
  const directory = [
    line([128, 1, 0, 0, 0, 0, 0, 0, '00000000'].map(field).join(''), 'D', 1),
    line(
      [128, 0, 0, params.length, 0, '', '', 'SURFACE', 0].map(field).join(''),
      'D',
      2
    ),
  ];
  const terminate = line(
    `S${String(start.length).padStart(7)}G${String(global.length).padStart(7)}D${String(directory.length).padStart(7)}P${String(params.length).padStart(7)}`,
    'T',
    1
  );
  return bytesOf(
    `${[...start, ...global, ...directory, ...params, terminate].join('\n')}\n`
  );
}

/**
 * PCD v0.7 점군. `ascii` 는 색이 위도를 따라 바뀌는 구, `binary` 는 높이로 색을 칠한 물결 지형이다. 색은 PCL 처럼
 * `rgb` 한 칸(부호 없는 32 비트, 0x00RRGGBB)에 담는다.
 */
export function makePcd(data: 'ascii' | 'binary'): Uint8Array<ArrayBuffer> {
  const points: {x: number; y: number; z: number; rgb: number}[] = [];
  const pack = ([r, g, b]: Vec3) =>
    (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
  if (data === 'ascii') {
    const count = 2500;
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count;
      const r = Math.sqrt(1 - y * y);
      const theta = Math.PI * (3 - Math.sqrt(5)) * i;
      points.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        rgb: pack(hslToRgb((y + 1) / 2.4, 0.8, 0.55)),
      });
    }
  } else {
    const side = 100;
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        const x = i / (side - 1) - 0.5;
        const y = j / (side - 1) - 0.5;
        const z =
          0.08 * Math.sin(x * 12) * Math.cos(y * 9) + 0.04 * Math.sin((x + y) * 25);
        points.push({x, y, z, rgb: pack(hslToRgb(0.66 - (z + 0.12) * 2.5, 0.7, 0.5))});
      }
    }
  }
  const header = [
    '# .PCD v0.7 - Point Cloud Data file format',
    `# ${data === 'ascii' ? 'sphere' : 'wave terrain'}, cvp-viewers sample-files (CC0)`,
    'VERSION 0.7',
    'FIELDS x y z rgb',
    'SIZE 4 4 4 4',
    'TYPE F F F U',
    'COUNT 1 1 1 1',
    `WIDTH ${points.length}`,
    'HEIGHT 1',
    'VIEWPOINT 0 0 0 1 0 0 0',
    `POINTS ${points.length}`,
    `DATA ${data}`,
    '',
  ].join('\n');
  if (data === 'ascii') {
    return bytesOf(
      header +
        points
          .map(p => `${fixed(p.x)} ${fixed(p.y)} ${fixed(p.z)} ${p.rgb}`)
          .join('\n') +
        '\n'
    );
  }
  const head = encoder.encode(header);
  const out = new Uint8Array(head.length + points.length * 16);
  out.set(head);
  const view = new DataView(out.buffer);
  points.forEach((p, i) => {
    const at = head.length + i * 16;
    view.setFloat32(at, p.x, true);
    view.setFloat32(at + 4, p.y, true);
    view.setFloat32(at + 8, p.z, true);
    view.setUint32(at + 12, p.rgb, true);
  });
  return out;
}

/**
 * POSIX ustar TAR(경로 → 내용). 폴더 항목을 그 안의 첫 파일 앞에 쓴다. 시각은 2026-01-01 로 고정한다.
 */
export function makeTar(
  files: Record<string, string | Uint8Array>
): Uint8Array<ArrayBuffer> {
  const MTIME = 1767225600;
  const blocks: Uint8Array[] = [];
  const octal = (value: number, width: number) =>
    value.toString(8).padStart(width - 1, '0') + '\0';
  const header = (path: string, size: number, dir: boolean) => {
    const block = new Uint8Array(512);
    const put = (text: string, at: number) => block.set(encoder.encode(text), at);
    put(path, 0);
    put(octal(dir ? 0o755 : 0o644, 8), 100);
    put(octal(0, 8), 108);
    put(octal(0, 8), 116);
    put(octal(size, 12), 124);
    put(octal(MTIME, 12), 136);
    put('        ', 148);
    put(dir ? '5' : '0', 156);
    put('ustar\0', 257);
    put('00', 263);
    put('cvp', 265);
    put('cvp', 297);
    const sum = block.reduce((total, byte) => total + byte, 0);
    put(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    return block;
  };
  const seen = new Set<string>();
  for (const [path, content] of Object.entries(files)) {
    const parts = path.split('/');
    for (let i = 1; i < parts.length; i++) {
      const dir = `${parts.slice(0, i).join('/')}/`;
      if (!seen.has(dir)) {
        seen.add(dir);
        blocks.push(header(dir, 0, true));
      }
    }
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    blocks.push(
      header(path, data.length, false),
      data,
      new Uint8Array((512 - (data.length % 512)) % 512)
    );
  }
  blocks.push(new Uint8Array(1024));
  return concat(blocks);
}

/** 부호 없는 LEB128(WebAssembly 의 길이 · 번호). */
function leb128(value: number): number[] {
  const out: number[] = [];
  do {
    let byte = value & 0x7f;
    value >>>= 7;
    if (value !== 0) byte |= 0x80;
    out.push(byte);
  } while (value !== 0);
  return out;
}

/**
 * 작은 WebAssembly 모듈: `add(i32, i32) -> i32` 와 메모리 한 쪽을 내보내고, 메모리 앞에 인사말을 넣는다. 헥스
 * 뷰어로 보면 마법 수(`\0asm`) · 구역 · 글자가 드러난다.
 */
export function makeWasm(): Uint8Array<ArrayBuffer> {
  const section = (id: number, body: number[]) => [id, ...leb128(body.length), ...body];
  const name = (text: string) => [...leb128(text.length), ...encoder.encode(text)];
  const greeting = [...encoder.encode('hello from a cvp-viewers sample (CC0)')];
  return new Uint8Array([
    ...[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00],
    ...section(1, [1, 0x60, 2, 0x7f, 0x7f, 1, 0x7f]),
    ...section(3, [1, 0]),
    ...section(5, [1, 0, 1]),
    ...section(7, [2, ...name('add'), 0, 0, ...name('memory'), 2, 0]),
    ...section(10, [1, 7, 0, 0x20, 0, 0x20, 1, 0x6a, 0x0b]),
    ...section(11, [1, 0, 0x41, 0, 0x0b, ...leb128(greeting.length), ...greeting]),
  ]);
}
