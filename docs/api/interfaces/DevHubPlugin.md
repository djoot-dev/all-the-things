[@djoot-dev/all-the-things-sdk](../index.md) / DevHubPlugin

# Interface: DevHubPlugin

Defined in: [host-api.ts:299](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L299)

## Properties

| Property | Type | Defined in |
| ------ | ------ | ------ |
| <a id="property-manifest"></a> `manifest` | [`PluginManifest`](PluginManifest.md) | [host-api.ts:300](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L300) |
| <a id="property-ui"></a> `ui?` | [`PluginUIContributions`](PluginUIContributions.md) | [host-api.ts:307](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L307) |

## Methods

### activate()

```ts
activate(host): void | Promise<void>;
```

Defined in: [host-api.ts:303](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L303)

Called once when the plugin is loaded and its scoped HostAPI is ready.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `host` | [`HostAPI`](HostAPI.md) |

#### Returns

`void` \| `Promise`\<`void`\>

***

### deactivate()?

```ts
deactivate?(): void | Promise<void>;
```

Defined in: [host-api.ts:305](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L305)

Called before unload; registered disposables are cleaned up automatically.

#### Returns

`void` \| `Promise`\<`void`\>
