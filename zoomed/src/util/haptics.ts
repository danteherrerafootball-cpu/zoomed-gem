function vibrateSafe(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore on unsupported platforms (e.g. iOS Safari)
  }
}

export function vibrateShutter(): void {
  vibrateSafe(10);
}

export function vibrateReady(): void {
  vibrateSafe(15);
}

export function vibrateTap(): void {
  vibrateSafe(6);
}
