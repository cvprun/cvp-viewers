import {render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import ModelViewer from '@/components/ModelViewer';

/* eslint-disable @typescript-eslint/no-explicit-any */

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

// 씬 초기화가 끝나야 모델을 읽기 시작한다 — 쓰는 생성자만 흉내 낸다.
vi.mock('three', () => {
  const fn = () => {};
  const position = () => ({set: fn});
  function Color() {}
  function Scene(this: any) {
    this.background = null;
    this.add = fn;
    this.remove = fn;
  }
  function PerspectiveCamera(this: any) {
    this.position = position();
    this.aspect = 1;
    this.updateProjectionMatrix = fn;
  }
  function WebGLRenderer(this: any) {
    this.domElement = document.createElement('canvas');
    this.setSize = fn;
    this.setPixelRatio = fn;
    this.setClearColor = fn;
    this.render = fn;
    this.dispose = fn;
  }
  function AmbientLight() {}
  function DirectionalLight(this: any) {
    this.position = position();
  }
  function GridHelper(this: any) {
    this.visible = true;
    this.position = position();
  }
  return {
    Color,
    Scene,
    PerspectiveCamera,
    WebGLRenderer,
    AmbientLight,
    DirectionalLight,
    GridHelper,
  };
});

vi.mock('three/addons/controls/OrbitControls.js', () => {
  const fn = () => {};
  function OrbitControls(this: any) {
    this.update = fn;
    this.dispose = fn;
  }
  return {OrbitControls};
});

/** 테스트마다 GLB 파싱의 끝을 정한다 — 끝나지 않으면 읽는 중에 머문다. */
const parse = vi.hoisted(() =>
  vi.fn((_data: unknown, _path: string, _onLoad: unknown, _onError: unknown) => {})
);

vi.mock('three/addons/loaders/GLTFLoader.js', () => {
  function GLTFLoader(this: any) {
    this.parse = parse;
  }
  return {GLTFLoader};
});

describe('ModelViewer', () => {
  beforeEach(() => {
    parse.mockReset();
  });

  it('shows the empty-state key without data', () => {
    render(<ModelViewer />);
    expect(screen.getByText('fileBrowser.viewer.noFileSelected')).toBeInTheDocument();
  });

  it('labels the loading overlay with the i18n key, not an English literal', async () => {
    render(<ModelViewer data={new ArrayBuffer(8)} fileName="part.glb" />);

    expect(await screen.findByText('filePreview.loadingModel')).toBeInTheDocument();
    expect(screen.queryByText('Loading model...')).not.toBeInTheDocument();
  });

  it('heads the failure overlay with the shared load-error title', async () => {
    parse.mockImplementation((_data, _path, _onLoad, onError) => {
      (onError as (err: unknown) => void)(new Error('bad glb'));
    });
    const onError = vi.fn();
    render(
      <ModelViewer data={new ArrayBuffer(8)} fileName="part.glb" onError={onError} />
    );

    expect(await screen.findByText('common.loadError.title')).toBeInTheDocument();
    expect(screen.getByText('bad glb')).toBeInTheDocument();
    expect(screen.queryByText('Failed to load')).not.toBeInTheDocument();
    expect(onError).toHaveBeenCalledWith('bad glb');
  });
});
