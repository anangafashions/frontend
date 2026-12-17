
"use client";

import React, { useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Environment } from "@react-three/drei";
import * as THREE from "three";

type FitType = "regular" | "slim";

interface TShirtAvatarViewerProps {
  color?: string;
  fit?: FitType;
}

function createRingGeometry(
  rings: { y: number; rx: number; rz: number; cx?: number }[],
  segments = 40
) {
  const vertices: number[] = [];
  const indices: number[] = [];

  rings.forEach((ring) => {
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      vertices.push(
        (ring.cx || 0) + Math.cos(angle) * ring.rx,
        ring.y,
        Math.sin(angle) * ring.rz
      );
    }
  });

  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const a = r * (segments + 1) + i;
      const b = a + segments + 1;

      indices.push(a, a + 1, b);
      indices.push(a + 1, b + 1, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3)
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return geometry;
}

function Body({ fit, color }: { fit: FitType; color: string }) {
  const slim = fit === "slim";

  const torsoWidth = slim ? 0.35 : 0.39;
  const waistWidth = slim ? 0.30 : 0.35;

  const torsoGeometry = useMemo(
    () =>
      createRingGeometry([
        { y: 1.05, rx: waistWidth, rz: 0.17 },
        { y: 1.20, rx: waistWidth * 1.02, rz: 0.18 },
        { y: 1.40, rx: torsoWidth * 0.91, rz: 0.20 },
        { y: 1.60, rx: torsoWidth, rz: 0.22 },
        { y: 1.76, rx: torsoWidth * 0.96, rz: 0.21 },
        { y: 1.86, rx: torsoWidth * 0.72, rz: 0.17 },
      ]),
    [slim, torsoWidth, waistWidth]
  );

  const shirtGeometry = useMemo(
    () =>
      createRingGeometry([
        { y: 1.04, rx: waistWidth + 0.035, rz: 0.205 },
        { y: 1.20, rx: waistWidth + 0.045, rz: 0.22 },
        { y: 1.40, rx: torsoWidth * 0.92 + 0.035, rz: 0.235 },
        { y: 1.60, rx: torsoWidth + 0.045, rz: 0.255 },
        { y: 1.76, rx: torsoWidth + 0.025, rz: 0.245 },
        { y: 1.86, rx: torsoWidth * 0.74, rz: 0.20 },
      ]),
    [slim, torsoWidth, waistWidth]
  );

  return (
    <group>
      {/* Legs */}
      {[-1, 1].map((side) => (
        <group key={`leg-${side}`}>
          <mesh position={[side * 0.17, 0.70, 0]}>
            <capsuleGeometry args={[0.125, 0.58, 8, 18]} />
            <meshStandardMaterial color="#333333" roughness={0.9} />
          </mesh>

          <mesh position={[side * 0.17, 0.31, 0]}>
            <capsuleGeometry args={[0.105, 0.52, 8, 18]} />
            <meshStandardMaterial color="#333333" roughness={0.9} />
          </mesh>

          <mesh position={[side * 0.17, 0.07, 0.08]}>
            <boxGeometry args={[0.16, 0.10, 0.30]} />
            <meshStandardMaterial color="#222222" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Neck */}
      <mesh position={[0, 1.91, 0]}>
        <cylinderGeometry args={[0.085, 0.09, 0.17, 24]} />
        <meshStandardMaterial color="#c99a7b" roughness={0.85} />
      </mesh>

      {/* Head */}
      <mesh position={[0, 2.12, 0]}>
        <sphereGeometry args={[0.155, 32, 32]} />
        <meshStandardMaterial color="#c99a7b" roughness={0.85} />
      </mesh>

      {/* Torso */}
      <mesh geometry={torsoGeometry}>
        <meshStandardMaterial
          color="#c99a7b"
          roughness={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Shirt */}
      <mesh geometry={shirtGeometry}>
        <meshStandardMaterial
          color={color}
          roughness={0.88}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Sleeves and arms */}
      {[-1, 1].map((side) => (
        <group key={`arm-${side}`}>
          {/* Sleeve */}
          <mesh
            position={[side * 0.43, 1.68, 0]}
            rotation={[0, 0, side * -0.42]}
          >
            <cylinderGeometry args={[0.145, 0.125, 0.34, 32, 1, true]} />
            <meshStandardMaterial
              color={color}
              roughness={0.88}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Upper arm */}
          <mesh
            position={[side * 0.51, 1.44, 0]}
            rotation={[0, 0, side * -0.12]}
          >
            <capsuleGeometry args={[0.095, 0.43, 6, 16]} />
            <meshStandardMaterial color="#c99a7b" roughness={0.85} />
          </mesh>

          {/* Forearm */}
          <mesh position={[side * 0.58, 1.14, 0]}>
            <capsuleGeometry args={[0.075, 0.30, 6, 16]} />
            <meshStandardMaterial color="#c99a7b" roughness={0.85} />
          </mesh>

          {/* Hand */}
          <mesh position={[side * 0.60, 0.93, 0]}>
            <sphereGeometry args={[0.09, 16, 16]} />
            <meshStandardMaterial color="#c99a7b" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Shirt hem */}
      <mesh position={[0, 1.045, 0]}>
        <torusGeometry args={[waistWidth + 0.035, 0.012, 8, 40]} />
        <meshStandardMaterial color={color} roughness={0.88} />
      </mesh>
    </group>
  );
}

export default function TShirtAvatarViewer({
  color = "#222222",
  fit = "regular",
}: TShirtAvatarViewerProps) {
  return (
    <div style={{ width: "100%", height: "100%", minHeight: 550 }}>
      <Canvas camera={{ position: [0, 1.45, 4.0], fov: 36 }} shadows>
        <ambientLight intensity={1.2} />

        <directionalLight position={[3, 5, 4]} intensity={2} castShadow />
        <directionalLight position={[-3, 3, -2]} intensity={0.8} />

        <Environment preset="studio" />

        <group position={[0, -0.03, 0]}>
          <Body fit={fit} color={color} />
        </group>

        <OrbitControls
          enablePan={false}
          enableZoom={true}
          minDistance={2.8}
          maxDistance={6}
          target={[0, 1.45, 0]}
          rotateSpeed={0.8}
        />
      </Canvas>
    </div>
  );
}
