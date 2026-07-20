import { beforeEach, describe, expect, it } from 'vitest';
import { StrokeEngine } from '../src/drawing/StrokeEngine';
import { useStore } from '../src/store/useStore';

describe('StrokeEngine bookkeeping', () => {
  beforeEach(() => {
    useStore.setState({ strokes: [], strokeCount: 0 });
  });

  it('keeps its count in sync when strokes are erased', () => {
    const engine = new StrokeEngine();
    const first = engine.addStroke(
      [{ x: 0, y: 0, z: 0 }, { x: 0.1, y: 0.1, z: 0 }],
      '#ffffff',
      3,
      'Right',
    );
    engine.addStroke(
      [{ x: 1, y: 1, z: 0 }, { x: 1.1, y: 1.1, z: 0 }],
      '#ffffff',
      3,
      'Right',
    );

    expect(engine.getStrokeCount()).toBe(2);
    engine.removeStroke(first.id);
    expect(engine.getStrokeCount()).toBe(1);
    engine.eraseStrokesAtPoint(1, 1, 0.05);
    expect(engine.getStrokeCount()).toBe(0);
  });

  it('clears redo history after a new stroke is added', () => {
    const engine = new StrokeEngine();
    engine.addStroke(
      [{ x: 0, y: 0, z: 0 }, { x: 0.1, y: 0.1, z: 0 }],
      '#ffffff',
      3,
      'Right',
    );
    engine.undo();
    engine.addStroke(
      [{ x: 1, y: 1, z: 0 }, { x: 1.1, y: 1.1, z: 0 }],
      '#ffffff',
      3,
      'Left',
    );

    expect(engine.redo()).toBeNull();
  });

  it('keeps the Zustand stroke count synchronized after removal', () => {
    const stroke = {
      id: 'stroke-1',
      points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 0 }],
      color: '#ffffff',
      width: 3,
      hand: 'Right' as const,
      createdAt: 1,
    };
    useStore.getState().addStroke(stroke);
    useStore.getState().removeStroke(stroke.id);

    expect(useStore.getState().strokes).toEqual([]);
    expect(useStore.getState().strokeCount).toBe(0);
  });
});
