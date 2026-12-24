[@all-the-things/plugin-sdk](../index.md) / resolvePath

# Function: resolvePath()

```ts
function resolvePath(host, filePath): string;
```

Defined in: [utils.ts:12](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/utils.ts#L12)

Joins `filePath` onto `host.workspace.path` unless `filePath` is already absolute.

## Parameters

| Parameter | Type |
| ------ | ------ |
| `host` | `Pick`\<[`HostAPI`](../interfaces/HostAPI.md), `"workspace"`\> |
| `filePath` | `string` |

## Returns

`string`
