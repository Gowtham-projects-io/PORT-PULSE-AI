import { useEffect, useState } from 'react';

export type DeviceTier = 'small-mobile' | 'mobile' | 'tablet' | 'laptop' | 'desktop';

export interface DeviceProfile {
  width: number;
  tier: DeviceTier;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isLowPower: boolean;
  reducedMotion: boolean;
  oceanSegments: number;
  dpr: [number, number];
  antialias: boolean;
  simplified3D: boolean;
}

function computeProfile(): DeviceProfile {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  let tier: DeviceTier = 'desktop';
  if (width < 375) tier = 'small-mobile';
  else if (width < 768) tier = 'mobile';
  else if (width < 1024) tier = 'tablet';
  else if (width < 1536) tier = 'laptop';

  const isMobile = width < 768;
  const isTablet = width >= 768 && width < 1024;
  const isDesktop = width >= 1024;

  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 8 : 8;
  const mem = typeof navigator !== 'undefined' ? (navigator as any).deviceMemory || 8 : 8;
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isLowPower = cores <= 4 || mem <= 4 || reducedMotion;

  return {
    width,
    tier,
    isMobile,
    isTablet,
    isDesktop,
    isLowPower,
    reducedMotion,
    oceanSegments: isMobile || isLowPower ? 40 : isTablet ? 64 : 96,
    dpr: isMobile || isLowPower ? [1, 1] : isTablet ? [1, 1.25] : [1, 1.5],
    antialias: !isLowPower,
    simplified3D: isMobile || isLowPower,
  };
}

export function useDeviceProfile(): DeviceProfile {
  const [profile, setProfile] = useState<DeviceProfile>(() => computeProfile());

  useEffect(() => {
    const onResize = () => setProfile(computeProfile());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return profile;
}
