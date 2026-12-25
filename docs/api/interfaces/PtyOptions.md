[@djoot-dev/all-the-things-sdk](../index.md) / PtyOptions

# Interface: PtyOptions

Defined in: [host-api.ts:42](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L42)

## Extends

- `Omit`\<[`SpawnOptions`](SpawnOptions.md), `"command"`\>

## Properties

| Property | Type | Description | Inherited from | Defined in |
| ------ | ------ | ------ | ------ | ------ |
| <a id="property-args"></a> `args?` | `string`[] | - | [`SpawnOptions`](SpawnOptions.md).[`args`](SpawnOptions.md#property-args) | [host-api.ts:15](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L15) |
| <a id="property-cwd"></a> `cwd?` | `string` | - | [`SpawnOptions`](SpawnOptions.md).[`cwd`](SpawnOptions.md#property-cwd) | [host-api.ts:16](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L16) |
| <a id="property-env"></a> `env?` | `Record`\<`string`, `string`\> | - | [`SpawnOptions`](SpawnOptions.md).[`env`](SpawnOptions.md#property-env) | [host-api.ts:17](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L17) |
| <a id="property-label"></a> `label?` | `string` | Optional display label shown in process listings. | [`SpawnOptions`](SpawnOptions.md).[`label`](SpawnOptions.md#property-label) | [host-api.ts:19](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L19) |
| <a id="property-command"></a> `command?` | `string` | Command to spawn; defaults to the user's configured system shell when omitted. | - | [host-api.ts:44](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L44) |
| <a id="property-cols"></a> `cols?` | `number` | - | - | [host-api.ts:45](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L45) |
| <a id="property-rows"></a> `rows?` | `number` | - | - | [host-api.ts:46](https://github.com/djoot-dev/all-the-things/blob/6d88017703c2b5e44c382449c339814f78b6c040/packages/plugin-sdk/src/host-api.ts#L46) |
