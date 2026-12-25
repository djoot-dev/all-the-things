[@djoot-dev/all-the-things-sdk](../index.md) / resolvePath

# Function: resolvePath()

```ts
function resolvePath(host, filePath): string;
```

Defined in: [utils.ts:12](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/utils.ts#L12)

Joins `filePath` onto `host.workspace.path` unless `filePath` is already absolute.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `host` | `Pick`\<[`HostAPI`](../interfaces/HostAPI.md), `"workspace"`\> |
| `filePath` | `string` |

## Returns

`string`
