import { useEffect, useState } from 'react';

/**
 * React 19 StrictMode-safe object URL hook.
 * Creates the URL inside the effect and revokes that exact URL in cleanup,
 * avoiding premature revocation during StrictMode's double-invocation pass.
 */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);
    return () => {
      URL.revokeObjectURL(nextUrl);
    };
  }, [blob]);

  return url;
}
