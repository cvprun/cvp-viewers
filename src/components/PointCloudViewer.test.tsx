import {render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import PointCloudViewer from '@/components/PointCloudViewer';

/* eslint-disable @typescript-eslint/no-explicit-any */

vi.mock('@/i18n/useViewersI18n', () => ({
  useViewersI18n: () => ({t: (key: string) => key}),
}));

vi.mock('three', () => {
  const fn = () => {};
  function Color() {}
  function Scene(this: any) {
    this.background = null;
    this.add = fn;
    this.remove = fn;
  }
  function PerspectiveCamera(this: any) {
    this.position = {set: fn};
    this.aspect = 1;
    this.fov = 60;
    this.updateProjectionMatrix = fn;
    this.lookAt = fn;
  }
  function WebGLRenderer(this: any) {
    this.domElement = document.createElement('canvas');
    this.setSize = fn;
    this.setPixelRatio = fn;
    this.setClearColor = fn;
    this.render = fn;
    this.dispose = fn;
  }
  function BufferAttribute() {}
  function PointsMaterial(this: any) {
    this.size = 1;
    this.vertexColors = false;
    this.needsUpdate = false;
    this.color = {set: fn};
    this.dispose = fn;
  }
  function Points(this: any) {
    this.geometry = {
      dispose: fn,
      computeBoundingBox: fn,
      boundingBox: {
        getCenter: (v: unknown) => v,
        getSize: (v: unknown) => v,
      },
      setAttribute: fn,
      attributes: {position: {count: 100, getY: () => 0}},
    };
    this.material = {size: 1, dispose: fn};
  }
  function Vector3(this: any) {
    this.x = 0;
    this.y = 0;
    this.z = 0;
  }
  return {
    Color,
    Scene,
    PerspectiveCamera,
    WebGLRenderer,
    BufferAttribute,
    PointsMaterial,
    Points,
    Vector3,
  };
});

vi.mock('three/addons/controls/OrbitControls.js', () => {
  const fn = () => {};
  function OrbitControls(this: any) {
    this.enableDamping = false;
    this.dampingFactor = 0;
    this.update = fn;
    this.dispose = fn;
  }
  return {OrbitControls};
});

vi.mock('three/addons/loaders/PLYLoader.js', () => {
  const fn = () => {};
  function PLYLoader(this: any) {
    this.parse = () => ({
      dispose: fn,
      computeBoundingBox: fn,
      boundingBox: {
        getCenter: (v: unknown) => v,
        getSize: (v: unknown) => v,
      },
      setAttribute: fn,
      attributes: {position: {count: 500, getY: () => 0}},
    });
  }
  return {PLYLoader};
});

// PCD 로더 조각은 끝내 오지 않는다 — 읽는 중의 가림막을 붙잡아 두고 본다.
vi.mock('three/addons/loaders/PCDLoader.js', () => new Promise<never>(() => {}));

describe('PointCloudViewer', () => {
  let errorSpy: any;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('renders without data and shows empty state', () => {
    render(<PointCloudViewer />);
    expect(screen.getByText('fileBrowser.viewer.noFileSelected')).toBeInTheDocument();
  });

  it('does not show empty state when data is provided', async () => {
    render(<PointCloudViewer data={new ArrayBuffer(100)} fileName="cloud.ply" />);
    await waitFor(() => {
      expect(
        screen.queryByText('fileBrowser.viewer.noFileSelected')
      ).not.toBeInTheDocument();
    });
  });

  it('shows error overlay when WebGL init fails in test environment', async () => {
    render(<PointCloudViewer data={new ArrayBuffer(100)} fileName="cloud.ply" />);
    await waitFor(() => {
      expect(screen.getByText('common.loadError.title')).toBeInTheDocument();
    });
  });

  it('calls onError when initialization fails', async () => {
    const onError = vi.fn();
    render(
      <PointCloudViewer
        data={new ArrayBuffer(100)}
        fileName="model.obj"
        onError={onError}
      />
    );
    await waitFor(() => {
      expect(onError).toHaveBeenCalled();
    });
  });

  it('shows error overlay for unsupported file format', async () => {
    render(
      <PointCloudViewer
        data={new ArrayBuffer(100)}
        fileName="model.obj"
        onError={() => {}}
      />
    );
    await waitFor(() => {
      expect(screen.getByText('common.loadError.title')).toBeInTheDocument();
    });
  });

  it('labels the loading overlay with the i18n key, not an English literal', async () => {
    render(<PointCloudViewer data={new ArrayBuffer(100)} fileName="cloud.pcd" />);
    expect(
      await screen.findByText('filePreview.loadingPointCloud')
    ).toBeInTheDocument();
    expect(screen.queryByText('Loading point cloud...')).not.toBeInTheDocument();
  });

  it('applies default props when none are provided', async () => {
    const {container} = render(<PointCloudViewer />);
    expect(container.firstChild).toBeInTheDocument();
    // Wait for async Three.js init to settle so post-test setState doesn't trip act().
    await waitFor(() => {
      expect(container.querySelector('canvas')).toBeInTheDocument();
    });
  });

  it('renders container div with correct structure', async () => {
    const {container} = render(<PointCloudViewer className="test-class" />);
    const root = container.firstChild as HTMLElement;
    expect(root.className).toContain('test-class');
    await waitFor(() => {
      expect(container.querySelector('canvas')).toBeInTheDocument();
    });
  });
});
