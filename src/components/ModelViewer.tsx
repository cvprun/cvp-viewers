import {type MutableRefObject, useEffect, useRef, useState} from 'react';

import {Loader2} from 'lucide-react';

import {useViewersI18n} from '@/i18n/useViewersI18n';
import {errorMessage} from '@/lib/errors';

interface ModelViewerProps {
  data?: ArrayBuffer;
  fileName?: string;
  wireframe?: boolean;
  showGrid?: boolean;
  backgroundColor?: string;
  onLoad?: (info: {meshCount: number; vertexCount: number}) => void;
  onError?: (error: string) => void;
  fitToViewRef?: MutableRefObject<(() => void) | null>;
  className?: string;
}

interface ThreeContext {
  renderer: import('three').WebGLRenderer;
  scene: import('three').Scene;
  camera: import('three').PerspectiveCamera;
  controls: {dispose: () => void; update: () => void};
  model: import('three').Object3D | null;
  grid: import('three').GridHelper | null;
  animationId: number;
}

// 메시 포맷(three 번들 로더) + CAD 포맷(occt-import-js WASM)
type Model3dExt =
  | 'glb'
  | 'gltf'
  | 'obj'
  | 'stl'
  | 'fbx'
  | 'dae'
  | '3mf'
  | 'ply'
  | 'step'
  | 'stp'
  | 'iges'
  | 'igs';

const SUPPORTED_EXTS: ReadonlySet<string> = new Set<Model3dExt>([
  'glb',
  'gltf',
  'obj',
  'stl',
  'fbx',
  'dae',
  '3mf',
  'ply',
  'step',
  'stp',
  'iges',
  'igs',
]);

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts[parts.length - 1]?.toLowerCase() ?? '';
}

/**
 * 확장자에 맞는 three 로더로 ArrayBuffer를 파싱해 Object3D를 반환한다.
 * STL/PLY처럼 geometry만 반환하는 포맷은 표준 머티리얼로 감싸 Mesh로 만든다.
 */
async function loadModel(
  ext: string,
  data: ArrayBuffer,
  THREE: typeof import('three')
): Promise<import('three').Object3D> {
  const makeMeshFromGeometry = (geometry: import('three').BufferGeometry) => {
    if (!geometry.attributes['normal']) {
      geometry.computeVertexNormals();
    }
    const material = new THREE.MeshStandardMaterial({
      color: 0xb0b4bd,
      metalness: 0.1,
      roughness: 0.75,
      vertexColors: !!geometry.attributes['color'],
    });
    return new THREE.Mesh(geometry, material);
  };

  switch (ext) {
    case 'glb':
    case 'gltf': {
      const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      return await new Promise((resolve, reject) => {
        loader.parse(
          data,
          '',
          gltf => resolve(gltf.scene),
          err => reject(err instanceof Error ? err : new Error(String(err)))
        );
      });
    }
    case 'obj': {
      const {OBJLoader} = await import('three/addons/loaders/OBJLoader.js');
      return new OBJLoader().parse(new TextDecoder().decode(data));
    }
    case 'stl': {
      const {STLLoader} = await import('three/addons/loaders/STLLoader.js');
      return makeMeshFromGeometry(new STLLoader().parse(data));
    }
    case 'ply': {
      const {PLYLoader} = await import('three/addons/loaders/PLYLoader.js');
      return makeMeshFromGeometry(new PLYLoader().parse(data));
    }
    case 'fbx': {
      const {FBXLoader} = await import('three/addons/loaders/FBXLoader.js');
      return new FBXLoader().parse(data, '');
    }
    case 'dae': {
      const {ColladaLoader} = await import('three/addons/loaders/ColladaLoader.js');
      const collada = new ColladaLoader().parse(new TextDecoder().decode(data), '');
      if (!collada?.scene) {
        throw new Error('Failed to parse Collada scene');
      }
      return collada.scene;
    }
    case '3mf': {
      const {ThreeMFLoader} = await import('three/addons/loaders/3MFLoader.js');
      return new ThreeMFLoader().parse(data);
    }
    case 'step':
    case 'stp':
    case 'iges':
    case 'igs': {
      const {loadCadModel} = await import('@/lib/cad-loader');
      return await loadCadModel(ext, data, THREE);
    }
    default:
      throw new Error(`Unsupported 3D format: .${ext}`);
  }
}

export default function ModelViewer({
  data,
  fileName,
  wireframe = false,
  showGrid = true,
  backgroundColor = '#1a1a2e',
  onLoad,
  onError,
  fitToViewRef,
  className,
}: ModelViewerProps) {
  const {t} = useViewersI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<ThreeContext | null>(null);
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
  const ext = fileName ? getExtension(fileName) : '';
  const unsupported =
    data && !SUPPORTED_EXTS.has(ext) ? `Unsupported file format: .${ext}` : null;
  const settled = !!loaded && loaded.data === data && loaded.fileName === fileName;
  const isLoading = !!data && !unsupported && !setupError && !settled;
  const error =
    setupError ?? (data ? (unsupported ?? (settled ? loaded.error : null)) : null);

  // Three.js 씬 초기화
  useEffect(() => {
    if (!containerRef.current) {
      return;
    }

    const container = containerRef.current;
    let cancelled = false;

    async function init() {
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

      const camera = new THREE.PerspectiveCamera(50, width / height, 0.01, 100000);
      camera.position.set(3, 2, 4);

      const renderer = new THREE.WebGLRenderer({antialias: true});
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(new THREE.Color(backgroundColor));
      container.appendChild(renderer.domElement);

      // 조명: 환경광 + 주광 2개로 메시 음영을 표현한다
      scene.add(new THREE.AmbientLight(0xffffff, 0.7));
      const key = new THREE.DirectionalLight(0xffffff, 1.0);
      key.position.set(5, 10, 7.5);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xffffff, 0.4);
      fill.position.set(-5, -2, -5);
      scene.add(fill);

      const grid = new THREE.GridHelper(10, 10, 0x6b7280, 0x374151);
      grid.visible = showGrid;
      scene.add(grid);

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
        model: null,
        grid,
        animationId,
      };
      setIsReady(true);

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
        disposeModel(ctx);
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

  // data/fileName 변경 시 모델 로드
  useEffect(() => {
    if (!data || !isReady || !ctxRef.current) {
      return;
    }

    if (!SUPPORTED_EXTS.has(ext)) {
      onError?.(`Unsupported file format: .${ext}`);
      return;
    }

    let cancelled = false;

    async function run() {
      const THREE = await import('three');

      if (!ctxRef.current || cancelled) {
        return;
      }

      const object = await loadModel(ext, data!, THREE);

      if (cancelled || !ctxRef.current) {
        return;
      }

      const ctx = ctxRef.current;
      disposeModel(ctx);

      ctx.scene.add(object);
      ctx.model = object;

      applyWireframe(object, wireframe);

      // 바운딩 박스 기준으로 카메라/그리드/클리핑을 모델 크기에 맞춘다
      const box = new THREE.Box3().setFromObject(object);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const radius = Math.max(size.length() / 2, 0.001);

      // 그리드를 모델 바닥에 재배치하고 크기를 맞춘다
      if (ctx.grid) {
        ctx.scene.remove(ctx.grid);
        const gridSize = radius * 4;
        const grid = new THREE.GridHelper(gridSize, 20, 0x6b7280, 0x374151);
        grid.position.set(center.x, box.min.y, center.z);
        grid.visible = showGrid;
        ctx.scene.add(grid);
        ctx.grid = grid;
      }

      function fitCameraToModel() {
        if (!ctxRef.current) return;
        const cam = ctxRef.current.camera;
        const fov = cam.fov * (Math.PI / 180);
        const dist = (radius / Math.tan(fov / 2)) * 1.3;

        cam.position.set(center.x + dist, center.y + dist * 0.6, center.z + dist);
        cam.lookAt(center);
        cam.near = radius * 0.01;
        cam.far = radius * 200;
        cam.updateProjectionMatrix();

        const ctrl = ctxRef.current
          .controls as import('three/addons/controls/OrbitControls.js').OrbitControls;
        ctrl.target.copy(center);
        ctrl.minDistance = radius * 0.1;
        ctrl.maxDistance = radius * 50;
        ctrl.update();
      }

      fitCameraToModel();

      if (fitToViewRef) {
        fitToViewRef.current = fitCameraToModel;
      }

      let meshCount = 0;
      let vertexCount = 0;
      object.traverse(child => {
        const mesh = child as import('three').Mesh;
        if (mesh.isMesh && mesh.geometry) {
          meshCount += 1;
          vertexCount += mesh.geometry.attributes['position']?.count ?? 0;
        }
      });

      setLoaded({data: data!, fileName, error: null});
      onLoad?.({meshCount, vertexCount});
    }

    run().catch(err => {
      if (!cancelled) {
        const message = errorMessage(err, 'Failed to load model');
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

  // wireframe 토글 (재로딩 없이)
  useEffect(() => {
    if (ctxRef.current?.model) {
      applyWireframe(ctxRef.current.model, wireframe);
    }
  }, [wireframe]);

  // grid 토글
  useEffect(() => {
    if (ctxRef.current?.grid) {
      ctxRef.current.grid.visible = showGrid;
    }
  }, [showGrid]);

  // 배경색 변경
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
      // 배경색 갱신 오류는 무시한다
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
            <p className="text-sm text-white/70">{t('filePreview.loadingModel')}</p>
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

function applyWireframe(object: import('three').Object3D, wireframe: boolean): void {
  object.traverse(child => {
    const mesh = child as import('three').Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const withWireframe = material as {wireframe?: boolean};
      if ('wireframe' in withWireframe) {
        withWireframe.wireframe = wireframe;
      }
    }
  });
}

function disposeModel(ctx: ThreeContext): void {
  if (!ctx.model) {
    return;
  }
  ctx.model.traverse(child => {
    const mesh = child as import('three').Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        material?.dispose();
      }
    }
  });
  ctx.scene.remove(ctx.model);
  ctx.model = null;
}
