# yuyay: messages

<!-- Generated from the plugin's messages by `pnpm docs:messages`. Do not edit: change the messages, and run it again. A test fails while this file is out of date. -->

Everything yuyay says to people, in es, en. There are 36 messages. Each key starts with the plugin's name, so it is clear where a text comes from.

## Change a text

Give the app's own words in `createPacha({ messages })`, by language and full key. It wins over what the plugin ships:

```ts
createPacha({
  plugins: [/* … */],
  messages: { en: { 'yuyay.nav.log': 'My own text' } }
});
```

## Add a language

Give `messages` the language and whatever you have of the keys below. What you leave out is shown in the default language, and `pacha.missingMessages('pt')` lists what is left. See [internationalization](https://github.com/EzequielPuerta/pacha/blob/main/docs/i18n.md).

A message that takes values is a function: write yours with the same arguments, in the order they are listed.

## nav

| Key | es | en |
| --- | --- | --- |
| `yuyay.nav.log` | `Auditoría` | `Audit log` |

## permissions

| Key | es | en |
| --- | --- | --- |
| `yuyay.permissions.read` | `Ver el registro de auditoría` | `See the audit log` |

## errors

| Key | es | en |
| --- | --- | --- |
| `yuyay.errors.notAuthenticated` | `No autenticado` | `Not authenticated` |
| `yuyay.errors.notAllowedToRead` | `No tenés permiso para ver el registro` | `You are not allowed to see the log` |
| `yuyay.errors.notFound` | `No encontrado` | `Not found` |

## ui

| Key | es | en |
| --- | --- | --- |
| `yuyay.ui.labelOne` | `Registro` | `Entry` |
| `yuyay.ui.labelMany` | `Registro de auditoría` | `Audit log` |
| `yuyay.ui.actor` | `Persona (email o id)` | `Person (email or id)` |
| `yuyay.ui.actorLabel` | `Persona` | `Person` |
| `yuyay.ui.collection` | `Colección` | `Collection` |
| `yuyay.ui.resource` | `Id del recurso` | `Resource id` |
| `yuyay.ui.resourceLabel` | `Recurso` | `Resource` |
| `yuyay.ui.actionLabel` | `Acción` | `Action` |
| `yuyay.ui.anyAction` | `Cualquier acción` | `Any action` |
| `yuyay.ui.from` | `Desde` | `From` |
| `yuyay.ui.to` | `Hasta` | `To` |
| `yuyay.ui.type` | `Tipo de evento (chakana.login)` | `Event type (chakana.login)` |
| `yuyay.ui.typeLabel` | `Tipo de evento` | `Event type` |
| `yuyay.ui.filter` | `Filtrar` | `Filter` |
| `yuyay.ui.older` | `Más antiguos` | `Older` |

## columns

| Key | es | en |
| --- | --- | --- |
| `yuyay.columns.at` | `Cuándo` | `When` |
| `yuyay.columns.who` | `Quién` | `Who` |
| `yuyay.columns.action` | `Qué hizo` | `What they did` |
| `yuyay.columns.on` | `Sobre` | `On` |
| `yuyay.columns.status` | `Estado` | `Status` |
| `yuyay.columns.system` | `Sistema` | `System` |
| `yuyay.columns.ip` | `IP` | `IP` |
| `yuyay.columns.details` | `Detalle` | `Details` |

## actions

| Key | es | en |
| --- | --- | --- |
| `yuyay.actions.create` | `Creó` | `Created` |
| `yuyay.actions.update` | `Modificó` | `Changed` |
| `yuyay.actions.delete` | `Eliminó` | `Deleted` |
| `yuyay.actions.view` | `Vio` | `Viewed` |
| `yuyay.actions.event` | `Evento` | `Event` |

## statuses

| Key | es | en |
| --- | --- | --- |
| `yuyay.statuses.done` | `Hecho` | `Done` |
| `yuyay.statuses.pending` | `Pendiente` | `Pending` |
| `yuyay.statuses.failed` | `Falló` | `Failed` |
