<p align="center"><img src="assets/logo.png" alt="@pacha-cms/yuyay" width="200" /></p>

# @pacha-cms/yuyay

[![npm](https://img.shields.io/npm/v/@pacha-cms/yuyay?label=npm&logo=npm&logoColor=white)](https://www.npmjs.com/package/@pacha-cms/yuyay)
[![GitHub release (latest by date)](https://img.shields.io/github/v/release/EzequielPuerta/pacha-yuyay?label=Latest%20Release&display_name=tag&logo=github&logoColor=white)](https://github.com/EzequielPuerta/pacha-yuyay/releases/latest)
![GitHub License](https://img.shields.io/github/license/EzequielPuerta/pacha-yuyay?label=License&logo=github&logoColor=white)
[![CI](https://img.shields.io/github/actions/workflow/status/EzequielPuerta/pacha-yuyay/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/EzequielPuerta/pacha-yuyay/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/EzequielPuerta/pacha-yuyay/codeql.yml?branch=main&label=CodeQL&logo=github&logoColor=white)](https://github.com/EzequielPuerta/pacha-yuyay/actions/workflows/codeql.yml)

An audit trail for SvelteKit. A plugin for [pacha](https://github.com/EzequielPuerta/pacha). *Yuyay* is Quechua for memory, remembering.

- **Who did what, when:** every create, update and delete of any collection, with the person, the time, their address and what changed.
- **No change to the plugins:** it listens to the hooks pacha puts on every collection, so khipu, harawi, chakana and the plugins you write are audited without knowing it.
- **Reads, if you ask:** viewing is not audited unless you list the collections, because most reads are a system looking something up, not a person looking at something.
- **Events too:** what the systems report (a login, a failed login, a password change) goes in the same trail.
- **Secrets stay out:** fields marked `sensitive` in a schema (a password hash) are redacted before anything is recorded.
- **Find things again:** by person, by date range or by resource, newest first, with a ready-made screen.

## Install

```bash
pnpm add @pacha-cms/core @pacha-cms/yuyay @pacha-cms/adapter-sqlite     # or @pacha-cms/adapter-mongoose: where the trail lives
```

## Usage

```ts
// src/lib/server/pacha.ts
import { createPacha } from '@pacha-cms/core';
import { createYuyay } from '@pacha-cms/yuyay';

export const yuyay = createYuyay({
	reads: ['khipu_datasets']        // also record who looks at datasets
});

export const pacha = createPacha({ plugins: [chakana, khipu, harawi, yuyay], collections });
```

```ts
// src/routes/admin/audit/+page.server.ts
export const { load } = yuyay.routes.log;
```

```svelte
<!-- src/routes/admin/audit/+page.svelte -->
<script lang="ts">
	import { AuditLog } from '@pacha-cms/yuyay/client';
	let { data } = $props();
</script>

<AuditLog {data} />
```

Reading the trail needs the permission `yuyay.log.read`, which yuyay declares: give it to a role in the roles screen (superusers have it already). The plugin that knows who people are answers, so install chakana, or any plugin that provides pacha's `AuthorizerSystem`; without one, pacha refuses to start and says so.

The order in the list does not matter. The person is read from the request when something happens, wherever the users plugin has put them (`locals.user`), so a script or a job, which has no request, is recorded without one.

## What an entry holds

| Field | What it is |
|---|---|
| `at` | When. Each entry is at least a millisecond after the one before it, so paging by time never skips one. |
| `actorId`, `actorEmail` | Who: the signed-in person of the request, or the one an event names. Empty for a script or a job. |
| `action` | `create`, `update`, `delete`, `view` or `event`. |
| `collection`, `resourceId`, `system` | On what: the collection the plugin asked for (`khipu_charts`, not the name the host gave it in the database), the entity id and the system that owns it. |
| `type` | For events, what happened: `chakana.login`. |
| `summary` | What changed: `{ after }` on create, `{ changes: { field: { from, to } } }` on update (only the fields that differ), `{ before }` on delete. Sensitive fields read `[redacted]`. |
| `ip` | The address of the request, when it is known. |
| `status` | `done`; `pending` or `failed` only with `critical` (below). |

## Reading it back

```ts
const log = pacha.system(LogSystem);        // or yuyay.log

await log.query({ actorEmail: 'ana@example.com', from: new Date('2026-12-01'), to: new Date('2026-12-31') });
await log.query({ collection: 'khipu_charts', resourceId: chart.id });   // the history of one thing
await log.query({ action: 'event', type: 'chakana.login-failed', limit: 20 });
await log.count({ actorId });
await log.purge(new Date(Date.now() - 365 * 24 * 3600 * 1000));          // forget what is older than a year
```

`query` answers newest first, 100 entries by default and 500 at most. To page, pass the `at` of the last one you got as `before`.

## Options

`createYuyay(options)` requires nothing: storage comes from `createPacha({ collections })`.

| Option | Default | What it does |
|---|---|---|
| `collections` | pacha's | Give it only to keep the trail in another database than the rest. |
| `names` | none | The real name of the collection (`yuyay_entries`): `{ yuyay_entries: 'audit' }`, or a function. |
| `storage` | none | `{ log: { collections?, names? } }`: a different place, or another name, for the log system. |
| `only` | every collection | Audit only these, by the name the plugin asks for (`'khipu_charts'`) or by pattern (`/^khipu_/`). |
| `exclude` | `['chakana_sessions', 'pacha_asset_links', 'pacha_asset_snapshots']` | Never audit these. Sessions are left out because the logins and logouts behind them are reported as events; the asset bookkeeping is derived from documents and heavy. The trail itself is never audited. |
| `reads` | none | Collections whose `get` and `find` are recorded too. |
| `critical` | `false` | See below. |
| `paths` | `{ log: '/admin/audit' }` | Where the screen lives. The admin menu entry "Audit" shows only to people who hold `yuyay.log.read`. |

Your editor autocompletes these options, and a mistake gets a message that says how to fix it (`unknown option "critcal". Did you mean "critical"?`).

## When the trail cannot be written

By default the entry is written **after** the change. If that fails, the change stands, because a person's work is not undone for a log, and the failure goes to the `onHookError` you gave `createPacha` (`console.error` by default).

If you need the opposite, that nothing changes without a record, set `critical: true`. The entry is then written **before** the change, as `pending`; if it cannot be written the change is refused; once the change has happened it becomes `done`, or `failed` if the change itself failed. A `pending` entry that never closes means the process stopped in between. Collections have no transactions across them, so this is the only way to promise it.

## Notes

- Entries are data in a collection (`yuyay_entries`), written once over pacha's `Collection`, so they live wherever the rest does.
- Each write to an audited collection costs one extra read (to know what was there before). Exclude the collections that do not matter.
- The log screen needs `viracocha` and `daisyui`; the data and the routes do not. The table is viracocha's `GenericCRUD` (read-only: it has no create, edit or delete), with its columns in `entryMetadata()`; the filters above it ask the server, which reads the log by cursor.

## Languages

yuyay speaks Spanish and English, in the language of each request, and an app can change any text or add a language. Every text it has, by key and in each language, is listed in [docs/messages.md](docs/messages.md); see [internationalization](https://github.com/EzequielPuerta/pacha/blob/main/docs/i18n.md).

## License

MIT © Ezequiel Puerta
