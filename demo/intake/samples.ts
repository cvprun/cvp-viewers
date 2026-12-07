import type {DemoSampleSet} from '~/intake/demo-samples';

/**
 * 데모 견본(`public/samples/`). `formats` 는 `scripts/samples.mjs` 가 직접 만든 파일이고, 나머지는 공개 자료다.
 * 출처 · 라이선스 · 바꾼 것은 `public/samples/LICENSES.md` 에 있다.
 */
export const DEMO_SAMPLES: readonly DemoSampleSet[] = [
  {
    id: 'formats',
    name: 'Format tour',
    files: [
      'formats/notes.txt',
      'formats/README',
      'formats/data.json',
      'formats/table.csv',
      'formats/summarise.py',
      'formats/shapes.svg',
      'formats/pattern.png',
      'formats/fractal.jpg',
      'formats/gradient.webp',
      'formats/life.gif',
      'formats/clip.webm',
      'formats/tone.ogg',
      'formats/document.pdf',
      'formats/torus.ply',
      'formats/bytes.bin',
      'formats/bundle.zip',
    ],
    bytes: 532_030,
    thumb: 'formats/thumbs/formats.png',
    license: 'CC0 1.0',
    source: 'https://github.com/cvprun/cvp-viewers/blob/main/scripts/samples.mjs',
  },
  {
    id: 'occupancy',
    name: 'UCI Occupancy Detection',
    files: ['occupancy/occupancy-test.parquet', 'occupancy/occupancy.cvp.json'],
    bytes: 75_170,
    thumb: 'occupancy/thumbs/occupancy.png',
    license: 'CC BY 4.0',
    source: 'https://archive.ics.uci.edu/dataset/357/occupancy+detection',
  },
  {
    id: 'avocado',
    name: 'glTF Avocado',
    files: ['avocado/avocado.glb'],
    bytes: 638_020,
    thumb: 'avocado/thumbs/avocado.jpg',
    license: 'CC0 1.0',
    source:
      'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Avocado',
  },
  {
    id: 'righteous',
    name: 'Righteous',
    files: ['righteous/Righteous-Regular.ttf', 'righteous/OFL.txt'],
    bytes: 47_536,
    thumb: 'righteous/thumbs/righteous.png',
    license: 'SIL OFL 1.1',
    source: 'https://fonts.google.com/specimen/Righteous',
  },
];
