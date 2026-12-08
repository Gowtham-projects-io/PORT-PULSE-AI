import '@testing-library/jest-dom/vitest';

// Mock ResizeObserver for Recharts / Leaflet in jsdom
globalThis.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};
