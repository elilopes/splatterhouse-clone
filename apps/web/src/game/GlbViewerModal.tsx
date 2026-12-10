import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Center } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadDracoGLTF, precompileGLTFShaders } from "./characters/DracoGLTFLoader";

const AVAILABLE_GLB_FILES = [
  { name: "Rick Taylor 3D (Ultra)", url: "/rick-taylor-3D-2.glb" },
  { name: "Monstro 01 (Tentáculos)", url: "/splatter-monstro01.glb" },
  { name: "Monstro 07", url: "/splatter-monstro07.glb" },
  { name: "Monstro 08", url: "/splatter-monstro08.glb" },
  { name: "Monstro 09", url: "/splatter-monstro09.glb" },
  { name: "Monstro 10", url: "/splatter-monstro10.glb" },
  { name: "Monstro 12 (Serpentino)", url: "/splatter-monstro12.glb" },
  { name: "Chefe 01", url: "/splatter-boss1.glb" },
  { name: "Chefe 04", url: "/splatter-boss4.glb" },
];

type ModelStats = {
  vertices: number;
  faces: number;
  meshes: number;
  materials: number;
  bones: number;
  animations: number;
  animationNames: string[];
};

type ViewerSlimeRig = {
  root: THREE.Group;
  orb: THREE.Mesh;
  stream: THREE.Mesh;
  drops: { mesh: THREE.Mesh; delay: number; speed: number; arcY: number; spreadZ: number; baseScale: number }[];
  unitScale: number;
  disposables: { dispose: () => void }[];
};

function smoothPulse(value: number, start: number, peak: number, end: number): number {
  const riseT = THREE.MathUtils.clamp((value - start) / Math.max(0.0001, peak - start), 0, 1);
  const fallT = THREE.MathUtils.clamp((value - peak) / Math.max(0.0001, end - peak), 0, 1);
  const rise = riseT * riseT * (3 - 2 * riseT);
  const fall = 1 - fallT * fallT * (3 - 2 * fallT);
  return rise * fall;
}

function createViewerSlimeRig(parent: THREE.Object3D, unitScale: number): ViewerSlimeRig {
  const u = unitScale;
  const root = new THREE.Group();
  root.visible = false;

  const orbGeo = new THREE.SphereGeometry(0.09 * u, 14, 12);
  const streamGeo = new THREE.CylinderGeometry(0.026 * u, 0.062 * u, 0.42 * u, 10);
  streamGeo.rotateZ(Math.PI / 2);
  const dropGeo = new THREE.SphereGeometry(0.052 * u, 10, 8);

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: "#7be619",
    emissive: "#388809",
    emissiveIntensity: 0.78,
    roughness: 0.14,
    clearcoat: 1,
    transparent: true,
    opacity: 0.94,
  });
  const dropMat = new THREE.MeshStandardMaterial({
    color: "#a8f22c",
    emissive: "#4ca60e",
    emissiveIntensity: 0.65,
    roughness: 0.16,
    transparent: true,
    opacity: 0.92,
  });

  const orb = new THREE.Mesh(orbGeo, coreMat);
  const stream = new THREE.Mesh(streamGeo, coreMat);
  root.add(orb);
  root.add(stream);

  const dropConfigs = [
    { delay: 0.25, speed: 1.45, arcY: 0.11, spreadZ: 0.0, baseScale: 1.0 },
    { delay: 0.28, speed: 1.75, arcY: 0.16, spreadZ: 0.14, baseScale: 0.85 },
    { delay: 0.31, speed: 1.65, arcY: 0.08, spreadZ: -0.14, baseScale: 0.8 },
    { delay: 0.34, speed: 1.92, arcY: 0.12, spreadZ: 0.06, baseScale: 0.72 },
    { delay: 0.38, speed: 1.32, arcY: -0.05, spreadZ: -0.08, baseScale: 0.75 },
  ];

  const drops = dropConfigs.map((cfg) => {
    const mesh = new THREE.Mesh(dropGeo, dropMat);
    root.add(mesh);
    return { mesh, ...cfg };
  });

  parent.add(root);
  return {
    root,
    orb,
    stream,
    drops,
    unitScale,
    disposables: [orbGeo, streamGeo, dropGeo, coreMat, dropMat],
  };
}

function ModelScene({
  url,
  activeAnimation,
  onStats,
  onLoadingChange,
}: {
  url: string;
  activeAnimation: string;
  onStats: (stats: ModelStats | null, error: string | null) => void;
  onLoadingChange: (isLoading: boolean) => void;
}) {
  const [sceneObj, setSceneObj] = useState<THREE.Object3D | null>(null);
  const [loading, setLoading] = useState(true);
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clipsRef = useRef<THREE.AnimationClip[]>([]);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const slimeRigRef = useRef<ViewerSlimeRig | null>(null);
  const activeAnimNameRef = useRef(activeAnimation);
  activeAnimNameRef.current = activeAnimation;
  const { gl, scene, camera } = useThree();
  const threeRef = useRef({ gl, scene, camera });
  threeRef.current = { gl, scene, camera };

  useEffect(() => {
    let cancelled = false;
    let mountedSlimeRig: ViewerSlimeRig | null = null;
    setLoading(true);
    onLoadingChange(true);
    setSceneObj(null);
    mixerRef.current = null;
    activeActionRef.current = null;
    clipsRef.current = [];
    slimeRigRef.current = null;
    onStats(null, null);

    loadDracoGLTF(url, false)
      .then(async (res) => {
        if (cancelled) return;
        const cloned = SkeletonUtils.clone(res.scene);
        cloned.updateMatrixWorld(true);

        let vertices = 0;
        let faces = 0;
        let meshes = 0;
        const materialsSet = new Set<THREE.Material>();
        let bones = 0;
        let spitSocket: THREE.Object3D | null = null;
        let lHip: THREE.Object3D | null = null;
        let rHip: THREE.Object3D | null = null;
        let lToe: THREE.Object3D | null = null;

        const clonedMatMap = new Map<THREE.Material, THREE.Material>();
        cloned.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            meshes++;
            const mesh = child as THREE.Mesh;
            mesh.frustumCulled = false;
            const geo = mesh.geometry;
            if (geo) {
              if (geo.index) {
                faces += geo.index.count / 3;
              } else if (geo.attributes.position) {
                faces += geo.attributes.position.count / 3;
              }
              if (geo.attributes.position) {
                vertices += geo.attributes.position.count;
              }
            }
            const prepareViewerMat = (src: THREE.Material) => {
              const cached = clonedMatMap.get(src);
              if (cached) return cached;
              const clonedMat = src.clone();
              if (clonedMat instanceof THREE.MeshStandardMaterial) {
                clonedMat.roughness = Math.max(clonedMat.roughness, 0.58);
                clonedMat.metalness = Math.min(clonedMat.metalness, 0.22);
                clonedMat.needsUpdate = true;
              }
              clonedMatMap.set(src, clonedMat);
              return clonedMat;
            };
            if (Array.isArray(mesh.material)) {
              mesh.material = mesh.material.map((m) => (m ? prepareViewerMat(m) : m));
              mesh.material.forEach((m) => m && materialsSet.add(m));
            } else if (mesh.material) {
              mesh.material = prepareViewerMat(mesh.material);
              materialsSet.add(mesh.material);
            }
          }
          if ((child as THREE.Bone).isBone) {
            bones++;
            if (child.name === "MouthSpitSocket") spitSocket = child;
            if (child.name === "LeftUpLeg") lHip = child;
            if (child.name === "RightUpLeg") rHip = child;
            if (child.name === "LeftToeBase") lToe = child;
          }
        });

        // Normalize viewport scale so tiny models (~0.08 units) and standard (~2.0 units) frame cleanly
        const box = new THREE.Box3().setFromObject(cloned);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 2.35 / maxDim;
        cloned.scale.setScalar(scale);

        // Rotate -X / +X facing models toward +Z camera front
        if (lHip && rHip && Math.abs((lHip as THREE.Object3D).position.z - (rHip as THREE.Object3D).position.z) > Math.abs((lHip as THREE.Object3D).position.x - (rHip as THREE.Object3D).position.x)) {
          const pointsMinusX = lToe ? (lToe as THREE.Object3D).position.x < 0 : false;
          cloned.rotation.y = pointsMinusX ? Math.PI / 2 : -Math.PI / 2;
        }
        cloned.updateMatrixWorld(true);

        if (spitSocket) {
          mountedSlimeRig = createViewerSlimeRig(spitSocket, 1 / scale);
          slimeRigRef.current = mountedSlimeRig;
        }

        const clips = res.animations ?? [];
        clipsRef.current = clips;
        if (clips.length > 0) {
          const mixer = new THREE.AnimationMixer(cloned);
          mixerRef.current = mixer;
          const initialClip =
            clips.find((c) => c.name === activeAnimNameRef.current) ?? clips[0];
          const action = mixer.clipAction(initialClip);
          action.play();
          activeActionRef.current = action;
        }

        const { gl: rGl, scene: rScene, camera: rCamera } = threeRef.current;
        await precompileGLTFShaders(cloned, rGl, rCamera, rScene);
        if (cancelled) return;

        setSceneObj(cloned);
        setLoading(false);
        onLoadingChange(false);

        onStats(
          {
            vertices,
            faces: Math.round(faces),
            meshes,
            materials: materialsSet.size,
            bones,
            animations: clips.length,
            animationNames: clips.map((c) => c.name),
          },
          null
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        onLoadingChange(false);
        setSceneObj(null);
        onStats(null, err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      if (mountedSlimeRig) {
        for (const d of mountedSlimeRig.disposables) d.dispose();
      }
    };
  }, [url]);

  useEffect(() => {
    const mixer = mixerRef.current;
    const clips = clipsRef.current;
    if (!mixer || clips.length === 0) return;
    const targetClip = clips.find((c) => c.name === activeAnimation) ?? clips[0];
    if (!targetClip) return;
    const nextAction = mixer.clipAction(targetClip);
    if (activeActionRef.current && activeActionRef.current !== nextAction) {
      activeActionRef.current.fadeOut(0.18);
    }
    nextAction.reset().fadeIn(0.18).play();
    activeActionRef.current = nextAction;
  }, [activeAnimation, sceneObj]);

  useFrame((_, dt) => {
    if (mixerRef.current) {
      mixerRef.current.update(dt);
    }
    const slimeRig = slimeRigRef.current;
    const action = activeActionRef.current;
    if (slimeRig && action) {
      const clip = action.getClip();
      const isSpit = clip.name === "Spit" && clip.duration > 0;
      if (isSpit) {
        const p = (action.time % clip.duration) / clip.duration;
        if (p > 0.08 && p < 0.92) {
          slimeRig.root.visible = true;
          const u = slimeRig.unitScale;
          const orbGrow = smoothPulse(p, 0.08, 0.34, 0.62);
          slimeRig.orb.visible = orbGrow > 0.02;
          slimeRig.orb.scale.setScalar(0.35 + orbGrow * 0.95);
          slimeRig.orb.position.set(0.06 * u, 0, 0);

          const streamPulse = smoothPulse(p, 0.28, 0.45, 0.72);
          slimeRig.stream.visible = streamPulse > 0.04;
          slimeRig.stream.scale.set(0.4 + streamPulse * 1.45, 0.4 + streamPulse * 0.7, 0.4 + streamPulse * 0.7);
          slimeRig.stream.position.set(-(0.16 + streamPulse * 0.26) * u, -0.02 * streamPulse * u, 0);

          for (const drop of slimeRig.drops) {
            const dtDrop = (p - drop.delay) / 0.52;
            if (dtDrop > 0 && dtDrop < 1) {
              drop.mesh.visible = true;
              drop.mesh.position.set(
                -dtDrop * drop.speed * u,
                (drop.arcY * dtDrop - 0.58 * dtDrop * dtDrop) * u,
                drop.spreadZ * dtDrop * u
              );
              drop.mesh.scale.setScalar(drop.baseScale * (1 - dtDrop * 0.45));
            } else {
              drop.mesh.visible = false;
            }
          }
        } else {
          slimeRig.root.visible = false;
        }
      } else {
        slimeRig.root.visible = false;
      }
    }
    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.22;
    }
  });

  if (loading || !sceneObj) {
    return (
      <mesh>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshBasicMaterial wireframe color="#ff3b2f" />
      </mesh>
    );
  }

  return (
    <group ref={groupRef}>
      <Center key={url} cacheKey={url}>
        <primitive object={sceneObj} />
      </Center>
    </group>
  );
}

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

export default function GlbViewerModal({ isOpen, onClose }: Props) {
  const [selectedUrl, setSelectedUrl] = useState(AVAILABLE_GLB_FILES[0].url);
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [activeAnimation, setActiveAnimation] = useState("Idle");

  useEffect(() => {
    if (stats?.animationNames.length) {
      if (!stats.animationNames.includes(activeAnimation)) {
        setActiveAnimation(stats.animationNames[0]);
      }
    }
  }, [stats, activeAnimation]);

  const isMobile = typeof window !== "undefined" && window.innerWidth <= 850;
  if (!isOpen) return null;

  return (
    <div className="glb-viewer-backdrop">
      <div className="glb-viewer-modal">
        {/* Header */}
        <div className="glb-viewer-header">
          <div>
            <span className="glb-viewer-eyebrow">Visualizador 3D</span>
            <h2 className="glb-viewer-title">Modelos 3D GLB / DRACO</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="X"
            className="glb-viewer-close"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="glb-viewer-body">
          {/* Sidebar / File selector */}
          <div className="glb-viewer-sidebar">
            <label className="glb-viewer-label">Selecione o modelo 3D (.glb):</label>
            <div className="glb-viewer-models">
              {AVAILABLE_GLB_FILES.map((file) => (
                <button
                  key={file.url}
                  onClick={() => {
                    if (file.url !== selectedUrl) {
                      setIsLoading(true);
                      setStats(null);
                      setErrorMsg(null);
                      setSelectedUrl(file.url);
                    }
                  }}
                  className={`glb-viewer-model-btn${selectedUrl === file.url ? " active" : ""}`}
                >
                  {file.name}
                  <div className="glb-viewer-model-url">{file.url}</div>
                </button>
              ))}
            </div>

            {stats && stats.animationNames.length > 0 && (
              <div className="glb-viewer-anim-box">
                <div className="glb-viewer-anim-title">Animações do Rig:</div>
                <div className="glb-viewer-anim-list">
                  {stats.animationNames.map((animName) => (
                    <button
                      key={animName}
                      onClick={() => setActiveAnimation(animName)}
                      className={`glb-viewer-anim-btn${activeAnimation === animName ? " active" : ""}`}
                    >
                      {animName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="glb-viewer-stats">
              <h3>Estatísticas do Modelo</h3>
              {errorMsg ? (
                <p className="glb-viewer-stats-msg error">{errorMsg}</p>
              ) : stats ? (
                <div className="glb-viewer-stats-grid">
                  <div>Vértices: <strong>{stats.vertices.toLocaleString()}</strong></div>
                  <div>Faces: <strong>{stats.faces.toLocaleString()}</strong></div>
                  <div>Malhas: <strong>{stats.meshes}</strong></div>
                  <div>Materiais: <strong>{stats.materials}</strong></div>
                  <div>Ossos: <strong>{stats.bones}</strong></div>
                  <div>Animações: <strong>{stats.animations}</strong></div>
                </div>
              ) : (
                <p className="glb-viewer-stats-msg">Carregando o personagem 3D...</p>
              )}
            </div>

            <div className="glb-viewer-autorotate">
              <input
                type="checkbox"
                id="autoRotate"
                checked={autoRotate}
                onChange={(e) => setAutoRotate(e.target.checked)}
              />
              <label htmlFor="autoRotate" style={{ cursor: "pointer" }}>Rotação automática</label>
            </div>
          </div>

          {/* 3D Viewport */}
          <div className="glb-viewer-viewport">
            <Canvas camera={{ position: isMobile ? [0, 1.35, 5.4] : [0, 1.5, 4.5], fov: 50 }}>
              <ambientLight intensity={1.35} />
              <hemisphereLight args={["#ffe8dc", "#2a1620", 1.15]} />
              <directionalLight position={[5, 8, 5]} intensity={1.9} castShadow />
              <directionalLight position={[-5, 2, -5]} intensity={0.85} />
              <directionalLight position={[0, 3, -6]} intensity={0.85} />
              <ModelScene
                url={selectedUrl}
                activeAnimation={activeAnimation}
                onStats={(st, err) => { setStats(st); setErrorMsg(err); }}
                onLoadingChange={setIsLoading}
              />
              <OrbitControls
                autoRotate={autoRotate}
                autoRotateSpeed={2.0}
                rotateSpeed={isMobile ? 0.65 : 1.0}
                zoomSpeed={isMobile ? 0.65 : 1.0}
                enablePan
                enableZoom
                enableRotate
              />
              <gridHelper args={[20, 20, "#522d33", "#28171c"]} position={[0, -1.0, 0]} />
            </Canvas>

            {isLoading && !errorMsg && (
              <div className="glb-viewer-loading-overlay" role="status" aria-live="polite">
                <div className="glb-viewer-loading-spinner" aria-hidden="true" />
                <span>Carregando o personagem 3D...</span>
              </div>
            )}

            {errorMsg && (
              <div className="glb-viewer-error-banner">
                <strong>Erro ao carregar arquivo GLB:</strong> {errorMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
