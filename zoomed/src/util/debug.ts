export interface QueryFlags {
  debug: boolean;
  demo: boolean;
  autostart: boolean;
}

export function readQueryFlags(): QueryFlags {
  if (typeof window === 'undefined') {
    return { debug: false, demo: false, autostart: false };
  }
  const params = new URLSearchParams(window.location.search);
  const isTruthy = (key: string) => {
    if (!params.has(key)) return false;
    const val = params.get(key);
    return val === '' || val === '1' || val === 'true';
  };
  return {
    debug: isTruthy('debug'),
    demo: isTruthy('demo'),
    autostart: isTruthy('autostart'),
  };
}

export interface DemoSample {
  id: string;
  label: string;
  src: string;
}

export const DEMO_SAMPLES: DemoSample[] = [
  { id: 'poolside', label: 'Poolside', src: '/sample/poolside.jpg' },
  { id: 'cafe', label: 'Café table', src: '/sample/cafe.jpg' },
  { id: 'courtyard', label: 'Courtyard', src: '/sample/courtyard.jpg' },
];
