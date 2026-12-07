/**
 * 스토리가 쓰는 그림 · 소리 · 영상을 그 자리에서 만든다. 바깥 호스트의 견본을 걸면 그 호스트가 막히거나
 * 사라질 때 스토리가 빈 화면이 되고, 보는 사람의 주소가 그 호스트에 남는다.
 */

/** 크기를 알아보기 쉬운 시험 패턴(격자 · 대각선 · 크기 글자)의 SVG 데이터 주소. */
export function patternImage(
  width: number,
  height: number,
  label = `${width}×${height}`
) {
  const step = Math.max(8, Math.round(Math.min(width, height) / 8));
  const font = Math.max(10, Math.round(Math.min(width, height) / 6));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#16a34a"/></linearGradient>
<pattern id="p" width="${step}" height="${step}" patternUnits="userSpaceOnUse"><path d="M ${step} 0 L 0 0 0 ${step}" fill="none" stroke="#ffffff" stroke-opacity="0.35"/></pattern>
</defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<rect width="100%" height="100%" fill="url(#p)"/>
<path d="M0 0L${width} ${height}M${width} 0L0 ${height}" stroke="#ffffff" stroke-opacity="0.6" stroke-width="2"/>
<text x="50%" y="50%" fill="#ffffff" font-family="sans-serif" font-size="${font}" text-anchor="middle" dominant-baseline="middle">${label}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** 사인파 소리의 WAV(16비트 · 모노) Blob 주소. */
export function toneWav(seconds = 3, frequency = 440, sampleRate = 8000): string {
  const samples = Math.round(seconds * sampleRate);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    const fade = Math.min(1, i / 400, (samples - i) / 400);
    const value = Math.sin((2 * Math.PI * frequency * i) / sampleRate) * 0.3 * fade;
    view.setInt16(44 + i * 2, Math.round(value * 0x7fff), true);
  }
  return URL.createObjectURL(new Blob([buffer], {type: 'audio/wav'}));
}

/**
 * 움직이는 시험 패턴을 캔버스에 그려 녹화한 WebM 의 Blob 주소. 녹화가 실시간이므로 `seconds` 만큼 걸린다.
 * 스토리의 `loaders` 에서 부른다.
 */
export async function recordClip(
  seconds = 2,
  width = 320,
  height = 180
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('2D 캔버스를 쓸 수 없다');
  }
  const recorder = new MediaRecorder(canvas.captureStream(30), {
    mimeType: 'video/webm',
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = event => chunks.push(event.data);
  const stopped = new Promise<void>(resolve => {
    recorder.onstop = () => resolve();
  });

  const started = performance.now();
  let frame = 0;
  const draw = () => {
    const t = (performance.now() - started) / 1000;
    context.fillStyle = '#0f172a';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#38bdf8';
    const x = ((t / seconds) * (width + 40)) % (width + 40);
    context.fillRect(x - 40, height / 2 - 20, 40, 40);
    context.fillStyle = '#ffffff';
    context.font = '16px sans-serif';
    context.fillText(`${t.toFixed(1)} s`, 12, 24);
    frame = requestAnimationFrame(draw);
  };
  draw();
  recorder.start();
  await new Promise(resolve => setTimeout(resolve, seconds * 1000));
  recorder.stop();
  await stopped;
  cancelAnimationFrame(frame);
  return URL.createObjectURL(new Blob(chunks, {type: 'video/webm'}));
}

/** 바이트를 Blob 주소로. pdf.js 처럼 주소로 받는 pane 에 준다. */
export function blobUrl(bytes: Uint8Array<ArrayBuffer>, type: string): string {
  return URL.createObjectURL(new Blob([bytes], {type}));
}

/** 색을 칠한 토러스 매듭 하나를 GLB 로 내보낸다. three 를 늦게 읽으므로 스토리의 `loaders` 에서 부른다. */
export async function makeGlb(): Promise<ArrayBuffer> {
  const [THREE, {GLTFExporter}] = await Promise.all([
    import('three'),
    import('three/addons/exporters/GLTFExporter.js'),
  ]);
  const scene = new THREE.Scene();
  const knot = new THREE.Mesh(
    new THREE.TorusKnotGeometry(1, 0.32, 128, 16),
    new THREE.MeshStandardMaterial({color: 0x2563eb, roughness: 0.4, metalness: 0.1})
  );
  scene.add(knot);
  const result = await new GLTFExporter().parseAsync(scene, {binary: true});
  if (!(result instanceof ArrayBuffer)) {
    throw new Error('GLB 가 아닌 결과가 왔다');
  }
  return result;
}
