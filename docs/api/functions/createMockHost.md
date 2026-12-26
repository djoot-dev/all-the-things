[@djoot-dev/all-the-things-sdk](../index.md) / createMockHost

# Function: createMockHost()

```ts
function createMockHost(overrides?): HostAPI;
```

Defined in: [testing.ts:6](https://github.com/djoot-dev/all-the-things/blob/473d65cbb2e95d02aee0ac094160aed783f0e825/packages/plugin-sdk/src/testing.ts#L6)

Creates an in-memory mock HostAPI suitable for unit-testing plugin logic outside Tauri.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `overrides?` | `Partial`\<[`HostAPI`](../interfaces/HostAPI.md)\> |

## Returns

[`HostAPI`](../interfaces/HostAPI.md)
