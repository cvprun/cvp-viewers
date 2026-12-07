/**
 * CVP 매니페스트(`*.cvp.json`) 요약. labeling 앱들이 내보내는 형식(`classes` · `samples` · `annotations`)을 세어
 * 본다. 화면 없는 함수라 시험이 바로 부른다.
 */

export interface CvpClassSummary {
  name: string;
  color: string | null;
  geometryType: string | null;
  /** 이 클래스의 어노테이션 수. */
  annotations: number;
}

export interface CvpSummary {
  version: string | null;
  source: string | null;
  samples: number;
  annotations: number;
  classes: CvpClassSummary[];
  /** 도형 종류 → 어노테이션 수. 많은 순이다. */
  geometryTypes: [string, number][];
}

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== ''
    ? value
    : typeof value === 'number'
      ? String(value)
      : null;
}

/** CVP 매니페스트를 센다. `annotations` 배열이 없으면 매니페스트가 아니다(`null`). */
export function summarizeCvp(json: unknown): CvpSummary | null {
  const doc = record(json);
  if (!doc || !Array.isArray(doc.annotations)) return null;

  const counts = new Map<string, number>();
  const geometry = new Map<string, number>();
  for (const raw of doc.annotations) {
    const item = record(raw);
    if (!item) continue;
    const name = text(item.class_name);
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    const kind = text(item.geometry_type);
    if (kind) geometry.set(kind, (geometry.get(kind) ?? 0) + 1);
  }

  const classes: CvpClassSummary[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(doc.classes) ? doc.classes : []) {
    const cls = record(raw);
    const name = text(cls?.name);
    if (!cls || !name || seen.has(name)) continue;
    seen.add(name);
    const color = text(cls.color);
    classes.push({
      name,
      color: color && HEX_COLOR.test(color) ? color : null,
      geometryType: text(cls.geometry_type),
      annotations: counts.get(name) ?? 0,
    });
  }
  // 클래스 목록에 없는 이름도 어노테이션에 있으면 보인다.
  for (const [name, annotations] of counts) {
    if (!seen.has(name))
      classes.push({name, color: null, geometryType: null, annotations});
  }

  return {
    version: text(doc.version),
    source: text(doc.source),
    samples: Array.isArray(doc.samples) ? doc.samples.length : 0,
    annotations: doc.annotations.length,
    classes,
    geometryTypes: [...geometry].sort((a, b) => b[1] - a[1]),
  };
}
