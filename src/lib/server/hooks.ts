import { redactEntity } from '@pacha-cms/core/collections';
import type { EntitySchema } from '@pacha-cms/core/collections';
import type { CollectionEvent, DomainEvent, Hook } from '@pacha-cms/core';
import type { RequestEvent } from '@sveltejs/kit';
import type { NewEntry, LogSystem } from './systems/log.js';

export type Selector = string | RegExp;

export interface AuditRules {
	/** The collection that holds the trail itself: never audited, or recording would never stop. */
	own: string;
	/** Only these collections, when given. */
	only?: Selector[];
	/** Never these. */
	exclude: Selector[];
	/** Collections whose reads are recorded too. */
	reads: Selector[];
	/** Record before the change, so no change goes through without a record. */
	critical: boolean;
	/** Where the log is, read when a hook runs (the systems are built after the hooks are declared). */
	log: () => LogSystem;
}

const matches = (selectors: Selector[], name: string) =>
	selectors.some((selector) =>
		typeof selector === 'string' ? selector === name : selector.test(name)
	);

/** Who did it, from the request being served: the people plugin puts them in `locals.user`. */
function who(request: RequestEvent | undefined, fallback?: Record<string, unknown>) {
	const user = (request?.locals as { user?: { id?: string; email?: string } | null } | undefined)
		?.user;
	const fromData = (key: string) =>
		typeof fallback?.[key] === 'string' ? (fallback[key] as string) : null;
	let ip: string | null = null;
	try {
		ip = request?.getClientAddress() ?? null;
	} catch {
		// Behind some setups the address is not known: an entry without it is better than no entry.
	}
	return {
		actorId: user?.id ?? fromData('userId'),
		actorEmail: user?.email ?? fromData('email'),
		ip
	};
}

/** The fields whose value differs, each as `{ from, to }`, hidden when sensitive. */
function changesBetween(
	schema: EntitySchema,
	before: Record<string, unknown>,
	after: Record<string, unknown>
) {
	const shownBefore = redactEntity(schema, before);
	const shownAfter = redactEntity(schema, after);
	const changes: Record<string, { from: unknown; to: unknown }> = {};
	for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
		if (JSON.stringify(before[key]) !== JSON.stringify(after[key]))
			changes[key] = { from: shownBefore[key] ?? null, to: shownAfter[key] ?? null };
	}
	return changes;
}

/** What one write to a collection means, as an audit entry. */
export function entryOf(event: CollectionEvent): NewEntry {
	const base = {
		...who(event.request),
		collection: event.collection,
		system: event.system,
		resourceId: event.id ?? null
	};
	const entity = event.entity as Record<string, unknown> | undefined;
	const previous = event.previous ?? undefined;
	switch (event.operation) {
		case 'insert':
			return {
				...base,
				action: 'create',
				summary: { after: redactEntity(event.schema, entity ?? {}) }
			};
		case 'put':
			return previous
				? {
						...base,
						action: 'update',
						summary: { changes: changesBetween(event.schema, previous, entity ?? {}) }
					}
				: {
						...base,
						action: 'create',
						summary: { after: redactEntity(event.schema, entity ?? {}) }
					};
		case 'remove':
			return {
				...base,
				action: 'delete',
				summary: previous ? { before: redactEntity(event.schema, previous) } : {}
			};
		default:
			return { ...base, action: 'view', summary: event.query ? { query: event.query } : {} };
	}
}

/** What a system reported, as an audit entry. */
export function entryOfEvent(event: DomainEvent): NewEntry {
	return {
		...who(event.request, event.data),
		action: 'event',
		type: event.type,
		system: event.system,
		summary: event.data
	};
}

/**
 * The hooks that make the trail: writes to every collection that is audited, reads of the ones asked for, and what the systems
 * report. Nothing in the plugins knows about them.
 *
 * By default an entry is written after the change, and if that fails the change stands (the failure is reported). With `critical` the
 * entry is written first, as `pending`, and refuses the change if it cannot be written; it is closed as `done` or `failed` afterwards.
 */
export function auditHooks(rules: AuditRules): Hook[] {
	const audited = (name: string) =>
		name !== rules.own &&
		(!rules.only || matches(rules.only, name)) &&
		!matches(rules.exclude, name);
	const log = () => rules.log();

	const writes: Hook = {
		collections: audited,
		needsPrevious: true,
		...(rules.critical
			? {
					before: async (event: CollectionEvent) =>
						void (await log().record({
							...entryOf(event),
							id: event.operationId,
							status: 'pending'
						})),
					after: async (event: CollectionEvent) => log().complete(event.operationId, 'done'),
					failed: async (event: CollectionEvent) => log().complete(event.operationId, 'failed')
				}
			: {
					after: async (event: CollectionEvent) =>
						void (await log().record({
							...entryOf(event),
							id: event.operationId
						} satisfies NewEntry))
				})
	};

	const reads: Hook = {
		collections: (name) => audited(name) && matches(rules.reads, name),
		operations: ['get', 'find'],
		after: async (event: CollectionEvent & { result: unknown }) => {
			if (event.operation === 'get' && event.result == null) return;
			const entry = entryOf(event);
			if (event.operation === 'find')
				entry.summary = {
					query: event.query ?? {},
					found: Array.isArray(event.result) ? event.result.length : 0
				};
			await log().record(entry);
		}
	};

	const events: Hook = { onEvent: async (event) => void (await log().record(entryOfEvent(event))) };

	return rules.reads.length ? [writes, reads, events] : [writes, events];
}
