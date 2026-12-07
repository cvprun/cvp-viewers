import type {DroppedFile} from '~/chrome/files';

/**
 * 빈 화면에서 바로 고르는 데모 견본. 파일은 `public/samples/` 에 있고(출처와 라이선스는
 * `public/samples/LICENSES.md`), 고르면 받아서 놓은 파일과 같은 길(`ingest`)로 넣는다. 목록은 `~/intake/samples`
 * 에 둔다. 뼈대(cvp-labeling-timeseries)의 것에서 라벨 파일 갈래를 뺐다 — 이 데모는 `.cvp.json` 도 파일로 연다.
 */
export interface DemoSampleSet {
  /** 설명 문구의 키(`demoSamples.sets.<id>`). */
  id: string;
  /** 보이는 이름. 자료의 고유 이름이라 번역하지 않는다. */
  name: string;
  /** `public/samples/` 아래의 경로. 이 경로 그대로 트리에 들어간다(첫 마디가 폴더가 된다). */
  files: readonly string[];
  /** 파일 크기의 합(카드에 보인다). 시험이 실제 파일과 맞춘다. */
  bytes: number;
  /** 카드의 미리보기 그림(`public/samples/` 아래). */
  thumb: string;
  /** 원본의 라이선스 이름과 출처 주소. */
  license: string;
  source: string;
}

export function sampleUrl(path: string): string {
  return `${import.meta.env.BASE_URL}samples/${path}`;
}

/** 묶음의 파일을 모두 받는다. 하나라도 받지 못하면 던진다. */
export function fetchSampleSet(set: DemoSampleSet): Promise<DroppedFile[]> {
  return Promise.all(
    set.files.map(async path => {
      const response = await fetch(sampleUrl(path));
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      const blob = await response.blob();
      const name = path.slice(path.lastIndexOf('/') + 1);
      return {path, file: new File([blob], name, {type: blob.type})};
    })
  );
}
