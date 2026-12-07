import {type MutableRefObject, useEffect, useRef, useState} from 'react';

import {Loader2} from 'lucide-react';

import {useViewersI18n} from '@/i18n/useViewersI18n';
import {errorMessage} from '@/lib/errors';

type ColorMap = 'original' | 'height' | 'intensity';

interface PointCloudViewerProps {
  data?: ArrayBuffer;
  fileName?: string;
  pointSize?: number;
  colorMap?: ColorMap;
  backgroundColor?: string;
  onLoad?: (info: {pointCount: number}) => void;
  onError?: (error: string) => void;
  fitToViewRef?: MutableRefObject<(() => void) | null>;
  /**
   * 높이 색이 따르는 축. 기본은 three 의 위쪽인 y 다. 센서 좌표(라이다·3D 카메라)는
   * 대개 z 가 위다.
   */
  heightAxis?: 'y' | 'z';
  /**
   * 첫 데이터에만 카메라를 맞추고, 그 뒤로는 보던 시점을 지킨다. 프레임이 이어서
   * 들어오는 스트림에서 쓴다 — 프레임마다 시점이 돌아가면 들여다볼 수 없다.
   */
  keepView?: boolean;
  className?: string;
}

interface ThreeContext {
  renderer: import('three').WebGLRenderer;
  scene: import('three').Scene;
  camera: import('three').PerspectiveCamera;
  controls: {dispose: () => void; update: () => void};
  points: import('three').Points | null;
  animationId: number;
}

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts[parts.length - 1]?.toLowerCase() ?? '';
}

function applyHeightColorMap(
  geometry: import('three').BufferGeometry,
  THREE: typeof import('three'),
  axis: 'y' | 'z' = 'y'
): void {
  const positions = geometry.attributes['position'];
  if (!positions) {
    return;
  }

  const count = positions.count;
  const colors = new Float32Array(count * 3);
  const heightAt = (index: number): number =>
    axis === 'z' ? positions.getZ(index) : positions.getY(index);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < count; i++) {
    const y = heightAt(i);
    if (y < minY) {
      minY = y;
    }
    if (y > maxY) {
      maxY = y;
    }
  }

  const range = maxY - minY || 1;

  for (let i = 0; i < count; i++) {
    const t = (heightAt(i) - minY) / range;
    // Blue -> Green -> Red gradient
    if (t < 0.5) {
      const s = t * 2;
      colors[i * 3] = 0;
      colors[i * 3 + 1] = s;
      colors[i * 3 + 2] = 1 - s;
    } else {
      const s = (t - 0.5) * 2;
      colors[i * 3] = s;
      colors[i * 3 + 1] = 1 - s;
      colors[i * 3 + 2] = 0;
    }
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function applyIntensityColorMap(
  geometry: import('three').BufferGeometry,
  THREE: typeof import('three')
): void {
  const positions = geometry.attributes['position'];
  if (!positions) {
    return;
  }

  const count = positions.count;
  const colors = new Float32Array(count * 3);

  // Use existing colors if available for intensity, otherwise use z-based pseudo intensity
  const existingColors = geometry.attributes['color'];

  for (let i = 0; i < count; i++) {
    let intensity: number;
    if (existingColors) {
      const r = existingColors.getX(i);
      const g = existingColors.getY(i);
      const b = existingColors.getZ(i);
      intensity = 0.299 * r + 0.587 * g + 0.114 * b;
    } else {
      intensity = 0.5;
    }
    colors[i * 3] = intensity;
    colors[i * 3 + 1] = intensity;
    colors[i * 3 + 2] = intensity;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export default function PointCloudViewer({
  data,
  fileName,
  pointSize = 2.0,
  colorMap = 'original',
  backgroundColor = '#1a1a2e',
  onLoad,
  onError,
  fitToViewRef,
  heightAxis = 'y',
  keepView = false,
  className,
}: PointCloudViewerProps) {
  const {t} = useViewersI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<ThreeContext | null>(null);
  const fittedRef = useRef(false);
  const [isReady, setIsReady] = useState(false);
  // 초기화(WebGL) 실패. 입력과 상관없이 남는다.
  const [setupError, setSetupError] = useState<string | null>(null);
  // 마지막으로 끝난 불러오기와 그 입력. 지금 입력의 결과가 아니면 불러오는 중이다(효과 안에서 상태를 곧바로
  // 바꾸지 않고 결과로부터 계산한다).
  const [loaded, setLoaded] = useState<{
    data: ArrayBuffer;
    fileName: string | undefined;
    error: string | null;
  } | null>(null);
  // 시점을 한 번이라도 맞췄는가. 시점을 지키는 스트림에서는 그 뒤로 프레임마다 가림막을 깜빡이지 않는다.
  const [fitted, setFitted] = useState(false);
  const ext = fileName ? getExtension(fileName) : '';
  const unsupported =
    data && ext !== 'ply' && ext !== 'pcd'
      ? `Unsupported file format: .${ext}. Only .ply and .pcd are supported.`
      : null;
  const settled = !!loaded && loaded.data === data && loaded.fileName === fileName;
  const isLoading =
    !!data && !unsupported && !setupError && !settled && !(keepView && fitted);
  const error =
    setupError ?? (data ? (unsupported ?? (settled ? loaded.error : null)) : null);

  // Initialize Three.js scene
  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const container = containerRef.current;
    let cancelled = false;

    async function init() {
      // Parallel import
      const [THREE, {OrbitControls}] = await Promise.all([
        import('three'),
        import('three/addons/controls/OrbitControls.js'),
      ]);

      if (cancelled) {
        return;
      }

      const width = container.clientWidth;
      const height = container.clientHeight;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(backgroundColor);

      const camera = new THREE.PerspectiveCamera(60, width / height, 0.01, 10000);
      camera.position.set(0, 0, 5);

      const renderer = new THREE.WebGLRenderer({antialias: false});
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(new THREE.Color(backgroundColor));
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;

      function animate() {
        const id = requestAnimationFrame(animate);
        if (ctxRef.current) {
          ctxRef.current.animationId = id;
        }
        controls.update();
        renderer.render(scene, camera);
      }

      const animationId = requestAnimationFrame(animate);

      ctxRef.current = {
        renderer,
        scene,
        camera,
        controls,
        points: null,
        animationId,
      };
      setIsReady(true);

      // ResizeObserver
      const resizeObserver = new ResizeObserver(() => {
        if (!ctxRef.current || !container) {
          return;
        }
        const w = container.clientWidth;
        const h = container.clientHeight;
        ctxRef.current.camera.aspect = w / h;
        ctxRef.current.camera.updateProjectionMatrix();
        ctxRef.current.renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // Store resizeObserver for cleanup
      (
        ctxRef.current as ThreeContext & {resizeObserver: ResizeObserver}
      ).resizeObserver = resizeObserver;
    }

    init().catch(err => {
      const message = errorMessage(err, 'Failed to initialize viewer');
      setSetupError(message);
      onError?.(message);
    });

    return () => {
      cancelled = true;
      if (ctxRef.current) {
        const ctx = ctxRef.current as ThreeContext & {
          resizeObserver?: ResizeObserver;
        };
        cancelAnimationFrame(ctx.animationId);
        ctx.resizeObserver?.disconnect();
        if (ctx.points) {
          ctx.points.geometry.dispose();
          if (Array.isArray(ctx.points.material)) {
            ctx.points.material.forEach(m => m.dispose());
          } else {
            ctx.points.material.dispose();
          }
          ctx.scene.remove(ctx.points);
        }
        ctx.controls.dispose();
        ctx.renderer.dispose();
        if (container.contains(ctx.renderer.domElement)) {
          container.removeChild(ctx.renderer.domElement);
        }
        ctxRef.current = null;
        setIsReady(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load point cloud when data/fileName changes
  useEffect(() => {
    if (!data || !isReady || !ctxRef.current) {
      return;
    }

    if (unsupported) {
      onError?.(unsupported);
      return;
    }

    let cancelled = false;

    async function loadPointCloud() {
      // Parallel import: THREE + loader
      const loaderImport =
        ext === 'ply'
          ? import('three/addons/loaders/PLYLoader.js')
          : import('three/addons/loaders/PCDLoader.js');

      const [THREE, loaderModule] = await Promise.all([import('three'), loaderImport]);

      if (!ctxRef.current || cancelled) {
        return;
      }

      const ctx = ctxRef.current;

      // Remove existing points
      if (ctx.points) {
        ctx.points.geometry.dispose();
        if (Array.isArray(ctx.points.material)) {
          ctx.points.material.forEach(m => m.dispose());
        } else {
          ctx.points.material.dispose();
        }
        ctx.scene.remove(ctx.points);
        ctx.points = null;
      }

      let geometry: import('three').BufferGeometry;

      // Parse ArrayBuffer directly — no re-fetch via URL
      if (ext === 'ply') {
        const loader = new (
          loaderModule as Awaited<typeof import('three/addons/loaders/PLYLoader.js')>
        ).PLYLoader();
        geometry = loader.parse(data!);
      } else {
        const loader = new (
          loaderModule as Awaited<typeof import('three/addons/loaders/PCDLoader.js')>
        ).PCDLoader();
        const parsed = loader.parse(data!);
        geometry = parsed.geometry;
      }

      if (cancelled || !ctxRef.current) {
        geometry.dispose();
        return;
      }

      // Apply color map
      if (colorMap === 'height') {
        applyHeightColorMap(geometry, THREE, heightAxis);
      } else if (colorMap === 'intensity') {
        applyIntensityColorMap(geometry, THREE);
      }

      const hasColors = !!geometry.attributes['color'];
      const material = new THREE.PointsMaterial({
        size: pointSize,
        // 색은 기본값(흰색)이다. 점마다 색이 있으면 그 색에 곱해진다. `color: undefined` 를 넘기면 three 가 경고한다.
        vertexColors: hasColors,
        sizeAttenuation: false,
      });

      const points = new THREE.Points(geometry, material);
      ctxRef.current.scene.add(points);
      ctxRef.current.points = points;

      // Compute bounding sphere for camera fitting
      geometry.computeBoundingSphere();
      const sphere = geometry.boundingSphere!;
      const sphereCenter = sphere.center;
      const radius = sphere.radius || 1;

      // Fit camera to model
      function fitCameraToModel() {
        if (!ctxRef.current) return;
        const cam = ctxRef.current.camera;
        const fov = cam.fov * (Math.PI / 180);
        const dist = radius / Math.tan(fov / 2);

        cam.position.set(sphereCenter.x, sphereCenter.y, sphereCenter.z + dist);
        cam.lookAt(sphereCenter);

        const ctrl = ctxRef.current
          .controls as import('three/addons/controls/OrbitControls.js').OrbitControls;
        ctrl.target.copy(sphereCenter);
        ctrl.update();

        cam.near = radius * 0.001;
        cam.far = radius * 100;
        cam.updateProjectionMatrix();
      }

      if (!keepView || !fittedRef.current) {
        fitCameraToModel();
        fittedRef.current = true;
        setFitted(true);
      }

      // Zoom limits based on model scale
      const controls = ctxRef.current
        .controls as import('three/addons/controls/OrbitControls.js').OrbitControls;
      controls.minDistance = radius * 0.05;
      controls.maxDistance = radius * 20;

      // Expose fitToView callback
      if (fitToViewRef) {
        fitToViewRef.current = fitCameraToModel;
      }

      const pointCount = geometry.attributes['position']?.count ?? 0;

      setLoaded({data: data!, fileName, error: null});
      onLoad?.({pointCount});
    }

    loadPointCloud().catch(err => {
      if (!cancelled) {
        const message = errorMessage(err, 'Failed to load point cloud');
        setLoaded({data: data!, fileName, error: message});
        onError?.(message);
      }
    });

    return () => {
      cancelled = true;
      if (fitToViewRef) {
        fitToViewRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, fileName, isReady]);

  // Update pointSize without reloading
  useEffect(() => {
    if (!ctxRef.current?.points) {
      return;
    }
    const material = ctxRef.current.points.material;
    if (Array.isArray(material)) {
      material.forEach(m => {
        (m as import('three').PointsMaterial).size = pointSize;
      });
    } else {
      (material as import('three').PointsMaterial).size = pointSize;
    }
  }, [pointSize]);

  // Update colorMap without reloading
  useEffect(() => {
    if (!ctxRef.current?.points || !data) {
      return;
    }

    async function reapplyColorMap() {
      if (!ctxRef.current?.points) {
        return;
      }

      const THREE = await import('three');
      const geometry = ctxRef.current.points.geometry;
      const material = ctxRef.current.points.material as import('three').PointsMaterial;

      if (colorMap === 'height') {
        applyHeightColorMap(geometry, THREE, heightAxis);
        material.vertexColors = true;
      } else if (colorMap === 'intensity') {
        applyIntensityColorMap(geometry, THREE);
        material.vertexColors = true;
      } else {
        // 'original' — restore from geometry (vertex colors if available)
        const hasColors = !!geometry.attributes['color'];
        material.vertexColors = hasColors;
        material.color.set(hasColors ? 0xffffff : 0xffffff);
      }

      material.needsUpdate = true;
      const colorAttr = geometry.attributes['color'];
      if (colorAttr) {
        colorAttr.needsUpdate = true;
      }
    }

    reapplyColorMap().catch(() => {
      // silently ignore color map update errors
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorMap]);

  // Update background color
  useEffect(() => {
    if (!ctxRef.current) {
      return;
    }

    async function updateBackground() {
      if (!ctxRef.current) {
        return;
      }
      const THREE = await import('three');
      const color = new THREE.Color(backgroundColor);
      ctxRef.current.scene.background = color;
      ctxRef.current.renderer.setClearColor(color);
    }

    updateBackground().catch(() => {
      // silently ignore background update errors
    });
  }, [backgroundColor]);

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-lg ${className ?? ''}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {!data && !isLoading && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="text-sm text-white/50">
            {t('fileBrowser.viewer.noFileSelected')}
          </p>
        </div>
      )}

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="h-8 w-8 animate-spin text-white" />
            <p className="text-sm text-white/70">
              {t('filePreview.loadingPointCloud')}
            </p>
          </div>
        </div>
      )}

      {error && !isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/30">
          <div className="max-w-xs rounded-md bg-destructive/90 px-4 py-3 text-center">
            <p className="text-sm font-medium text-destructive-foreground">
              {t('common.loadError.title')}
            </p>
            <p className="mt-1 text-xs text-destructive-foreground/80">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
