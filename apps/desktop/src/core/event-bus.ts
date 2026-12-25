import type { Unsubscribe } from "@djoot-dev/all-the-things-sdk";

type Listener<T = unknown> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<string, Set<Listener>>();

  emit<T = unknown>(topic: string, payload: T): void {
    const bucket = this.listeners.get(topic);
    if (!bucket) return;
    for (const cb of bucket) {
      try {
        cb(payload);
      } catch (err) {
        console.error(`[EventBus] listener error for "${topic}"`, err);
      }
    }
  }

  on<T = unknown>(topic: string, cb: Listener<T>): Unsubscribe {
    let bucket = this.listeners.get(topic);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(topic, bucket);
    }
    bucket.add(cb as Listener);
    return () => {
      bucket?.delete(cb as Listener);
      if (bucket && bucket.size === 0) {
        this.listeners.delete(topic);
      }
    };
  }
}
