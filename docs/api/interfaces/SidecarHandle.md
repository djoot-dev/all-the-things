[@djoot-dev/all-the-things-sdk](../index.md) / SidecarHandle

# Interface: SidecarHandle

Defined in: [host-api.ts:191](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L191)

Handle for a newline-delimited JSON-RPC 2.0 sidecar process over stdio.

## Properties

| Property | Modifier | Type | Defined in |
| ------ | ------ | ------ | ------ |
| <a id="property-id"></a> `id` | `readonly` | `string` | [host-api.ts:192](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L192) |

## Methods

### request()

```ts
request<T>(
   method, 
   params?, 
   timeoutMs?
): Promise<T>;
```

Defined in: [host-api.ts:193](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L193)

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-t"></a> `T` | `unknown` |

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `method` | `string` |
| `params?` | `unknown` |
| `timeoutMs?` | `number` |

#### Returns

`Promise`\<`T`\>

***

### notify()

```ts
notify(method, params?): Promise<void>;
```

Defined in: [host-api.ts:194](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L194)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `method` | `string` |
| `params?` | `unknown` |

#### Returns

`Promise`\<`void`\>

***

### onNotification()

```ts
onNotification(cb): Unsubscribe;
```

Defined in: [host-api.ts:195](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L195)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`method`, `params`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### onExit()

```ts
onExit(cb): Unsubscribe;
```

Defined in: [host-api.ts:196](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L196)

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `cb` | (`code`) => `void` |

#### Returns

[`Unsubscribe`](../type-aliases/Unsubscribe.md)

***

### stop()

```ts
stop(): Promise<void>;
```

Defined in: [host-api.ts:197](https://github.com/djoot-dev/all-the-things/blob/e33128f97ed8530f8097d4ddeb8da6a20503b678/packages/plugin-sdk/src/host-api.ts#L197)

#### Returns

`Promise`\<`void`\>
