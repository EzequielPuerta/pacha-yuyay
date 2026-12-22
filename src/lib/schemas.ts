import { datetime, defineSchema, json, text, uuid } from '@pacha-cms/core/collections';
import type { Infer } from '@pacha-cms/core/collections';

/** What a person (or a script) did. `event` is for something a system reported, such as a login, rather than a write to a collection. */
export const ACTIONS = ['create', 'update', 'delete', 'view', 'event'] as const;

/** Whether the change went through: `pending` and `failed` only appear when yuyay records before the change (`critical: true`). */
export const STATUSES = ['done', 'pending', 'failed'] as const;

export const entrySchema = defineSchema({
	id: uuid(),
	at: datetime(),
	actorId: text({ optional: true, nullable: true }),
	actorEmail: text({ optional: true, nullable: true }),
	action: text({ oneOf: ACTIONS }),
	/** For `event` entries: what happened, named `<plugin>.<what>` (`chakana.login`). */
	type: text({ optional: true, nullable: true }),
	/** The collection the plugin asked for (`khipu_charts`), not the name the host gave it in the database. */
	collection: text({ optional: true, nullable: true }),
	resourceId: text({ optional: true, nullable: true }),
	/** The system that owns the collection or sent the event (`khipu.charts`). */
	system: text({ optional: true, nullable: true }),
	/** What changed: `{ after }` on create, `{ changes: { field: { from, to } } }` on update, `{ before }` on delete. Sensitive fields are redacted. */
	summary: json<Record<string, unknown>>({ optional: true }),
	ip: text({ optional: true, nullable: true }),
	status: text({ oneOf: STATUSES })
});

export type AuditEntry = Infer<typeof entrySchema>;
