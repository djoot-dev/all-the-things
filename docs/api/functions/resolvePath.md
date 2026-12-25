[@all-the-things/plugin-sdk](../index.md) / resolvePath

# Function: resolvePath()

```ts
function resolvePath(host, filePath): string;
```

Defined in: [utils.ts:12](https://github.com/djoot-dev/all-the-things/blob/c6ed1f347907dcfb88621fbc6795d7ae837845be/packages/plugin-sdk/src/utils.ts#L12)

Joins `filePath` onto `host.workspace.path` unless `filePath` is already absolute.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `host` | `Pick`\<[`HostAPI`](../interfaces/HostAPI.md), `"workspace"`\> |
| `filePath` | `string` |

## Returns

`string`
