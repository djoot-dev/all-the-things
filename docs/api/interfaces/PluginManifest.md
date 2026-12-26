[@djoot-dev/all-the-things-sdk](../index.md) / PluginManifest

# Interface: PluginManifest

Defined in: [manifest.ts:30](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L30)

## Properties

| Property | Type | Description | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `string` | Unique identifier used for routing, scoping storage, and IPC namespaces. | [manifest.ts:32](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L32) |
| <a id="property-name"></a> `name` | `string` | - | [manifest.ts:33](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L33) |
| <a id="property-version"></a> `version` | `string` | - | [manifest.ts:34](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L34) |
| <a id="property-description"></a> `description?` | `string` | - | [manifest.ts:35](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L35) |
| <a id="property-icon"></a> `icon?` | `string` | Lucide icon name in kebab-case or PascalCase (e.g. "git-branch", see https://lucide.dev/icons). | [manifest.ts:37](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L37) |
| <a id="property-capabilities"></a> `capabilities` | [`Capability`](../type-aliases/Capability.md)[] | Host API namespaces this plugin is permitted to access. | [manifest.ts:39](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L39) |
| <a id="property-contributes"></a> `contributes?` | \{ `homeCard?`: `boolean`; `sidebar?`: [`PluginSidebarContribution`](PluginSidebarContribution.md); `statusBar?`: `boolean`; `commands?`: [`PluginCommandContribution`](PluginCommandContribution.md)[]; \} | - | [manifest.ts:41](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L41) |
| `contributes.homeCard?` | `boolean` | - | [manifest.ts:42](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L42) |
| `contributes.sidebar?` | [`PluginSidebarContribution`](PluginSidebarContribution.md) | - | [manifest.ts:43](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L43) |
| `contributes.statusBar?` | `boolean` | - | [manifest.ts:44](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L44) |
| `contributes.commands?` | [`PluginCommandContribution`](PluginCommandContribution.md)[] | - | [manifest.ts:45](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L45) |
| <a id="property-sidecar"></a> `sidecar?` | [`SidecarManifestConfig`](SidecarManifestConfig.md) | Optional JSON-RPC stdio sidecar backend descriptor. | [manifest.ts:49](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L49) |
| <a id="property-configschema"></a> `configSchema?` | `Record`\<`string`, `unknown`\> | JSON Schema validating the plugin's configuration object. | [manifest.ts:52](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/manifest.ts#L52) |
