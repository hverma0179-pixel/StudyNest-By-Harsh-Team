import { useCallback, useEffect, useState, type RefObject } from 'react';

/**
 * Hybrid full-screen controller:
 * Attempts native Fullscreen API first, and falls back smoothly to a fixed
 * viewport distraction-free overlay when running inside restricted iframes.
 */
export function useFullscreen(targetRef?: RefObject<HTMLElement | null>) {
  const [isOverlay, setIsOverlay] = useState(false);
  const [isNative, setIsNative] = useState(false);

  const isFullscreen = isNative || isOverlay;

  useEffect(() => {
    function handleChange() {
      const active = Boolean(document.fullscreenElement);
      setIsNative(active);
      if (!active) {
        setIsOverlay(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isOverlay && !document.fullscreenElement) {
        setIsOverlay(false);
      }
    }

    document.addEventListener('fullscreenchange', handleChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOverlay]);

  const enter = useCallback(async () => {
    const el = targetRef?.current ?? document.documentElement;
    setIsOverlay(true);
    if (typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        setIsNative(true);
      } catch {
        // Iframe or browser policy blocked native fullscreen; keep clean overlay fallback active
        setIsNative(false);
      }
    }
  }, [targetRef]);

  const exit = useCallback(async () => {
    setIsOverlay(false);
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore safely
      }
    }
    setIsNative(false);
  }, []);

  const toggle = useCallback(() => {
    if (isFullscreen) {
      void exit();
    } else {
      void enter();
    }
  }, [isFullscreen, enter, exit]);

  return { isFullscreen, isNative, enter, exit, toggle };
}
