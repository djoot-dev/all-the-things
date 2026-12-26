[@djoot-dev/all-the-things-sdk](../index.md) / usePluginConfig

# Function: usePluginConfig()

```ts
function usePluginConfig<T>(host, defaults): PluginConfigState<T>;
```

Defined in: [vue.ts:24](https://github.com/djoot-dev/all-the-things/blob/473d65cbb2e95d02aee0ac094160aed783f0e825/packages/plugin-sdk/src/vue.ts#L24)

Reactive wrapper around `host.config` that stays synced with external config updates.

## Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t"></a> `T` |

## Parameters

| Parameter | Type |
| ------ | ------ |
| `host` | [`HostAPI`](../interfaces/HostAPI.md) |
| `defaults` | `T` |

## Returns

[`PluginConfigState`](../interfaces/PluginConfigState.md)\<`T`\>
