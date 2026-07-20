import { useEffect, useRef, useCallback } from 'react';
import { Engine, EngineConfig } from '../core/Engine';
import { globalEventBus } from '../core/EventBus';
import { useStore } from '../store/useStore';
import { EngineState, StrokeData, GestureEvent, HandSnapshot } from '../core/types';
import { KioskMode } from '../utils/KioskMode';

export function useEngine() {
  const engineRef = useRef<Engine | null>(null);
  const kioskRef = useRef<KioskMode | null>(null);
  const lastHandUpdateRef = useRef<number>(0);
  const staleIntervalRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const initialize = useCallback(async (canvas: HTMLCanvasElement) => {
    if (engineRef.current) return;

    lastHandUpdateRef.current = Date.now();

    const config: EngineConfig = { canvas, mode: 'camera' };
    const engine = new Engine(config);
    engineRef.current = engine;
    let cleanedUp = false;

    const unsubState = globalEventBus.on('engine_state', (state: EngineState) => {
      useStore.getState().setEngineState(state);
    });

    const unsubStroke = globalEventBus.on('stroke_added', (stroke: StrokeData) => {
      useStore.getState().addStroke(stroke);
    });

    const unsubStrokeErased = globalEventBus.on('stroke_erased', ({ strokeId }) => {
      useStore.getState().removeStroke(strokeId);
    });

    const unsubClear = globalEventBus.on('clear_canvas', () => {
      useStore.getState().clearAllStrokes();
    });

    const unsubHands = globalEventBus.on('hand_update', ({ hands }: { hands: HandSnapshot[] }) => {
      lastHandUpdateRef.current = Date.now();
      useStore.getState().setHands(
        hands.map((hand) => ({
          handedness: hand.handedness,
          landmarks: hand.landmarks,
          confidence: hand.confidence,
        })),
      );
      useStore.getState().setWebcamReady(true);
    });

    const unsubGesture = globalEventBus.on('gesture', (event: GestureEvent) => {
      kioskRef.current?.recordActivity();
      useStore.getState().setGesture(event.type, event.hand as 'Left' | 'Right', event.confidence);
    });

    if (staleIntervalRef.current === null) {
      staleIntervalRef.current = window.setInterval(() => {
        const now = Date.now();
        if (now - lastHandUpdateRef.current < 2400) return;

        const state = useStore.getState();
        if (state.freezeActive || state.freezeGraceActive || state.recoveryMode === 'reentry') return;
        if (state.hands.length === 0 && state.currentGesture === 'idle') return;

        useStore.getState().setHands([]);
        useStore.getState().setGesture('idle', 'Left', 0);
        useStore.getState().setGesture('idle', 'Right', 0);
      }, 300);
    }

    const kiosk = new KioskMode({ fullscreenEnabled: false });
    kioskRef.current = kiosk;
    kiosk.enable(() => {
      const s = useStore.getState();
      s.setGesture('idle', 'Left', 0);
      s.setGesture('idle', 'Right', 0);
      s.setCursor(null, null);
      s.setColorPaletteActive(false);
      s.setColorHoverIndex(null);
      s.setIsDrawing(false);
      s.setIsErasing(false);
      s.setCursorMode(false);
      s.setIdleSeconds(0);
      s.setShowTutorial(true);
      engineRef.current?.getStrokeEngine().clearAll();
    });

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      unsubState();
      unsubStroke();
      unsubStrokeErased();
      unsubClear();
      unsubHands();
      unsubGesture();
      if (staleIntervalRef.current !== null) {
        window.clearInterval(staleIntervalRef.current);
        staleIntervalRef.current = null;
      }
      kiosk.disable();
      if (kioskRef.current === kiosk) kioskRef.current = null;
      if (engineRef.current === engine) engineRef.current = null;
      void engine.destroy();
    };
    cleanupRef.current = cleanup;

    await engine.start();

    if (cleanedUp) void engine.destroy();
    return cleanup;
  }, []);

  const getEngine = useCallback((): Engine | null => {
    return engineRef.current;
  }, []);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  return { initialize, getEngine, engineRef };
}
