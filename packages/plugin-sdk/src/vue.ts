import { inject, ref, onScopeDispose, type InjectionKey, type Ref } from "vue";
import type { HostAPI } from "./host-api.js";

/** Injection key provided by the host shell around every mounted plugin component. */
export const HOST_KEY: InjectionKey<HostAPI> = Symbol("all-the-things-host");

/** Returns the scoped HostAPI for the currently mounted plugin component. */
export function useHost(): HostAPI {
  const host = inject(HOST_KEY);
  if (!host) {
    throw new Error("useHost() must be called inside a component mounted by the All the Things host.");
  }
  return host;
}

export interface PluginConfigState<T> {
  config: Ref<T>;
  ready: Ref<boolean>;
  reload: () => Promise<void>;
  save: (next: T) => Promise<void>;
}

/** Reactive wrapper around `host.config` that stays synced with external config updates. */
export function usePluginConfig<T>(host: HostAPI, defaults: T): PluginConfigState<T> {
  const config = ref<T>(defaults) as Ref<T>;
  const ready = ref(false);

  const reload = async () => {
    const loaded = await host.config.get<T>();
    config.value = loaded ?? defaults;
    ready.value = true;
  };

  const save = async (next: T) => {
    await host.config.set(next);
    config.value = next;
  };

  const unsub = host.config.onChange<T>((next) => {
    config.value = next ?? defaults;
  });

  onScopeDispose(unsub);
  void reload();

  return { config, ready, reload, save };
}
