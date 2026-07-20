type EventHandler<T = unknown> = (event: T) => void;

export interface EventMap {
  gesture: import('./types').GestureEvent;
  hand_update: { hands: import('./types').HandSnapshot[] };
  engine_state: import('./types').EngineState;
  error: Error;
  clear_canvas: void;
  stroke_added: import('./types').StrokeData;
  stroke_update: import('./types').StrokeData;
  stroke_erased: { strokeId: string };
  undo: void;
  fps_update: number;
  action: import('./types').Action;
}

type EventName = keyof EventMap & string;
type StoredEventHandler = EventHandler<EventMap[EventName]>;

export class EventBus {
  private handlers = new Map<EventName, Set<StoredEventHandler>>();
  private onceHandlers = new Map<EventName, Set<StoredEventHandler>>();

  on<K extends EventName>(event: K, handler: EventHandler<EventMap[K]>): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    const storedHandler = handler as StoredEventHandler;
    this.handlers.get(event)!.add(storedHandler);
    return () => this.handlers.get(event)?.delete(storedHandler);
  }

  once<K extends EventName>(event: K, handler: EventHandler<EventMap[K]>): void {
    if (!this.onceHandlers.has(event)) {
      this.onceHandlers.set(event, new Set());
    }
    this.onceHandlers.get(event)!.add(handler as StoredEventHandler);
  }

  emit<K extends EventName>(
    event: K,
    ...args: EventMap[K] extends void ? [] : [data: EventMap[K]]
  ): void {
    const data = args[0] as EventMap[EventName];
    const handlers = this.handlers.get(event);
    if (handlers) {
      for (const h of handlers) {
        h(data);
      }
    }
    const once = this.onceHandlers.get(event);
    if (once) {
      for (const h of once) {
        h(data);
      }
      this.onceHandlers.delete(event);
    }
  }

  removeAll(): void {
    this.handlers.clear();
    this.onceHandlers.clear();
  }
}

export const globalEventBus = new EventBus();
