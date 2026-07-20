import { useEffect, useRef } from 'react';
import { Engine } from '../core/Engine';
import { useEngine } from '../hooks/useEngine';

interface ThreeCanvasProps {
  onEngineReady?: (engine: Engine) => void;
}

export function ThreeCanvas({ onEngineReady }: ThreeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { initialize, getEngine } = useEngine();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cleanup: (() => void) | undefined;
    let disposed = false;

    const init = async () => {
      cleanup = await initialize(canvas);
      if (disposed) {
        cleanup?.();
        return;
      }
      const engine = getEngine();
      if (engine && onEngineReady) {
        onEngineReady(engine);
      }
    };

    init();

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [initialize, getEngine, onEngineReady]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        display: 'block',
        width: '100%',
        height: '100%',
        cursor: 'crosshair',
      }}
    />
  );
}
