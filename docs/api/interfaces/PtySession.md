[@djoot-dev/all-the-things-sdk](../index.md) / PtySession

# Interface: PtySession

Defined in: [host-api.ts:59](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L59)

## Properties

| Property | Modifier | Type | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `readonly` | `string` | [host-api.ts:60](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L60) |
| <a id="property-command"></a> `command` | `readonly` | `string` | [host-api.ts:61](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L61) |

## Methods

### write()

```ts
write(data): void;
```

Defined in: [host-api.ts:62](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L62)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `data` | `string` |

#### Returns

`void`

***

### resize()

```ts
resize(cols, rows): void;
```

Defined in: [host-api.ts:63](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L63)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cols` | `number` |
| `rows` | `number` |

#### Returns

`void`

***

### getBuffer()

```ts
getBuffer(): Promise<string>;
```

Defined in: [host-api.ts:65](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L65)

Returns recent buffered output retained across tab switches.

#### Returns

`Promise`\<`string`\>

***

### onData()

```ts
onData(cb): Unsubscribe;
```

Defined in: [host-api.ts:66](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L66)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`data`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### onExit()

```ts
onExit(cb): Unsubscribe;
```

Defined in: [host-api.ts:67](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L67)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`code`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### kill()

```ts
kill(): void;
```

Defined in: [host-api.ts:68](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L68)

#### Returns

`void`
