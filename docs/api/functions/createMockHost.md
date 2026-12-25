[@all-the-things/plugin-sdk](../index.md) / createMockHost

# Function: createMockHost()

```ts
function createMockHost(overrides?): HostAPI;
```

Defined in: [testing.ts:6](https://github.com/djoot-dev/all-the-things/blob/c6ed1f347907dcfb88621fbc6795d7ae837845be/packages/plugin-sdk/src/testing.ts#L6)

Creates an in-memory mock HostAPI suitable for unit-testing plugin logic outside Tauri.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `overrides?` | `Partial`\<[`HostAPI`](../interfaces/HostAPI.md)\> |

## Returns

[`HostAPI`](../interfaces/HostAPI.md)
