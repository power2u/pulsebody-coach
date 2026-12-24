import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RotateCw, Layers, Maximize2, Play } from 'lucide-react';
import { getSystemFlagCount, isMarkerOutOfRange, type BodySystem, type SystemId } from '../types/health';

interface AnatomyViewer3DProps {
  systems: BodySystem[];
  activeSystemId: SystemId | null;
  layerMode: 'all' | 'flagged';
  onSelectSystem: (id: SystemId | null) => void;
  onStartTour: () => void;
  onToggleLayer: (mode: 'all' | 'flagged') => void;
}

const WHOLE_BODY_POS = new THREE.Vector3(0, 0.2, 2.55);
const WHOLE_BODY_TARGET = new THREE.Vector3(0, 0.05, 0);

function classifyMeshToSystem(rawName: string, source: 'visceral' | 'cardio'): SystemId | null {
  const n = rawName.toLowerCase();
  if (n.includes('thyroid') || n.includes('parathyroid')) return 'thyroid';
  if (n.includes('liver') || n.includes('hepatic') || n.includes('gallbladder') || n.includes('bile')) return 'liver';
  if (n.includes('pancreas') || n.includes('pancreatic') || n.includes('duodenum')) return 'pancreas';
  if (n.includes('kidney') || n.includes('renal') || n.includes('suprarenal') || n.includes('ureter')) return 'kidneys';
  if (n.includes('spleen') || n.includes('thymus') || n.includes('tonsil') || n.includes('lymph')) return 'inflammation';
  if (
    n.includes('atrium') ||
    n.includes('ventricle') ||
    n.includes('coronary') ||
    n.includes('ascending aorta') ||
    n.includes('aortic') ||
    n.includes('papillary') ||
    n.includes('pericard')
  ) {
    return 'cholesterol';
  }
  if (n.includes('bladder') || n.includes('colon') || n.includes('intestine') || n.includes('stomach')) return 'salts';
  if (n.includes('lung') || n.includes('trachea') || n.includes('bronch') || n.includes('diaphragm')) return 'vitamins';
  if (source === 'cardio') return 'blood';
  return null;
}

const SYSTEM_COLORS: Record<SystemId, number> = {
  thyroid: 0xa78bfa,
  cholesterol: 0xef4444,
  blood: 0xf43f5e,
  inflammation: 0x38bdf8,
  liver: 0xf97316,
  pancreas: 0xfbbf24,
  kidneys: 0x34d399,
  salts: 0x22d3ee,
  vitamins: 0xf59e0b
};

export const AnatomyViewer3D: React.FC<AnatomyViewer3DProps> = ({
  systems,
  activeSystemId,
  layerMode,
  onSelectSystem,
  onStartTour,
  onToggleLayer
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoTurn, setAutoTurn] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [loadProgress, setLoadProgress] = useState<string>('Loading Z-Anatomy 3D models…');
  const [modelsReady, setModelsReady] = useState(false);

  const activeSysRef = useRef<SystemId | null>(activeSystemId);
  const layerModeRef = useRef<'all' | 'flagged'>(layerMode);
  const systemsRef = useRef<BodySystem[]>(systems);
  const autoTurnRef = useRef<boolean>(autoTurn);
  const onSelectRef = useRef(onSelectSystem);

  activeSysRef.current = activeSystemId;
  layerModeRef.current = layerMode;
  systemsRef.current = systems;
  autoTurnRef.current = autoTurn;
  onSelectRef.current = onSelectSystem;

  const systemMeshesRef = useRef<Map<SystemId, THREE.Mesh[]>>(new Map());
  const systemCentersRef = useRef<Map<SystemId, THREE.Vector3>>(new Map());
  const desiredPosRef = useRef(WHOLE_BODY_POS.clone());
  const desiredTargetRef = useRef(WHOLE_BODY_TARGET.clone());
  const isAnimatingCamRef = useRef(false);

  useEffect(() => {
    if (!activeSystemId) {
      desiredPosRef.current.copy(WHOLE_BODY_POS);
      desiredTargetRef.current.copy(WHOLE_BODY_TARGET);
      isAnimatingCamRef.current = true;
      return;
    }
    const center = systemCentersRef.current.get(activeSystemId);
    if (center) {
      desiredTargetRef.current.copy(center);
      const zoomDist = activeSystemId === 'blood' ? 1.45 : 0.85;
      desiredPosRef.current.set(center.x + 0.14, center.y + 0.08, center.z + zoomDist);
      isAnimatingCamRef.current = true;
    }
  }, [activeSystemId, modelsReady]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError(true);
      return;
    }

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 540;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 50);
    camera.position.copy(WHOLE_BODY_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.4;
    controls.maxDistance = 4.5;
    controls.target.copy(WHOLE_BODY_TARGET);

    controls.addEventListener('start', () => {
      isAnimatingCamRef.current = false;
    });

    // Studio Anatomical Lighting
    scene.add(new THREE.AmbientLight(0xdbeafe, 1.25));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(2.2, 3.5, 3.0);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    fillLight.position.set(-2.5, 1.0, -2.0);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rimLight.position.set(0, -2.0, 2.0);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    const clickableMeshes: THREE.Mesh[] = [];
    const sysMeshMap = new Map<SystemId, THREE.Mesh[]>();
    let disposed = false;

    const loadAllModels = async () => {
      try {
        setLoadProgress('Loading Z-Anatomy outer body…');
        const [bodyGltf, visceralGltf, cardioGltf] = await Promise.all([
          gltfLoader.loadAsync('/models/body_superficial.glb'),
          gltfLoader.loadAsync('/models/visceral.glb'),
          gltfLoader.loadAsync('/models/cardiovascular.glb')
        ]);
        if (disposed) return;

        // 1. Normalize outer body shell to height ~1.75m centered at origin
        const bodyBox = new THREE.Box3().setFromObject(bodyGltf.scene);
        const bodySize = new THREE.Vector3();
        const bodyCenter = new THREE.Vector3();
        bodyBox.getSize(bodySize);
        bodyBox.getCenter(bodyCenter);
        const bodyScale = 1.75 / Math.max(bodySize.y, 0.001);

        bodyGltf.scene.scale.setScalar(bodyScale);
        bodyGltf.scene.position.set(
          -bodyCenter.x * bodyScale,
          -bodyCenter.y * bodyScale,
          -bodyCenter.z * bodyScale
        );

        const shellMat = new THREE.MeshStandardMaterial({
          color: 0x3b82f6,
          emissive: 0x1d4ed8,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.14,
          roughness: 0.35,
          depthWrite: false
        });

        bodyGltf.scene.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.material = shellMat;
            mesh.renderOrder = 1;
          }
        });
        rootGroup.add(bodyGltf.scene);

        // 2. Align visceral + cardiovascular Z-Anatomy models together
        const internalGroup = new THREE.Group();
        internalGroup.add(visceralGltf.scene);
        internalGroup.add(cardioGltf.scene);

        const intBox = new THREE.Box3().setFromObject(internalGroup);
        const intSize = new THREE.Vector3();
        const intCenter = new THREE.Vector3();
        intBox.getSize(intSize);
        intBox.getCenter(intCenter);
        const intScale = 1.38 / Math.max(intSize.y, 0.001);

        internalGroup.scale.setScalar(intScale);
        internalGroup.position.set(
          -intCenter.x * intScale,
          -intCenter.y * intScale + 0.06,
          -intCenter.z * intScale + 0.02
        );
        rootGroup.add(internalGroup);

        // 3. Classify every Z-Anatomy mesh into our 9 clinical systems
        const processScene = (sceneObj: THREE.Object3D, source: 'visceral' | 'cardio') => {
          sceneObj.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            const zaName = (mesh.userData?.za_name as string) || mesh.name || '';
            const sysId = classifyMeshToSystem(zaName, source);
            if (!sysId) {
              mesh.material = new THREE.MeshStandardMaterial({
                color: 0x64748b,
                transparent: true,
                opacity: 0.12,
                depthWrite: false
              });
              return;
            }

            const mat = new THREE.MeshStandardMaterial({
              color: SYSTEM_COLORS[sysId],
              emissive: SYSTEM_COLORS[sysId],
              emissiveIntensity: 0.25,
              roughness: 0.35,
              metalness: 0.05,
              transparent: true,
              opacity: 0.92
            });
            mesh.material = mat;
            mesh.userData.systemId = sysId;
            mesh.userData.zaName = zaName;
            clickableMeshes.push(mesh);

            const arr = sysMeshMap.get(sysId) || [];
            arr.push(mesh);
            sysMeshMap.set(sysId, arr);
          });
        };

        processScene(visceralGltf.scene, 'visceral');
        processScene(cardioGltf.scene, 'cardio');

        // 4. Compute exact world-space 3D center for each system for camera fly-to
        rootGroup.updateMatrixWorld(true);
        const centers = new Map<SystemId, THREE.Vector3>();
        sysMeshMap.forEach((meshes, sysId) => {
          const box = new THREE.Box3();
          meshes.forEach((m) => box.expandByObject(m));
          const c = new THREE.Vector3();
          box.getCenter(c);
          centers.set(sysId, c);
        });

        systemMeshesRef.current = sysMeshMap;
        systemCentersRef.current = centers;
        setModelsReady(true);
        setLoadProgress('');
      } catch (err) {
        console.error('Failed to load Z-Anatomy GLBs:', err);
        setLoadProgress('Could not load Z-Anatomy GLB models.');
      }
    };

    loadAllModels();

    // Raycaster for clicking real 3D Z-Anatomy organs
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const sysId = hits[0].object.userData.systemId as SystemId | undefined;
        if (sysId && systemsRef.current.some((s) => s.id === sysId)) {
          onSelectRef.current(sysId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);

      const currentActive = activeSysRef.current;
      const currentLayer = layerModeRef.current;
      const currentSystems = systemsRef.current;

      systemMeshesRef.current.forEach((meshes, sysId) => {
        const sysData = currentSystems.find((s) => s.id === sysId);
        const isFlagged = sysData ? getSystemFlagCount(sysData) > 0 : false;
        let opacity = 0.92;
        let emissiveInt = 0.25;

        if (!sysData) {
          opacity = 0.08;
          emissiveInt = 0.05;
        } else if (currentActive) {
          opacity = currentActive === sysId ? 1.0 : 0.1;
          emissiveInt = currentActive === sysId ? 0.55 : 0.05;
        } else if (currentLayer === 'flagged') {
          opacity = isFlagged ? 1.0 : 0.1;
          emissiveInt = isFlagged ? 0.5 : 0.05;
        } else if (isFlagged) {
          emissiveInt = 0.42;
        }

        for (const mesh of meshes) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.opacity = opacity;
          mat.depthWrite = opacity > 0.5;
          mat.emissiveIntensity = emissiveInt;
        }
      });

      if (isAnimatingCamRef.current) {
        camera.position.lerp(desiredPosRef.current, 0.085);
        controls.target.lerp(desiredTargetRef.current, 0.085);
        if (camera.position.distanceTo(desiredPosRef.current) < 0.015) {
          isAnimatingCamRef.current = false;
        }
      }

      controls.autoRotate = autoTurnRef.current && !currentActive;
      controls.autoRotateSpeed = 1.6;
      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      dracoLoader.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeSystem = systems.find((s) => s.id === activeSystemId) || null;
  const visibleOverviewSystems = systems.filter((s) => layerMode === 'all' || getSystemFlagCount(s) > 0);

  return (
    <section className="stage-card" aria-label="Interactive 3D Body Map">
      <div className="stage-toolbar">
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            id="btn-layer-all"
            type="button"
            className={`stage-btn ${layerMode === 'all' ? 'active' : ''}`}
            onClick={() => onToggleLayer('all')}
          >
            <Layers size={14} /> All Systems
          </button>
          <button
            id="btn-layer-flagged"
            type="button"
            className={`stage-btn ${layerMode === 'flagged' ? 'active' : ''}`}
            onClick={() => onToggleLayer('flagged')}
          >
            Flagged Only
          </button>
          <button
            id="btn-turn-body"
            type="button"
            className={`stage-btn ${autoTurn ? 'active' : ''}`}
            onClick={() => setAutoTurn((v) => !v)}
          >
            <RotateCw size={14} /> Turn
          </button>
        </div>

        {activeSystemId && (
          <button
            id="btn-whole-body"
            type="button"
            className="stage-btn"
            onClick={() => onSelectSystem(null)}
          >
            <Maximize2 size={14} /> Whole body
          </button>
        )}
      </div>

      <div className="stage-viewport">
        {webglError ? (
          <div style={{ padding: '32px', textAlign: 'center', color: '#cbd5e1' }}>
            3D WebGL context unavailable in this browser. Use the system list on the right to explore all biomarkers.
          </div>
        ) : (
          <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />
        )}

        {loadProgress && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(7, 25, 54, 0.65)',
              color: '#e2e8f0',
              fontSize: '13px',
              fontWeight: 500,
              zIndex: 10
            }}
          >
            {loadProgress}
          </div>
        )}

        {/* Floating Callout Labels */}
        <div className="callout-layer">
          {!activeSystem
            ? visibleOverviewSystems.map((sys, idx) => {
                const isLeft = idx % 2 === 0;
                const row = Math.floor(idx / 2);
                const topPct = 14 + row * 19;
                const leftPct = isLeft ? 16 : 84;
                const flags = getSystemFlagCount(sys);
                return (
                  <button
                    key={sys.id}
                    type="button"
                    className={`callout-card ${flags > 0 ? 'flagged' : ''}`}
                    style={{ top: `${topPct}%`, left: `${leftPct}%` }}
                    onClick={() => onSelectSystem(sys.id)}
                  >
                    <div className="callout-title">{sys.name}</div>
                    <div className="callout-sub">
                      {sys.markers.length} {sys.markers.length === 1 ? 'test' : 'tests'}
                      {flags > 0 ? ` · ${flags} flagged` : ''}
                    </div>
                  </button>
                );
              })
            : activeSystem.markers.slice(0, 4).map((m, idx) => {
                const isLeft = idx % 2 === 0;
                const row = Math.floor(idx / 2);
                const topPct = 24 + row * 34;
                const leftPct = isLeft ? 20 : 80;
                const out = isMarkerOutOfRange(m);
                return (
                  <div
                    key={m.name}
                    className={`callout-card ${out ? 'flagged' : ''}`}
                    style={{ top: `${topPct}%`, left: `${leftPct}%`, pointerEvents: 'none' }}
                  >
                    <div className="callout-title">{m.name}</div>
                    <div className="callout-sub">
                      {m.value} {m.unit}
                    </div>
                  </div>
                );
              })}
        </div>
      </div>

      <div className="stage-footer">
        <span className="stage-hint">
          3D anatomy: Z-Anatomy (CC BY-SA 4.0), BodyParts3D © DBCLS (CC BY-SA 2.1 JP)
        </span>
        <button id="btn-start-tour" type="button" className="btn btn-primary" onClick={onStartTour}>
          <Play size={14} /> Start the tour
        </button>
      </div>
    </section>
  );
};
