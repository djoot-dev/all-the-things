[@djoot-dev/all-the-things-sdk](../index.md) / createMockHost

# Function: createMockHost()

```ts
function createMockHost(overrides?): HostAPI;
```

Defined in: [testing.ts:6](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/testing.ts#L6)

Creates an in-memory mock HostAPI suitable for unit-testing plugin logic outside Tauri.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `overrides?` | `Partial`\<[`HostAPI`](../interfaces/HostAPI.md)\> |

## Returns

[`HostAPI`](../interfaces/HostAPI.md)
