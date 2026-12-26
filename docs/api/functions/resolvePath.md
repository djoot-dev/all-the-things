[@djoot-dev/all-the-things-sdk](../index.md) / resolvePath

# Function: resolvePath()

```ts
function resolvePath(host, filePath): string;
```

Defined in: [utils.ts:12](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/utils.ts#L12)

Joins `filePath` onto `host.workspace.path` unless `filePath` is already absolute.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `host` | `Pick`\<[`HostAPI`](../interfaces/HostAPI.md), `"workspace"`\> |
| `filePath` | `string` |

## Returns

`string`
