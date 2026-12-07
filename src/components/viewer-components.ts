/**
 * 뷰어 id → 렌더링 컴포넌트.
 *
 * 매칭(`lib/viewers/registry.ts`)과 렌더링을 갈라 둔 이유: 레지스트리는 DOM 없이
 * 테스트되어야 하고, three·pdf.js 같은 무거운 번들은 실제로 그 뷰어를 열 때만
 * 내려받아야 한다. 그래서 컴포넌트 참조는 여기 lazy 로만 존재한다.
 *
 * 셸은 pane 을 마운트하기 **전에** `preloadViewer` 로 모듈을 받아 둔다. 이미
 * pane 이 표시된 상태에서 다음 pane 이 suspend 하면 React 는 이전 pane 을
 * 버리지 않고 붙들어 둔다(transition 이면 이전 화면 통째로, 아니면
 * `display:none` 으로 숨긴 채). 숨겨진 `<video>` 는 소리를 계속 낸다 — 파일을
 * 넘겼는데 이전 동영상 소리가 남던 원인이다. 모듈이 손에 있으면 교체는
 * suspend 없이 "이전 언마운트 → 다음 마운트" 한 번으로 끝난다.
 */

import {lazy} from 'react';
import type {ComponentType, LazyExoticComponent} from 'react';

import type {ViewerExtension, ViewerPaneProps} from '@/components/types';
import type {ViewerId} from '@/lib/viewers/registry';

type PaneModule = {default: ComponentType<ViewerPaneProps>};
type PaneLoader = () => Promise<PaneModule>;

export type ViewerComponent =
  LazyExoticComponent<ComponentType<ViewerPaneProps>> | ComponentType<ViewerPaneProps>;

/** 내장 뷰어의 pane. 무거운 pane(PDF · Parquet · 3D)도 이 표에서 늦게 읽는다. */
const VIEWER_LOADERS: Partial<Record<ViewerId, PaneLoader>> = {
  image: () => import('@/components/panes/ImagePane'),
  video: () => import('@/components/panes/VideoPane'),
  audio: () => import('@/components/panes/AudioPane'),
  text: () => import('@/components/panes/TextPane'),
  'json-tree': () => import('@/components/panes/JsonTreePane'),
  parquet: () => import('@/components/panes/ParquetPane'),
  pdf: () => import('@/components/panes/PdfPane'),
  pointcloud: () => import('@/components/panes/PointCloudPane'),
  model3d: () => import('@/components/panes/ModelPane'),
  csv: () => import('@/components/panes/CsvPane'),
  // SVG 소스 보기는 텍스트 뷰어를 그대로 쓴다 — 라벨만 다른 항목이다.
  'svg-source': () => import('@/components/panes/TextPane'),
  hex: () => import('@/components/panes/HexPane'),
  font: () => import('@/components/panes/FontPane'),
};

/** 그 id 의 로더. host 가 더한 뷰어가 같은 id 의 내장 뷰어를 이긴다. */
function loaderFor(
  id: ViewerId,
  extensions: readonly ViewerExtension[] = []
): PaneLoader | undefined {
  return extensions.find(ext => ext.def.id === id)?.load ?? VIEWER_LOADERS[id];
}

/**
 * 그 뷰어의 컴포넌트가 있는가. 레지스트리(판정)가 아는 뷰어 가운데 셸은 컴포넌트가 있는 후보만 고른다
 * (아카이브는 "들어가기" 라 컴포넌트가 없다).
 */
export function hasViewerComponent(
  id: ViewerId,
  extensions?: readonly ViewerExtension[]
): boolean {
  return loaderFor(id, extensions) !== undefined;
}

// 캐시는 로더 함수로 찾는다. 같은 id 라도 host 가 준 로더가 다르면 다른 pane 이다.
const lazies = new Map<
  PaneLoader,
  LazyExoticComponent<ComponentType<ViewerPaneProps>>
>();
const resolved = new Map<PaneLoader, ComponentType<ViewerPaneProps>>();
const pending = new Map<PaneLoader, Promise<void>>();

/**
 * 뷰어 모듈을 미리 받아 둔다. 받은 뒤의 `viewerComponent` 는 suspend 하지 않는
 * 실제 컴포넌트를 돌려준다. 모르는 id 는 곧바로 끝난다. host 가 더한 뷰어는
 * `extensions` 로 준다.
 */
export function preloadViewer(
  id: ViewerId,
  extensions?: readonly ViewerExtension[]
): Promise<void> {
  const load = loaderFor(id, extensions);
  if (!load || resolved.has(load)) {
    return Promise.resolve();
  }
  let task = pending.get(load);
  if (!task) {
    task = load()
      .then(module => {
        resolved.set(load, module.default);
      })
      .finally(() => {
        pending.delete(load);
      });
    pending.set(load, task);
  }
  return task;
}

/** 그 뷰어의 컴포넌트. 선적재 전이면 suspend 하는 lazy 껍데기다(셸은 선적재를 먼저 한다). */
export function viewerComponent(
  id: ViewerId,
  extensions?: readonly ViewerExtension[]
): ViewerComponent | undefined {
  const load = loaderFor(id, extensions);
  if (!load) {
    return undefined;
  }
  const ready = resolved.get(load);
  if (ready) {
    return ready;
  }
  let shell = lazies.get(load);
  if (!shell) {
    shell = lazy(load);
    lazies.set(load, shell);
  }
  return shell;
}
