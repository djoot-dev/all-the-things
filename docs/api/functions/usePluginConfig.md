[@all-the-things/plugin-sdk](../index.md) / usePluginConfig

# Function: usePluginConfig()

```ts
function usePluginConfig<T>(host, defaults): PluginConfigState<T>;
```

Defined in: [vue.ts:24](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/vue.ts#L24)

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
