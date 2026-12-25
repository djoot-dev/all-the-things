[@djoot-dev/all-the-things-sdk](../index.md) / createMockHost

# Function: createMockHost()

```ts
function createMockHost(overrides?): HostAPI;
```

Defined in: [testing.ts:6](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/testing.ts#L6)

Creates an in-memory mock HostAPI suitable for unit-testing plugin logic outside Tauri.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `overrides?` | `Partial`\<[`HostAPI`](../interfaces/HostAPI.md)\> |

## Returns

[`HostAPI`](../interfaces/HostAPI.md)
