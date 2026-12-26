[@djoot-dev/all-the-things-sdk](../index.md) / ProcessHandle

# Interface: ProcessHandle

Defined in: [host-api.ts:33](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L33)

## Properties

| Property | Modifier | Type | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `readonly` | `string` | [host-api.ts:34](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L34) |

## Methods

### onStdout()

```ts
onStdout(cb): Unsubscribe;
```

Defined in: [host-api.ts:35](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L35)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`chunk`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### onStderr()

```ts
onStderr(cb): Unsubscribe;
```

Defined in: [host-api.ts:36](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L36)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`chunk`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### onExit()

```ts
onExit(cb): Unsubscribe;
```

Defined in: [host-api.ts:37](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L37)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`code`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### write()

```ts
write(data): Promise<void>;
```

Defined in: [host-api.ts:38](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L38)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `data` | `string` |

#### Returns

`Promise`\<`void`\>

***

### kill()

```ts
kill(): Promise<void>;
```

Defined in: [host-api.ts:39](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L39)

#### Returns

`Promise`\<`void`\>
