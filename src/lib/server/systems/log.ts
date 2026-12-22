import { randomUUID } from 'node:crypto';
import { defineSystem } from '@pacha-cms/core';
import type { Collection, Condition } from '@pacha-cms/core/collections';
import type { AuditEntry } from '../../schemas.js';

/** What a hook or a script says happened. Everything else (the id, the time, the status) is filled in. */
export type NewEntry = Partial<Omit<AuditEntry, 'id'>> &
	Pick<AuditEntry, 'action'> & { id?: string };

/** Which entries to read. Every field narrows the answer. */
export interface AuditQuery {
	actorId?: string;
	actorEmail?: string;
	collection?: string;
	resourceId?: string;
	action?: AuditEntry['action'];
	/** An event type such as `chakana.login`. */
	type?: string;
	/** From this moment on, inclusive. */
	from?: Date;
	/** Up to this moment, inclusive. */
	to?: Date;
	/** Only entries older than this one: where the previous page ended. */
	before?: Date;
	/** @default 100, at most 500 */
	limit?: number;
}

export const MAX_LIMIT = 500;

/** The audit trail: write entries, complete them, read them back. */
export interface LogSystem {
	/** Writes an entry (`pending` or `done`, as it says). Returns it, with its id and time. */
	record(entry: NewEntry): Promise<AuditEntry>;
	/** Closes an entry that was recorded before the change: it went through (`done`) or it did not (`failed`). */
	complete(id: string, status: 'done' | 'failed'): Promise<void>;
	/** One entry, or `null`. */
	get(id: string): Promise<AuditEntry | null>;
	/** Newest first. */
	query(query?: AuditQuery): Promise<AuditEntry[]>;
	count(query?: AuditQuery): Promise<number>;
	/** Removes the entries older than `olderThan`. Returns how many. Run it now and then if you keep entries for a limited time. */
	purge(olderThan: Date): Promise<number>;
}

const nullable = <T>(value: T | null | undefined) => value ?? null;

function where(query: AuditQuery): Record<string, Condition> {
	const out: Record<string, Condition> = {};
	if (query.actorId) out.actorId = query.actorId;
	if (query.actorEmail) out.actorEmail = query.actorEmail.trim().toLowerCase();
	if (query.collection) out.collection = query.collection;
	if (query.resourceId) out.resourceId = query.resourceId;
	if (query.action) out.action = query.action;
	if (query.type) out.type = query.type;
	if (query.from || query.to || query.before) {
		out.at = {
			...(query.from && { gte: query.from }),
			...(query.to && { lte: query.to }),
			...(query.before && { lt: query.before })
		};
	}
	return out;
}

/** The token: ask for it with `pacha.system(LogSystem)`. */
export const LogSystem = defineSystem<LogSystem>('yuyay.log');

/** The one implementation of `LogSystem`, over a collection. */
export class LogSystemImplementation implements LogSystem {
	readonly #entries: Collection<AuditEntry>;
	#last = 0;

	constructor(entries: Collection<AuditEntry>) {
		this.#entries = entries;
	}

	/**
	 * Entries are told apart and paged by their time, so two written in the same millisecond must not share one: each is at least a
	 * millisecond after the one before it. (Two processes writing at once can still tie; the order of such entries is then not defined.)
	 */
	#now() {
		this.#last = Math.max(Date.now(), this.#last + 1);
		return new Date(this.#last);
	}

	async record(entry: NewEntry) {
		const full: AuditEntry = {
			id: entry.id ?? randomUUID(),
			at: entry.at ?? this.#now(),
			actorId: nullable(entry.actorId),
			actorEmail: entry.actorEmail ? entry.actorEmail.trim().toLowerCase() : null,
			action: entry.action,
			type: nullable(entry.type),
			collection: nullable(entry.collection),
			resourceId: nullable(entry.resourceId),
			system: nullable(entry.system),
			summary: entry.summary,
			ip: nullable(entry.ip),
			status: entry.status ?? 'done'
		};
		await this.#entries.insert(full);
		return full;
	}

	async complete(id: string, status: 'done' | 'failed') {
		const entry = await this.#entries.get(id);
		if (entry) await this.#entries.put({ ...entry, status });
	}

	get(id: string) {
		return this.#entries.get(id);
	}

	query(query: AuditQuery = {}) {
		const limit = Math.min(Math.max(Math.floor(query.limit ?? 100), 1), MAX_LIMIT);
		return this.#entries.find({
			where: where(query),
			orderBy: { field: 'at', direction: 'desc' },
			limit
		});
	}

	count(query: AuditQuery = {}) {
		return this.#entries.count(where(query));
	}

	async purge(olderThan: Date) {
		let removed = 0;
		for (const { id } of await this.#entries.find({ where: { at: { lt: olderThan } } }))
			if (await this.#entries.remove(id)) removed++;
		return removed;
	}
}
