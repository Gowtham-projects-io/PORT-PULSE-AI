import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Detailed, Html, Line, OrbitControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { Berth, MarineWeather, Vessel } from '../../types';
import { useDeviceProfile } from '../../hooks/useDeviceProfile';
import {
  getCuddaloreSatelliteTiles,
  latLonToScene,
  loadTileTextureWithFallback,
  SatelliteTileSpec,
  TILE_WORLD_SIZE,
} from './geoProjection';
import {
  createCoastalConcreteTexture,
  createCoastlineTerrainTexture,
  createOceanShaderMaterial,
  createRockBreakwaterTexture,
} from './pbrTextures';

export { latLonToScene };

export type CameraMode = 'port' | 'satellite' | 'drone' | 'vessel' | 'berth' | 'overview' | 'free';

export const MARITIME_OPERATIONAL_STAGES = [
  '1. Vessel Approaching Port',
  '2. Entering Navigation Channel',
  '3. Moving Towards Anchorage',
  '4. Waiting at Anchorage',
  '5. Berth Allocation Confirmed',
  '6. Approaching Assigned Berth',
  '7. Maneuvering & Docking',
  '8. Vessel Berthed',
  '9. Cargo Operations Active',
  '10. Vessel Departure',
] as const;

export function deriveOperationalStage(v: Vessel): string {
  if (v.operational_status === 'Berthed') return MARITIME_OPERATIONAL_STAGES[8];
  if (v.operational_status === 'Departed') return MARITIME_OPERATIONAL_STAGES[9];
  if (v.operational_status === 'Anchored') return MARITIME_OPERATIONAL_STAGES[3];
  if (v.operational_status === 'Waiting') return MARITIME_OPERATIONAL_STAGES[4];
  if (v.distance_to_port_nm <= 3.5) return MARITIME_OPERATIONAL_STAGES[5];
  if (v.distance_to_port_nm <= 7.0) return MARITIME_OPERATIONAL_STAGES[1];
  return MARITIME_OPERATIONAL_STAGES[0];
}

// Stage waypoints (x, z, headingDeg) grounded on real Cuddalore Port coordinates
const STAGE_WAYPOINTS: Array<{ x: number; z: number; heading: number }> = [
  { x: 24.0, z: -4.8, heading: 256 }, // 1. Approaching Port
  { x: 13.5, z: -2.0, heading: 262 }, // 2. Entering Channel
  { x: 9.2, z: 1.6, heading: 225 },   // 3. Moving Towards Anchorage
  { x: 7.4, z: 4.5, heading: 300 },   // 4. Waiting at Anchorage
  { x: 6.2, z: 3.4, heading: 285 },   // 5. Berth Allocation Confirmed
  { x: 3.2, z: 0.4, heading: 270 },   // 6. Approaching Assigned Berth
  { x: 1.2, z: -1.4, heading: 215 },  // 7. Maneuvering & Docking
  { x: 0.72, z: -2.2, heading: 184 }, // 8. Vessel Berthed
  { x: 0.72, z: -2.2, heading: 184 }, // 9. Cargo Operations Active
  { x: 11.5, z: 2.2, heading: 105 },  // 10. Vessel Departure
];

function createSculptedHullGeometry(length: number, beam: number, depth: number): THREE.ExtrudeGeometry {
  const halfL = length / 2;
  const halfB = beam / 2;
  const shape = new THREE.Shape();
  // Rounded transom stern -> midships parallel body -> curved Bezier bow
  shape.moveTo(-halfL, -halfB * 0.68);
  shape.quadraticCurveTo(-halfL * 1.04, 0, -halfL, halfB * 0.68);
  shape.lineTo(halfL * 0.35, halfB);
  shape.quadraticCurveTo(halfL * 0.86, halfB * 0.8, halfL * 1.08, 0);
  shape.quadraticCurveTo(halfL * 0.86, -halfB * 0.8, halfL * 0.35, -halfB);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geom.rotateX(Math.PI / 2);
  return geom;
}

const SatelliteTileMesh: React.FC<{
  spec: SatelliteTileSpec;
  fallbackTex: THREE.Texture;
}> = ({ spec, fallbackTex }) => {
  const [tex, setTex] = useState<THREE.Texture>(fallbackTex);

  useEffect(() => {
    let loadedTex: THREE.Texture | null = null;
    const cancel = loadTileTextureWithFallback(spec.url, fallbackTex, (t) => {
      if (t !== fallbackTex) loadedTex = t;
      setTex(t);
    });
    return () => {
      cancel();
      if (loadedTex) loadedTex.dispose();
    };
  }, [spec.url, fallbackTex]);

  return (
    <mesh position={[spec.x, 0.01, spec.z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[TILE_WORLD_SIZE, TILE_WORLD_SIZE]} />
      <meshStandardMaterial map={tex} roughness={0.92} metalness={0.04} />
    </mesh>
  );
};

const SatelliteCoastalGround: React.FC = () => {
  const tiles = useMemo(() => getCuddaloreSatelliteTiles(), []);
  const fallbackTex = useMemo(() => createCoastlineTerrainTexture(), []);

  useEffect(() => {
    return () => {
      fallbackTex.dispose();
    };
  }, [fallbackTex]);

  return (
    <group>
      {tiles.map((t) => (
        <SatelliteTileMesh key={t.key} spec={t} fallbackTex={fallbackTex} />
      ))}
    </group>
  );
};

const RealisticOcean: React.FC<{
  waveHeight: number;
  windSpeed: number;
  segments: number;
}> = ({ waveHeight, windSpeed, segments }) => {
  const mat = useMemo(() => createOceanShaderMaterial(waveHeight, windSpeed), []);

  useEffect(() => {
    mat.uniforms.uWaveAmp.value = Math.max(0.04, Math.min(0.32, waveHeight * 0.1));
    mat.uniforms.uWindFactor.value = Math.max(0.5, Math.min(2.2, windSpeed / 14.0));
  }, [mat, waveHeight, windSpeed]);

  useEffect(() => {
    return () => {
      mat.dispose();
    };
  }, [mat]);

  useFrame(({ clock }) => {
    mat.uniforms.uTime.value = clock.getElapsedTime();
  });

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[14, 0.06, 0]} material={mat}>
      <planeGeometry args={[200, 200, segments, segments]} />
    </mesh>
  );
};

const QuayCrane: React.FC<{ position: [number, number, number]; active?: boolean }> = ({
  position,
  active = false,
}) => {
  const jibRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!jibRef.current || !active) return;
    jibRef.current.rotation.y = Math.sin(clock.getElapsedTime() * 0.28) * 0.22;
  });

  return (
    <group position={position}>
      <mesh position={[0, 0.28, 0]}>
        <boxGeometry args={[0.85, 0.42, 0.95]} />
        <meshStandardMaterial color="#364148" metalness={0.55} roughness={0.45} />
      </mesh>
      <group ref={jibRef} position={[0, 0.48, 0]}>
        <mesh position={[0, 1.15, 0]}>
          <cylinderGeometry args={[0.18, 0.28, 2.3, 10]} />
          <meshStandardMaterial color="#d28528" metalness={0.4} roughness={0.42} />
        </mesh>
        <mesh position={[0.24, 1.4, 0.18]}>
          <boxGeometry args={[0.38, 0.34, 0.3]} />
          <meshStandardMaterial color="#edf1f2" roughness={0.35} />
        </mesh>
        <mesh position={[-0.6, 1.25, 0]}>
          <boxGeometry args={[0.65, 0.36, 0.44]} />
          <meshStandardMaterial color="#2b3337" metalness={0.5} roughness={0.5} />
        </mesh>
        <mesh position={[1.15, 2.25, 0]} rotation={[0, 0, 0.42]}>
          <boxGeometry args={[2.9, 0.14, 0.18]} />
          <meshStandardMaterial color="#d28528" metalness={0.42} roughness={0.4} />
        </mesh>
        <mesh position={[2.25, 1.68, 0]}>
          <cylinderGeometry args={[0.018, 0.018, 1.8, 6]} />
          <meshStandardMaterial color="#222" metalness={0.8} />
        </mesh>
        <mesh position={[2.25, 0.78, 0]}>
          <boxGeometry args={[0.34, 0.08, 0.7]} />
          <meshStandardMaterial color="#c94038" roughness={0.4} />
        </mesh>
      </group>
    </group>
  );
};

const CuddaloreRealPort: React.FC<{
  berths: Berth[];
  showBerths: boolean;
  simplified3D?: boolean;
}> = ({ berths, showBerths, simplified3D = false }) => {
  const concreteTex = useMemo(() => createCoastalConcreteTexture(), []);
  const rockTex = useMemo(() => createRockBreakwaterTexture(), []);

  useEffect(() => {
    return () => {
      concreteTex.dispose();
      rockTex.dispose();
    };
  }, [concreteTex, rockTex]);

  return (
    <group>
      {/* Real-world Cuddalore Harbor Concrete Quay & Terminal Yard along shoreline (x ~ -0.5) */}
      <group position={[-1.4, 0, 0]}>
        <mesh position={[-1.2, 0.34, 0]} receiveShadow>
          <boxGeometry args={[3.2, 0.68, 11.2]} />
          <meshStandardMaterial map={concreteTex} roughness={0.82} metalness={0.08} />
        </mesh>

        {/* Concrete Quay Wall Coping */}
        <mesh position={[0.45, 0.38, 0]}>
          <boxGeometry args={[0.35, 0.76, 11.2]} />
          <meshStandardMaterial color="#9aa2a0" roughness={0.75} />
        </mesh>

        {/* Industrial Port Warehouses & Control Building */}
        {[
          [-1.8, -3.2, 1.6, 0.85, 2.8, '#627078'],
          [-1.8, 2.8, 1.5, 0.8, 2.4, '#6e777d'],
          [-2.2, 0.0, 1.1, 0.95, 1.4, '#e2e7e8'],
        ].map(([x, z, w, h, d, col], i) => (
          <mesh key={i} position={[x as number, 0.68 + (h as number) / 2, z as number]}>
            <boxGeometry args={[w as number, h as number, d as number]} />
            <meshStandardMaterial color={col as string} roughness={0.62} metalness={0.22} />
          </mesh>
        ))}

        {/* Coastal Cargo Tanks & Bulk Stockpile */}
        <mesh position={[-1.7, 1.05, 4.7]}>
          <cylinderGeometry args={[0.42, 0.42, 0.75, 16]} />
          <meshStandardMaterial color="#cfd6d8" metalness={0.45} roughness={0.38} />
        </mesh>
        <mesh position={[-0.7, 0.82, 4.1]} scale={[0.9, 0.42, 1.2]}>
          <dodecahedronGeometry args={[0.8, 1]} />
          <meshStandardMaterial color="#302d2a" roughness={0.95} />
        </mesh>

        {/* Weathered Shipping Containers */}
        {!simplified3D &&
          [
            [-0.7, -3.6, '#1f5b82'],
            [-0.7, -2.4, '#8f392d'],
            [-1.2, -3.0, '#2e6b56'],
          ].map(([x, z, color], idx) => (
            <mesh key={idx} position={[x as number, 0.86, z as number]}>
              <boxGeometry args={[0.46, 0.34, 1.0]} />
              <meshStandardMaterial color={color as string} roughness={0.65} metalness={0.18} />
            </mesh>
          ))}

        {/* Two Configurable Demonstration Berths & Quay Cranes */}
        {berths.map((b, idx) => {
          const zPos = (idx - (berths.length - 1) / 2) * 4.4;
          const statusColor =
            b.operational_status === 'Available'
              ? '#269B72'
              : b.operational_status === 'Reserved'
              ? '#E5A441'
              : b.operational_status === 'Maintenance'
              ? '#718397'
              : '#D95F69';
          const isOccupied = b.physical_status === 'Occupied';

          return (
            <group key={b.id} position={[0, 0, zPos]}>
              {[-0.9, 0.9].slice(0, Math.min(2, b.cranes_count)).map((cz, cIdx) => (
                <QuayCrane key={cIdx} position={[0.05, 0.68, cz]} active={isOccupied} />
              ))}

              {showBerths && (
                <group position={[1.45, 0.14, 0]}>
                  <mesh rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[1.6, 3.6]} />
                    <meshBasicMaterial color={statusColor} transparent opacity={0.2} side={THREE.DoubleSide} />
                  </mesh>
                  <Line
                    points={[
                      [-0.8, 0.02, -1.8],
                      [0.8, 0.02, -1.8],
                      [0.8, 0.02, 1.8],
                      [-0.8, 0.02, 1.8],
                      [-0.8, 0.02, -1.8],
                    ]}
                    color={statusColor}
                    lineWidth={2}
                  />
                  <Html position={[0, 1.6, 0]} center distanceFactor={24}>
                    <div className="px-2 py-0.5 rounded bg-[#FFFFFF]/95 border border-[#DCE5EC] text-[10px] whitespace-nowrap font-mono text-[#183247] pointer-events-none shadow-sm">
                      <span className="font-bold" style={{ color: statusColor }}>
                        {b.berth_code}
                      </span>{' '}
                      · {b.operational_status} (Demo)
                    </div>
                  </Html>
                </group>
              )}
            </group>
          );
        })}
      </group>

      {/* Cuddalore North & South Stone Breakwaters & Navigation Channel Buoys */}
      <group>
        <mesh position={[0.8, 0.25, -6.2]} rotation={[0, -0.18, 0]}>
          <boxGeometry args={[5.8, 0.52, 0.72]} />
          <meshStandardMaterial map={rockTex} roughness={0.95} />
        </mesh>
        <mesh position={[0.8, 0.25, 6.2]} rotation={[0, 0.18, 0]}>
          <boxGeometry args={[5.8, 0.52, 0.72]} />
          <meshStandardMaterial map={rockTex} roughness={0.95} />
        </mesh>

        {[
          [4.8, -4.2, '#D95F69'],
          [9.5, -2.8, '#D95F69'],
          [4.8, 4.2, '#269B72'],
          [9.5, 2.8, '#269B72'],
        ].map(([bx, bz, bcol], i) => (
          <group key={i} position={[bx as number, 0.12, bz as number]}>
            <mesh position={[0, 0.16, 0]}>
              <cylinderGeometry args={[0.1, 0.18, 0.34, 10]} />
              <meshStandardMaterial color={bcol as string} roughness={0.45} />
            </mesh>
            <mesh position={[0, 0.38, 0]}>
              <sphereGeometry args={[0.05, 8, 8]} />
              <meshBasicMaterial color={bcol as string} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};

const RealisticVessel3D: React.FC<{
  vessel: Vessel;
  position: [number, number, number];
  headingDeg: number;
  isSelected: boolean;
  hasConflict: boolean;
  onSelect: () => void;
  waveHeight: number;
  showLabel: boolean;
}> = ({ vessel, position, headingDeg, isSelected, hasConflict, onSelect, waveHeight, showLabel }) => {
  const groupRef = useRef<THREE.Group>(null);
  const headingRad = -((headingDeg - 90) * Math.PI) / 180;

  // Sculpted curved hulls cached per vessel
  const { lowerHullGeom, upperHullGeom } = useMemo(() => {
    return {
      lowerHullGeom: createSculptedHullGeometry(2.6, 0.68, 0.2),
      upperHullGeom: createSculptedHullGeometry(2.74, 0.74, 0.24),
    };
  }, []);

  useEffect(() => {
    return () => {
      lowerHullGeom.dispose();
      upperHullGeom.dispose();
    };
  }, [lowerHullGeom, upperHullGeom]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const amp = vessel.operational_status === 'Berthed' ? 0.018 : Math.min(0.11, waveHeight * 0.04);
    groupRef.current.position.y = 0.14 + Math.sin(t * 1.45 + vessel.id) * amp;
    groupRef.current.rotation.z =
      Math.cos(t * 1.15 + vessel.id) * (vessel.operational_status === 'Berthed' ? 0.006 : 0.02);
  });

  const scaleFactor = Math.max(0.75, Math.min(1.15, vessel.length_m / 195));
  const isWaiting = vessel.operational_status === 'Anchored' || vessel.operational_status === 'Waiting';

  const freeboardColor =
    vessel.vessel_type === 'Oil Tanker'
      ? '#4e1f26'
      : vessel.vessel_type === 'Bulk Carrier'
      ? '#243440'
      : '#1b2b38';

  const markerColor = hasConflict ? '#D95F69' : isWaiting ? '#E5A441' : '#078F91';

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, headingRad, 0]}
      scale={[scaleFactor, scaleFactor, scaleFactor]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Digital Twin Marker Ring */}
      {(isSelected || hasConflict || isWaiting) && (
        <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.85, 2.08, 40]} />
          <meshBasicMaterial color={isSelected ? '#078F91' : markerColor} transparent opacity={0.9} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Level-of-Detail (LOD) Commercial Ship Mesh */}
      <Detailed distances={[0, 32, 65]}>
        {/* High-Detail Close-Up Ship */}
        <group>
          <mesh geometry={lowerHullGeom} position={[0, 0.16, 0]}>
            <meshStandardMaterial color="#6e2323" roughness={0.58} metalness={0.18} />
          </mesh>
          <mesh geometry={upperHullGeom} position={[0, 0.36, 0]}>
            <meshStandardMaterial color={freeboardColor} roughness={0.48} metalness={0.32} />
          </mesh>
          {/* Multi-deck Bridge */}
          <group position={[-0.88, 0.36, 0]}>
            <mesh position={[0, 0.3, 0]}>
              <boxGeometry args={[0.42, 0.56, 0.58]} />
              <meshStandardMaterial color="#eef2f3" roughness={0.42} />
            </mesh>
            <mesh position={[0.04, 0.52, 0]}>
              <boxGeometry args={[0.34, 0.12, 0.74]} />
              <meshStandardMaterial color="#eef2f3" roughness={0.4} />
            </mesh>
            <mesh position={[0.22, 0.52, 0]}>
              <boxGeometry args={[0.02, 0.08, 0.66]} />
              <meshStandardMaterial color="#122730" metalness={0.85} roughness={0.15} />
            </mesh>
            <mesh position={[0, 0.74, 0]}>
              <cylinderGeometry args={[0.02, 0.032, 0.34, 8]} />
              <meshStandardMaterial color="#cfd8dc" metalness={0.6} />
            </mesh>
            <mesh position={[-0.28, 0.4, 0]}>
              <boxGeometry args={[0.18, 0.32, 0.2]} />
              <meshStandardMaterial color="#9e2f36" roughness={0.5} />
            </mesh>
          </group>

          {/* Cargo Type Specific Superstructures */}
          {vessel.vessel_type === 'Oil Tanker' ? (
            <group position={[0.18, 0.41, 0]}>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.038, 0.038, 1.65, 8]} />
                <meshStandardMaterial color="#b0bec5" metalness={0.7} roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.025, 0.13]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.032, 0.032, 1.65, 8]} />
                <meshStandardMaterial color="#b0bec5" metalness={0.7} roughness={0.35} />
              </mesh>
            </group>
          ) : vessel.vessel_type === 'Bulk Carrier' ? (
            <group position={[0.2, 0.42, 0]}>
              {[-0.54, -0.18, 0.18, 0.54].map((hx, idx) => (
                <mesh key={idx} position={[hx, 0, 0]}>
                  <boxGeometry args={[0.28, 0.11, 0.48]} />
                  <meshStandardMaterial color="#7b3f36" roughness={0.72} />
                </mesh>
              ))}
            </group>
          ) : (
            <group position={[0.2, 0.38, 0]}>
              {[
                [-0.48, 0.1, -0.14, '#1d5b7f'],
                [-0.48, 0.1, 0.14, '#963b30'],
                [-0.08, 0.1, -0.14, '#2b6b58'],
                [-0.08, 0.1, 0.14, '#b67d2e'],
                [0.32, 0.1, -0.14, '#3b4e63'],
                [0.32, 0.1, 0.14, '#1d5b7f'],
                [-0.28, 0.28, 0, '#963b30'],
                [0.12, 0.28, 0, '#2b6b58'],
              ].map(([cx, cy, cz, col], i) => (
                <mesh key={i} position={[cx as number, cy as number, cz as number]}>
                  <boxGeometry args={[0.36, 0.18, 0.22]} />
                  <meshStandardMaterial color={col as string} roughness={0.62} metalness={0.18} />
                </mesh>
              ))}
            </group>
          )}
        </group>

        {/* Mid-Range LOD */}
        <group>
          <mesh geometry={upperHullGeom} position={[0, 0.3, 0]}>
            <meshStandardMaterial color={freeboardColor} roughness={0.5} />
          </mesh>
          <mesh position={[-0.88, 0.62, 0]}>
            <boxGeometry args={[0.42, 0.52, 0.56]} />
            <meshStandardMaterial color="#eef2f3" />
          </mesh>
        </group>

        {/* Far / Satellite LOD */}
        <mesh geometry={upperHullGeom} position={[0, 0.25, 0]}>
          <meshStandardMaterial color={freeboardColor} roughness={0.6} />
        </mesh>
      </Detailed>

      {/* Soft Kelvin V-Wake Foam when steaming */}
      {vessel.speed_knots > 0.6 && (
        <group position={[-1.8, -0.06, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0.18]} position={[-0.55, 0, 0.2]}>
            <planeGeometry args={[1.6, 0.12]} />
            <meshBasicMaterial color="#e6f4f7" transparent opacity={0.38} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, -0.18]} position={[-0.55, 0, -0.2]}>
            <planeGeometry args={[1.6, 0.12]} />
            <meshBasicMaterial color="#e6f4f7" transparent opacity={0.38} />
          </mesh>
        </group>
      )}

      {showLabel && (
        <Html position={[0, 1.45, 0]} center distanceFactor={28}>
          <div
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
            className={`cursor-pointer px-2 py-0.5 rounded-md text-[10px] font-mono whitespace-nowrap border shadow-md transition ${
              isSelected
                ? 'bg-[#FFFFFF] border-[#078F91] text-[#078F91] font-bold'
                : 'bg-[#FFFFFF]/92 border-[#DCE5EC] text-[#183247]'
            }`}
          >
            <span className="inline-block w-1.5 h-1.5 rounded-full mr-1" style={{ backgroundColor: markerColor }} />
            <span className="font-semibold">{vessel.name}</span> · {vessel.speed_knots.toFixed(1)} kn
          </div>
        </Html>
      )}
    </group>
  );
};

const CameraController: React.FC<{
  cameraMode: CameraMode;
  selectedPos: [number, number, number] | null;
}> = ({ cameraMode, selectedPos }) => {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const desiredPos = useRef(new THREE.Vector3(16, 13, 18));
  const desiredTarget = useRef(new THREE.Vector3(2, 0, 0));

  useEffect(() => {
    if (cameraMode === 'port' || cameraMode === 'overview') {
      desiredPos.current.set(17, 13.5, 19);
      desiredTarget.current.set(2.5, 0, 0);
    } else if (cameraMode === 'satellite') {
      desiredPos.current.set(5, 42, 0.5);
      desiredTarget.current.set(5, 0, 0);
    } else if (cameraMode === 'berth') {
      desiredPos.current.set(5.5, 4.8, 7.5);
      desiredTarget.current.set(-0.6, 0.5, 0);
    } else if (cameraMode === 'vessel' && selectedPos) {
      desiredPos.current.set(selectedPos[0] + 5.8, 3.8, selectedPos[2] + 6.2);
      desiredTarget.current.set(selectedPos[0], 0.35, selectedPos[2]);
    }
  }, [cameraMode, selectedPos]);

  useFrame(({ clock }, delta) => {
    if (cameraMode === 'free') return;
    if (cameraMode === 'drone') {
      const t = clock.getElapsedTime() * 0.14;
      const dx = 3.5 + Math.cos(t) * 14.5;
      const dz = Math.sin(t) * 13.0;
      camera.position.lerp(new THREE.Vector3(dx, 8.2, dz), Math.min(1, delta * 1.5));
      if (controlsRef.current) {
        controlsRef.current.target.lerp(new THREE.Vector3(0.5, 0.4, 0), Math.min(1, delta * 2.0));
        controlsRef.current.update();
      }
      return;
    }

    const alpha = Math.min(1, delta * 2.4);
    camera.position.lerp(desiredPos.current, alpha);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget.current, alpha);
      controlsRef.current.update();
    }
  });

  return <OrbitControls ref={controlsRef} maxPolarAngle={Math.PI / 2.1} minDistance={3.5} maxDistance={72} />;
};

interface OceanScene3DProps {
  vessels: Vessel[];
  berths: Berth[];
  weather: MarineWeather | null;
  selectedVesselId: number | null;
  onSelectVessel: (id: number) => void;
  showRoutes: boolean;
  showAnchorage: boolean;
  showBerths: boolean;
  showLabels?: boolean;
  cameraPreset: CameraMode | string;
  onCameraInteract?: () => void;
  conflictVesselIds?: number[];
  operationStageIndex?: number | null;
}

export const OceanScene3D: React.FC<OceanScene3DProps> = React.memo(({
  vessels,
  berths,
  weather,
  selectedVesselId,
  onSelectVessel,
  showRoutes,
  showAnchorage,
  showBerths,
  showLabels = true,
  cameraPreset,
  onCameraInteract,
  conflictVesselIds = [],
  operationStageIndex = null,
}) => {
  const [contextLost, setContextLost] = useState(false);
  const device = useDeviceProfile();
  const waveHeight = weather?.wave_height_m ?? 1.2;
  const windSpeed = weather?.wind_speed_knots ?? 13.5;

  const vesselTransforms = useMemo(() => {
    const map = new Map<number, { pos: [number, number, number]; heading: number }>();
    vessels.forEach((v) => {
      if (operationStageIndex !== null && v.id === selectedVesselId) {
        const wp = STAGE_WAYPOINTS[Math.max(0, Math.min(9, operationStageIndex))];
        map.set(v.id, { pos: [wp.x, 0.14, wp.z], heading: wp.heading });
      } else if (v.operational_status === 'Berthed') {
        const bIdx = berths.findIndex((b) => b.current_assignment?.vessel_id === v.id);
        const idx = bIdx >= 0 ? bIdx : 0;
        const z = (idx - (berths.length - 1) / 2) * 4.4;
        map.set(v.id, { pos: [0.72, 0.14, z], heading: 184 });
      } else {
        const [x, z] = latLonToScene(v.latitude, v.longitude);
        map.set(v.id, { pos: [x, 0.14, z], heading: v.heading_deg });
      }
    });
    return map;
  }, [vessels, berths, operationStageIndex, selectedVesselId]);

  const selectedPos = selectedVesselId ? vesselTransforms.get(selectedVesselId)?.pos || null : null;

  return (
    <div
      className="relative w-full h-full rounded-xl overflow-hidden bg-[#b6dcf0]"
      onPointerDown={() => onCameraInteract && onCameraInteract()}
    >
      {contextLost && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#FFFFFF]/92 text-xs text-[#183247] gap-2 p-4 text-center">
          <span>3D WebGL context paused by browser GPU driver — restoring...</span>
        </div>
      )}
      <Canvas
        dpr={device.dpr}
        gl={{
          antialias: device.antialias,
          powerPreference: 'default',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
        camera={{ position: [17, 13.5, 19], fov: device.isMobile ? 52 : 44 }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          canvas.addEventListener('webglcontextrestored', () => {
            setContextLost(false);
          });
        }}
      >
        <fog attach="fog" args={['#c8dfeb', 75, 200]} />
        <Sky sunPosition={[80, 36, -45]} turbidity={5.8} rayleigh={1.3} mieCoefficient={0.004} mieDirectionalG={0.82} />

        <hemisphereLight args={['#d2eaf7', '#44554d', 0.9]} />
        <directionalLight position={[45, 38, -28]} intensity={1.95} color="#fff5e0" />
        <directionalLight position={[-25, 18, 20]} intensity={0.45} color="#b2d6ea" />

        {/* Real-world Esri World Imagery Satellite Tiles aligned 1:1 with Cuddalore */}
        <SatelliteCoastalGround />

        {/* Animated GLSL Bay of Bengal Water Shader */}
        <RealisticOcean waveHeight={waveHeight} windSpeed={windSpeed} segments={device.oceanSegments} />

        <CuddaloreRealPort berths={berths} showBerths={showBerths} simplified3D={device.simplified3D} />

        {/* Outer Anchorage Waiting Zone */}
        {showAnchorage && (
          <group position={[7.4, 0.12, 4.5]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.8, 3.05, 52]} />
              <meshBasicMaterial color="#E5A441" transparent opacity={0.85} side={THREE.DoubleSide} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[2.8, 52]} />
              <meshBasicMaterial color="#E5A441" transparent opacity={0.1} side={THREE.DoubleSide} />
            </mesh>
            <Html position={[0, 1.1, 0]} center distanceFactor={32}>
              <div className="px-2 py-0.5 rounded bg-[#FFFFFF]/95 border border-[#E5A441] text-[10px] font-mono font-semibold text-[#9C650D] whitespace-nowrap pointer-events-none shadow-sm">
                ANCHORAGE WAITING ZONE
              </div>
            </Html>
          </group>
        )}

        {/* AI Virtual Arrival Engine Teal Navigation Routes */}
        {showRoutes && (
          <group>
            <Line
              points={[
                [30, 0.16, -5.8],
                [16, 0.16, -2.2],
                [6.5, 0.16, -0.6],
                [1.1, 0.16, -2.2],
              ]}
              color="#078F91"
              lineWidth={2.5}
              transparent
              opacity={0.92}
            />
            <Line
              points={[
                [28, 0.16, 7.4],
                [14, 0.16, 3.6],
                [6.5, 0.16, 1.5],
                [1.1, 0.16, 2.2],
              ]}
              color="#39B9C6"
              lineWidth={2.0}
              dashed
              dashSize={0.9}
              gapSize={0.45}
            />
          </group>
        )}

        {/* Sculpted LOD Commercial Vessels */}
        {vessels.map((v) => {
          const tf = vesselTransforms.get(v.id) || { pos: [8, 0.14, 0] as [number, number, number], heading: 260 };
          return (
            <RealisticVessel3D
              key={v.id}
              vessel={v}
              position={tf.pos}
              headingDeg={tf.heading}
              isSelected={v.id === selectedVesselId}
              hasConflict={conflictVesselIds.includes(v.id)}
              onSelect={() => onSelectVessel(v.id)}
              waveHeight={waveHeight}
              showLabel={showLabels}
            />
          );
        })}

        <CameraController cameraMode={(cameraPreset as CameraMode) || 'port'} selectedPos={selectedPos} />
      </Canvas>
    </div>
  );
});
