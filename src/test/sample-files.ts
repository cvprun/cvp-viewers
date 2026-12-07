/**
 * 견본 파일을 코드로 만든다: 작은 PDF(벡터 도형만) · 색 있는 점 PLY(ASCII) · 상자 하나의 STEP(AP214) · 무압축
 * ZIP · 그림을 박은 사각형 GLB. 스토리 · 브라우저 스모크 · 데모 견본(`scripts/samples.mjs`) · E2E 준비물
 * (`e2e-tests/files/make.mjs`)이 같은 것을 쓴다. 바깥 자료를 들이지 않아 라이선스가 따로 없다. 다른 모듈을 가져오지
 * 않는다 — Node 가 타입만 지우고 바로 읽는다(`scripts/*.mjs`).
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
 * 무압축 ZIP(경로 → 내용). 폴더 항목은 쓰지 않는다(경로에서 폴더가 생긴다). CRC 를 적어 다른 도구로도 풀린다.
 * 시각은 1980-01-01 로 고정해 같은 입력이면 같은 바이트다.
 */
export function makeZip(
  files: Record<string, string | Uint8Array>
): Uint8Array<ArrayBuffer> {
  const local: (Uint8Array | number[])[] = [];
  const central: (Uint8Array | number[])[] = [];
  let offset = 0;
  let count = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = typeof content === 'string' ? encoder.encode(content) : content;
    // UTF-8 플래그 · 무압축 · 시각 · 날짜 · CRC · 크기 둘 · 이름 길이 · extra 길이.
    const common = [
      ...u16(0x0800),
      ...u16(0),
      ...u16(0),
      ...u16(0x21),
      ...u32(crc32(data)),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ];
    const header = [...u32(0x04034b50), ...u16(20), ...common];
    local.push(header, name, data);
    central.push(
      [...u32(0x02014b50), ...u16(20), ...u16(20), ...common],
      [...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)],
      name
    );
    offset += header.length + name.length + data.length;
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
