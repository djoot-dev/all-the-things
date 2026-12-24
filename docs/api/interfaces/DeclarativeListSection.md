[@all-the-things/plugin-sdk](../index.md) / DeclarativeListSection

# Interface: DeclarativeListSection

Defined in: [host-api.ts:130](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/host-api.ts#L130)

## Properties

| Property | Type | Defined in |
| ------ | ------ | ------ |
| <a id="property-type"></a> `type` | `"list"` | [host-api.ts:131](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/host-api.ts#L131) |
| <a id="property-title"></a> `title?` | `string` | [host-api.ts:132](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/host-api.ts#L132) |
| <a id="property-emptytext"></a> `emptyText?` | `string` | [host-api.ts:133](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/host-api.ts#L133) |
| <a id="property-items"></a> `items` | \{ `id`: `string`; `title`: `string`; `subtitle?`: `string`; `badge?`: [`HomeCardBadge`](HomeCardBadge.md); `actions?`: [`DeclarativeViewAction`](DeclarativeViewAction.md)[]; `onClick?`: () => `void` \| `Promise`\<`void`\>; \}[] | [host-api.ts:134](https://github.com/djoot-dev/all-the-things/blob/8d032b5e9f99dc34db4c4e85fc58d13d8cb5b81c/packages/plugin-sdk/src/host-api.ts#L134) |
