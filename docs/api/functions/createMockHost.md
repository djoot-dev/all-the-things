[@all-the-things/plugin-sdk](../index.md) / createMockHost

# Function: createMockHost()

```ts
function createMockHost(overrides?): HostAPI;
```

Defined in: [testing.ts:6](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/testing.ts#L6)

Creates an in-memory mock HostAPI suitable for unit-testing plugin logic outside Tauri.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `overrides?` | `Partial`\<[`HostAPI`](../interfaces/HostAPI.md)\> |

## Returns

[`HostAPI`](../interfaces/HostAPI.md)
