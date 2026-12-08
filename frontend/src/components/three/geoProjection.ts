import * as THREE from 'three';

/**
 * Exact Web Mercator (EPSG:3857) Slippy-Tile Projection centered on Cuddalore Port (INCUD).
 * Aligns 3D vessel/berth lat/lon coordinates 1:1 with real Esri World Imagery satellite tiles.
 */
export const TILE_ZOOM = 13;
export const TILE_WORLD_SIZE = 16; // 1 zoom-13 tile (~4.78 km) = 16 Three.js scene units
export const PORT_LAT = 11.7165;
export const PORT_LON = 79.7764;

export function latLonToTileFloat(lat: number, lon: number, zoom = TILE_ZOOM): [number, number] {
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return [x, y];
}

const [PORT_TX, PORT_TY] = latLonToTileFloat(PORT_LAT, PORT_LON, TILE_ZOOM);

// Tile grid centered around Cuddalore Port (xt: 5910..5914, yt: 3826..3829)
export const BASE_TX = Math.floor(PORT_TX); // 5911
export const BASE_TY = Math.floor(PORT_TY); // 3827

/**
 * Convert geographic (lat, lon) into Three.js world (x, z) meters-proportional units
 * matching the satellite tile grid centered on Cuddalore Port.
 */
export function latLonToScene(lat: number, lon: number): [number, number] {
  const [tx, ty] = latLonToTileFloat(lat, lon, TILE_ZOOM);
  const dx = (tx - PORT_TX) * TILE_WORLD_SIZE;
  const dz = (ty - PORT_TY) * TILE_WORLD_SIZE;
  return [
    Math.max(-24, Math.min(48, dx)),
    Math.max(-28, Math.min(28, dz)),
  ];
}

export function tileCenterInScene(xt: number, yt: number): [number, number] {
  const cx = (xt + 0.5 - PORT_TX) * TILE_WORLD_SIZE;
  const cz = (yt + 0.5 - PORT_TY) * TILE_WORLD_SIZE;
  return [cx, cz];
}

export interface SatelliteTileSpec {
  key: string;
  xt: number;
  yt: number;
  x: number;
  z: number;
  url: string;
}

export function getCuddaloreSatelliteTiles(): SatelliteTileSpec[] {
  const tiles: SatelliteTileSpec[] = [];
  // 5 columns (west inland -> east Bay of Bengal) x 4 rows (north -> south)
  for (let dx = -1; dx <= 3; dx++) {
    for (let dy = -1; dy <= 2; dy++) {
      const xt = BASE_TX + dx;
      const yt = BASE_TY + dy;
      const [x, z] = tileCenterInScene(xt, yt);
      tiles.push({
        key: `${TILE_ZOOM}-${xt}-${yt}`,
        xt,
        yt,
        x,
        z,
        url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${TILE_ZOOM}/${yt}/${xt}`,
      });
    }
  }
  return tiles;
}

export function loadTileTextureWithFallback(
  url: string,
  fallbackTexture: THREE.Texture,
  onLoad: (tex: THREE.Texture) => void
): () => void {
  let cancelled = false;
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  loader.load(
    url,
    (tex) => {
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      onLoad(tex);
    },
    undefined,
    () => {
      if (!cancelled) onLoad(fallbackTexture);
    }
  );
  return () => {
    cancelled = true;
  };
}
