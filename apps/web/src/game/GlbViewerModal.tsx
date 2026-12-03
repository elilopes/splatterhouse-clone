import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Center } from "@react-three/drei";
import * as THREE from "three";
import { loadDracoGLTF } from "./characters/DracoGLTFLoader";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

const AVAILABLE_GLB_FILES = [
  { name: "Rick Taylor 3D (v1)", url: "/rick-taylor-3D.glb" },
  { name: "Rick Taylor 3D (v2 - Ultra)", url: "/rick-taylor-3D-2.glb" },
  { name: "Monstro 07", url: "/splatter-monstro07.glb" },
  { name: "Monstro 08", url: "/splatter-monstro08.glb" },
  { name: "Monstro 09", url: "/splatter-monstro09.glb" },
  { name: "Monstro 10", url: "/splatter-monstro10.glb" },
  { name: "Monstro 11 (Legado)", url: "/splatter-monstro11.glb" },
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
};

function ModelScene({ url, onStats }: { url: string; onStats: (stats: ModelStats | null, error: string | null) => void }) {
  const [gltf, setGltf] = useState<GLTF | null>(null);
  const [loading, setLoading] = useState(true);
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    onStats(null, null);

    loadDracoGLTF(url, false)
      .then((res) => {
        if (cancelled) return;
        setGltf(res);
        setLoading(false);

        let vertices = 0;
        let faces = 0;
        let meshes = 0;
        const materialsSet = new Set<THREE.Material>();
        let bones = 0;

        res.scene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            meshes++;
            const mesh = child as THREE.Mesh;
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
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => m && materialsSet.add(m));
          }
          if ((child as THREE.Bone).isBone) {
            bones++;
          }
        });

        onStats(
          {
            vertices,
            faces: Math.round(faces),
            meshes,
            materials: materialsSet.size,
            bones,
            animations: res.animations.length,
          },
          null
        );
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setGltf(null);
        onStats(null, err instanceof Error ? err.message : String(err));
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  useFrame((_, dt) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += dt * 0.25;
    }
  });

  if (loading || !gltf) {
    return (
      <mesh>
        <boxGeometry args={[0.5, 0.5, 0.5]} />
        <meshBasicMaterial wireframe color="#ff3b2f" />
      </mesh>
    );
  }

  return (
    <group ref={groupRef}>
      <Center>
        <primitive object={gltf.scene} />
      </Center>
    </group>
  );
}

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

export default function GlbViewerModal({ isOpen, onClose }: Props) {
  const [selectedUrl, setSelectedUrl] = useState(AVAILABLE_GLB_FILES[1].url);
  const [stats, setStats] = useState<ModelStats | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);

  if (!isOpen) return null;

  return (
    <div className="pause-overlay" style={{ display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, background: "rgba(10, 5, 8, 0.92)", backdropFilter: "blur(8px)" }}>
      <div style={{ width: "90%", maxWidth: "1100px", height: "85vh", background: "#181216", border: "1px solid #522d33", borderRadius: "10px", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 12px 40px rgba(0,0,0,0.8)" }}>
        
        {/* Header */}
        <div style={{ padding: "1rem 1.5rem", borderBottom: "1px solid #3c1f24", display: "flex", alignItems: "center", justifyContent: "between", background: "#21151a" }}>
          <div>
            <span style={{ fontSize: "0.75rem", letterSpacing: "2px", color: "#b84545", textTransform: "uppercase", fontWeight: "bold" }}>Visualizador 3D</span>
            <h2 style={{ margin: 0, fontSize: "1.4rem", color: "#f7efe8", fontFamily: "serif" }}>Visualizador de Arquivos GLB com DRACO</h2>
          </div>
          <button
            onClick={onClose}
            style={{ background: "#873b36", color: "#fff", border: "none", padding: "0.5rem 1.25rem", borderRadius: "4px", fontWeight: "bold", cursor: "pointer", fontSize: "0.9rem" }}
          >
            FECHAR ✕
          </button>
        </div>

        {/* Content Body */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
          
          {/* Sidebar / File selector */}
          <div style={{ width: "320px", background: "#140e11", borderRight: "1px solid #3c1f24", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem", overflowY: "auto" }}>
            <label style={{ fontSize: "0.85rem", fontWeight: "bold", color: "#d0b8b8" }}>Selecione o modelo 3D (.glb):</label>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {AVAILABLE_GLB_FILES.map((file) => (
                <button
                  key={file.url}
                  onClick={() => setSelectedUrl(file.url)}
                  style={{
                    textAlign: "left",
                    padding: "0.75rem 1rem",
                    background: selectedUrl === file.url ? "#3c1a1e" : "#1e151a",
                    border: selectedUrl === file.url ? "1px solid #b84545" : "1px solid #2d1c21",
                    color: selectedUrl === file.url ? "#fff" : "#b8acaa",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontWeight: selectedUrl === file.url ? "bold" : "normal",
                    transition: "all 0.2s",
                  }}
                >
                  {file.name}
                  <div style={{ fontSize: "0.7rem", color: "#826a6a", marginTop: "2px" }}>{file.url}</div>
                </button>
              ))}
            </div>

            <div style={{ marginTop: "auto", background: "#1b1115", padding: "1rem", borderRadius: "6px", border: "1px solid #321c22" }}>
              <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "0.9rem", color: "#f0dfd4" }}>Estatísticas do Modelo</h3>
              {errorMsg ? (
                <p style={{ margin: 0, fontSize: "0.8rem", color: "#ff5a4f" }}>{errorMsg}</p>
              ) : stats ? (
                <div style={{ fontSize: "0.8rem", display: "flex", flexDirection: "column", gap: "0.3rem", color: "#c4b2b2" }}>
                  <div>Vértices: <strong>{stats.vertices.toLocaleString()}</strong></div>
                  <div>Faces / Polígonos: <strong>{stats.faces.toLocaleString()}</strong></div>
                  <div>Malhas (Meshes): <strong>{stats.meshes}</strong></div>
                  <div>Materiais: <strong>{stats.materials}</strong></div>
                  <div>Ossos (Bones): <strong>{stats.bones}</strong></div>
                  <div>Animações: <strong>{stats.animations}</strong></div>
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: "0.8rem", color: "#8a7575" }}>Carregando modelo e decodificando Draco...</p>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", color: "#c4b2b2" }}>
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
          <div style={{ flex: 1, position: "relative", background: "#0c080b" }}>
            <Canvas camera={{ position: [0, 1.5, 4.5], fov: 50 }}>
              <ambientLight intensity={1.2} />
              <directionalLight position={[5, 8, 5]} intensity={1.8} castShadow />
              <directionalLight position={[-5, -2, -5]} intensity={0.5} />
              <ModelScene url={selectedUrl} onStats={(st, err) => { setStats(st); setErrorMsg(err); }} />
              <OrbitControls autoRotate={autoRotate} autoRotateSpeed={2.0} enablePan enableZoom enableRotate />
              <gridHelper args={[20, 20, "#522d33", "#28171c"]} position={[0, -1.0, 0]} />
            </Canvas>

            {errorMsg && (
              <div style={{ position: "absolute", top: "1rem", left: "1rem", right: "1rem", background: "rgba(135, 59, 54, 0.9)", color: "#fff", padding: "1rem", borderRadius: "6px", fontSize: "0.9rem" }}>
                <strong>Erro ao carregar arquivo GLB:</strong> {errorMsg}
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
}
