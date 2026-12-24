[@all-the-things/plugin-sdk](../index.md) / PluginConfigState

# Interface: PluginConfigState\<T\>

Defined in: [vue.ts:16](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/vue.ts#L16)

## Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t"></a> `T` |

## Properties

| Property | Type | Defined in |
| ------ | ------ | ------ |
| <a id="property-config"></a> `config` | `Ref`\<`T`\> | [vue.ts:17](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/vue.ts#L17) |
| <a id="property-ready"></a> `ready` | `Ref`\<`boolean`\> | [vue.ts:18](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/vue.ts#L18) |
| <a id="property-reload"></a> `reload` | () => `Promise`\<`void`\> | [vue.ts:19](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/vue.ts#L19) |
| <a id="property-save"></a> `save` | (`next`) => `Promise`\<`void`\> | [vue.ts:20](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/vue.ts#L20) |
