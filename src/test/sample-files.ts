/**
 * 견본 파일을 코드로 만든다: 작은 PDF(벡터 도형만) · 색 있는 점 PLY(ASCII) · 상자 하나의 STEP(AP214).
 * 스토리 · 브라우저 스모크의 준비물(`scripts/smoke-files/`) · 데모 견본이 같은 것을 쓴다. 바깥 자료를 들이지 않아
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
