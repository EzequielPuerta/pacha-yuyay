import type { RequestEvent } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import {
	AuthorizerSystem,
	createPacha,
	defineSystem,
	definePlugin,
	provide
} from '@pacha-cms/core';
import type { Hook } from '@pacha-cms/core';
import { defineSchema, integer, REDACTED, text } from '@pacha-cms/core/collections';
import type { CollectionFactory } from '@pacha-cms/core/collections';
import { memoryCollections } from '@pacha-cms/core/collections/memory';
import { createYuyay, LogSystem, LogSystemImplementation } from '../src/lib/server/index.js';
import type { YuyayConfig } from '../src/lib/server/index.js';
import { entrySchema } from '../src/lib/schemas.js';
import type { AuditEntry } from '../src/lib/schemas.js';
import { engines } from './engines.js';

/** A plugin of the kind yuyay watches, knowing nothing about it: notes and secrets, plus a system that reports events. */
const itemSchema = defineSchema({
	id: text(),
	title: text(),
	password: text({ optional: true, sensitive: true }),
	n: integer({ optional: true })
});
interface Items {
	insert(item: Record<string, unknown>): Promise<void>;
	put(item: Record<string, unknown>): Promise<void>;
	remove(id: string): Promise<boolean>;
	get(id: string): Promise<unknown>;
	find(where?: Record<string, never>): Promise<unknown[]>;
	emit(type: string, data?: Record<string, unknown>): Promise<void>;
}
const Things = defineSystem<Items>('things.items');
const itemsPlugin = definePlugin({
	name: 'things',
	systems: [
		provide(Things, ({ collections, emit }): Items => {
			const items = collections('things_items', { schema: itemSchema }) as never as Omit<
				Items,
				'emit'
			> & { find(q?: object): Promise<unknown[]> };
			const sessions = collections('chakana_sessions', {
				schema: defineSchema({ id: text() })
			}) as never as { put(e: object): Promise<void> };
			return {
				insert: (i) => items.insert(i),
				put: async (i) => {
					await items.put(i);
					if (i.id === 'also-session') await sessions.put({ id: 's1' });
				},
				remove: (id) => items.remove(id),
				get: (id) => items.get(id),
				find: (where) => items.find({ where }),
				emit
			};
		})
	]
});

/** Who knows about people: in the real world chakana, here a table of who may read the trail. */
const readers = new Set<string>();
const peoplePlugin = definePlugin({
	name: 'people',
	systems: [
		provide(AuthorizerSystem, () => ({
			can: async (user, permission) => permission === 'yuyay.log.read' && readers.has(user.email)
		}))
	]
});

const request = (user: { id?: string; email: string } | null, address = '10.0.0.7') =>
	({ locals: { user }, getClientAddress: () => address }) as unknown as RequestEvent;

function setup(
	config: YuyayConfig = {},
	collections: CollectionFactory = memoryCollections(),
	pachaExtra: Record<string, unknown> = {}
) {
	const yuyay = createYuyay(config);
	const pacha = createPacha({
		plugins: [peoplePlugin, itemsPlugin, yuyay],
		collections,
		...pachaExtra
	});
	return { yuyay, pacha, items: pacha.system(Things), log: pacha.system(LogSystem) };
}

/** Does something "as" a person: the request the hooks will read the actor from. */
const as = <R>(
	pacha: ReturnType<typeof createPacha>,
	user: { id?: string; email: string } | null,
	run: () => Promise<R>,
	address?: string
) =>
	new Promise<R>((resolve, reject) => {
		const event = request(user, address);
		Promise.resolve(
			pacha.handle({
				event,
				resolve: async () =>
					run()
						.then(resolve, reject)
						.then(() => new Response('ok'))
			})
		).catch(reject);
	});

for (const [engine, open] of Object.entries(engines)) {
	describe(`the trail (${engine})`, () => {
		const build = async () => {
			const { collections, cleanup } = await open();
			const entries = collections('yuyay_entries', { schema: entrySchema });
			return { log: new LogSystemImplementation(entries), cleanup, collections };
		};
		const at = (iso: string) => new Date(iso);

		it('fills in what the caller does not say, and keeps what it does', async () => {
			const { log, cleanup } = await build();
			const entry = await log.record({
				action: 'create',
				actorEmail: ' Ana@Example.com ',
				collection: 'c',
				resourceId: 'r1',
				summary: { after: { a: 1 } }
			});
			expect(entry).toMatchObject({
				action: 'create',
				actorEmail: 'ana@example.com',
				actorId: null,
				collection: 'c',
				resourceId: 'r1',
				status: 'done',
				summary: { after: { a: 1 } }
			});
			expect(entry.id).toHaveLength(36);
			expect(entry.at).toBeInstanceOf(Date);
			await cleanup?.();
		});

		it('finds entries by person, by resource, by collection, by action and by event type, newest first', async () => {
			const { log, cleanup } = await build();
			await log.record({
				at: at('2026-12-01T10:00:00Z'),
				action: 'create',
				actorId: 'u1',
				actorEmail: 'ana@example.com',
				collection: 'posts',
				resourceId: 'p1'
			});
			await log.record({
				at: at('2026-12-02T10:00:00Z'),
				action: 'update',
				actorId: 'u2',
				actorEmail: 'bob@example.com',
				collection: 'posts',
				resourceId: 'p1'
			});
			await log.record({
				at: at('2026-12-03T10:00:00Z'),
				action: 'delete',
				actorId: 'u1',
				actorEmail: 'ana@example.com',
				collection: 'posts',
				resourceId: 'p2'
			});
			await log.record({
				at: at('2026-12-04T10:00:00Z'),
				action: 'event',
				type: 'chakana.login',
				actorId: 'u1',
				actorEmail: 'ana@example.com'
			});
			const days = async (q = {}) => (await log.query(q)).map((e) => e.at.getUTCDate());
			expect(await days()).toEqual([4, 3, 2, 1]);
			expect(await days({ actorId: 'u1' })).toEqual([4, 3, 1]);
			expect(await days({ actorEmail: 'BOB@example.com' })).toEqual([2]);
			expect(await days({ collection: 'posts', resourceId: 'p1' })).toEqual([2, 1]);
			expect(await days({ action: 'delete' })).toEqual([3]);
			expect(await days({ type: 'chakana.login' })).toEqual([4]);
			expect(await days({ actorId: 'u1', collection: 'posts' })).toEqual([3, 1]);
			expect(await log.count({ actorId: 'u1' })).toBe(3);
			expect(await log.count()).toBe(4);
			await cleanup?.();
		});

		it('finds entries between two dates, inclusive, and pages backwards with before and limit', async () => {
			const { log, cleanup } = await build();
			for (let day = 1; day <= 6; day++)
				await log.record({ at: at(`2026-12-0${day}T12:00:00Z`), action: 'view', collection: 'c' });
			const days = async (q = {}) => (await log.query(q)).map((e) => e.at.getUTCDate());
			expect(
				await days({ from: at('2026-12-02T12:00:00Z'), to: at('2026-12-04T12:00:00Z') })
			).toEqual([4, 3, 2]);
			expect(await days({ from: at('2026-12-05T00:00:00Z') })).toEqual([6, 5]);
			expect(await days({ limit: 2 })).toEqual([6, 5]);
			const firstPage = await log.query({ limit: 2 });
			expect(await days({ limit: 2, before: firstPage[1].at })).toEqual([4, 3]);
			expect((await log.query({ limit: 0 })).length).toBe(1);
			expect(await log.count({ to: at('2026-12-03T12:00:00Z') })).toBe(3);
			await cleanup?.();
		});

		it('closes an entry as done or failed, and removes the old ones', async () => {
			const { log, cleanup } = await build();
			const pending = await log.record({
				at: at('2026-01-01T00:00:00Z'),
				action: 'update',
				status: 'pending'
			});
			await log.record({ at: at('2026-06-01T00:00:00Z'), action: 'update' });
			await log.complete(pending.id, 'failed');
			expect((await log.query({ before: at('2026-02-01T00:00:00Z') }))[0].status).toBe('failed');
			await log.complete('ghost', 'done');
			expect(await log.purge(at('2026-03-01T00:00:00Z'))).toBe(1);
			expect(await log.count()).toBe(1);
			await cleanup?.();
		});

		it('records what any system writes, without the system knowing: create, update (only what changed) and delete', async () => {
			const { collections, cleanup } = await build();
			const { pacha, items, log } = setup({}, collections);
			const ana = { id: 'u1', email: 'ana@example.com' };
			await as(
				pacha,
				ana,
				() => items.insert({ id: 'a', title: 'One', password: 'hunter2', n: 1 }),
				'203.0.113.9'
			);
			await as(pacha, ana, () => items.put({ id: 'a', title: 'Two', password: 'hunter3', n: 1 }));
			await as(pacha, { id: 'u2', email: 'bob@example.com' }, () => items.remove('a'));

			const entries = (await log.query({ collection: 'things_items' })).reverse();
			expect(entries.map((e) => [e.action, e.actorEmail, e.resourceId, e.status])).toEqual([
				['create', 'ana@example.com', 'a', 'done'],
				['update', 'ana@example.com', 'a', 'done'],
				['delete', 'bob@example.com', 'a', 'done']
			]);
			expect(
				entries.every((e) => e.system === 'things.items' && e.collection === 'things_items')
			).toBe(true);
			expect(entries[0].ip).toBe('203.0.113.9');
			expect(entries[0].summary).toEqual({
				after: { id: 'a', title: 'One', password: REDACTED, n: 1 }
			});
			expect(entries[1].summary).toEqual({
				changes: { title: { from: 'One', to: 'Two' }, password: { from: REDACTED, to: REDACTED } }
			});
			expect(entries[2].summary).toEqual({
				before: { id: 'a', title: 'Two', password: REDACTED, n: 1 }
			});
			expect(JSON.stringify(entries)).not.toContain('hunter');
			await cleanup?.();
		});
	});
}

describe('what it watches', () => {
	it('does not record the trail itself, nor the stored sessions by default, and nothing when a write fails', async () => {
		const { pacha, items, log } = setup();
		await items.put({ id: 'also-session', title: 'x' });
		expect((await log.query()).map((e) => e.collection)).toEqual(['things_items']);
		await expect(items.insert({ id: 'also-session', title: 'again' })).rejects.toThrow();
		expect(await log.count()).toBe(1);
		expect(pacha.systems().map((s) => s.name)).toContain('yuyay.log');
	});

	it('can be told which collections to watch or to leave out, by name or by pattern', async () => {
		const only = setup({ only: ['nothing_like_this'] });
		await only.items.put({ id: 'a', title: 'x' });
		expect(await only.log.count()).toBe(0);
		const pattern = setup({ only: [/^things_/], exclude: [/_items$/] });
		await pattern.items.put({ id: 'a', title: 'x' });
		expect(await pattern.log.count()).toBe(0);
		const sessions = setup({ exclude: [] });
		await sessions.items.put({ id: 'also-session', title: 'x' });
		expect((await sessions.log.query()).map((e) => e.collection).sort()).toEqual([
			'chakana_sessions',
			'things_items'
		]);
	});

	it('records reads only for the collections that ask, and only a read that found something', async () => {
		const quiet = setup();
		await quiet.items.put({ id: 'a', title: 'x' });
		await quiet.items.get('a');
		await quiet.items.find();
		expect(await quiet.log.count({ action: 'view' })).toBe(0);

		const reading = setup({ reads: ['things_items'] });
		const ana = { id: 'u1', email: 'ana@example.com' };
		await reading.items.put({ id: 'a', title: 'x' });
		await as(reading.pacha, ana, () => reading.items.get('a'));
		await reading.items.get('missing');
		await reading.items.find({ title: 'x' } as never);
		const views = (await reading.log.query({ action: 'view' })).reverse();
		expect(views.map((e) => [e.actorEmail, e.resourceId])).toEqual([
			['ana@example.com', 'a'],
			[null, null]
		]);
		expect(views[1].summary).toEqual({ query: { where: { title: 'x' } }, found: 1 });
	});

	it('records what the systems report, with the person from the event when there is no request', async () => {
		const { items, log } = setup();
		await items.emit('things.exported', { count: 3 });
		await items.emit('chakana.login', { userId: 'u9', email: 'Zoe@Example.com' });
		const entries = (await log.query({ action: 'event' })).reverse();
		expect(entries.map((e) => [e.type, e.actorId, e.actorEmail, e.system])).toEqual([
			['things.exported', null, null, 'things.items'],
			['chakana.login', 'u9', 'zoe@example.com', 'things.items']
		]);
		expect(entries[0].summary).toEqual({ count: 3 });
	});

	it('works under the names the host chose for the database, and reports the ones the plugin asked for', async () => {
		const { items, log } = setup({ names: { yuyay_entries: 'audit' } }, memoryCollections(), {
			names: { things_items: 'stuff' }
		});
		await items.put({ id: 'a', title: 'x' });
		expect((await log.query())[0]).toMatchObject({ collection: 'things_items' });
	});
});

describe('when the trail cannot be written', () => {
	/** A database where the trail cannot be written, and everything else works. */
	const brokenTrail: CollectionFactory = (name, options) => {
		const real = memoryCollections()(name, options);
		if (name !== 'yuyay_entries') return real;
		return new Proxy(real, {
			get: (target, property) =>
				property === 'insert'
					? () => Promise.reject(new Error('the audit database is down'))
					: Reflect.get(target, property)
		});
	};
	const asked = (config: YuyayConfig) => {
		const errors: string[] = [];
		const base = memoryCollections();
		const { items, pacha } = setup(
			{ ...config, storage: { log: { collections: brokenTrail } } },
			base,
			{ onHookError: (error: unknown) => void errors.push((error as Error).message) }
		);
		return { items, pacha, errors };
	};

	it('lets the change stand by default, and reports the failure', async () => {
		const { items, errors } = asked({});
		await items.put({ id: 'a', title: 'x' });
		expect(await items.get('a')).toMatchObject({ title: 'x' });
		expect(errors).toEqual(['the audit database is down']);
	});

	it('refuses the change when it must be recorded first (critical), so nothing happens unrecorded', async () => {
		const { items, errors } = asked({ critical: true });
		await expect(items.put({ id: 'a', title: 'x' })).rejects.toThrow('the audit database is down');
		expect(await items.get('a')).toBeNull();
		expect(errors).toEqual([]);
	});
});

describe('recording before the change (critical)', () => {
	it('writes the entry as pending first, and closes it as done once the change went through', async () => {
		const seen: string[] = [];
		const watcher: Hook = {
			collections: 'yuyay_entries',
			operations: ['insert', 'put'],
			after: async (e) => void seen.push(`${e.operation} ${(e.entity as AuditEntry).status}`)
		};
		const { items, log } = setup({ critical: true }, memoryCollections(), { hooks: [watcher] });
		await items.insert({ id: 'a', title: 'x' });
		// Yuyay does not audit its own trail, but a host hook can look at it: the entry is written pending, then closed.
		expect(seen).toEqual(['insert pending', 'put done']);
		expect((await log.query())[0]).toMatchObject({ action: 'create', status: 'done' });
	});

	it('marks the entry failed when the change itself fails', async () => {
		const { items, log } = setup({ critical: true });
		await items.insert({ id: 'a', title: 'x' });
		await expect(items.insert({ id: 'a', title: 'again' })).rejects.toThrow();
		expect((await log.query({ collection: 'things_items' })).map((e) => e.status)).toEqual([
			'failed',
			'done'
		]);
	});
});

describe('the log screen', () => {
	const user = { id: 'u1', email: 'ana@example.com' };
	const load = (yuyay: ReturnType<typeof setup>, who: unknown, query = '') =>
		yuyay.yuyay.routes.log.load({
			url: new URL(`http://x/audit${query}`),
			locals: { user: who }
		} as never) as unknown as Promise<{
			entries: AuditEntry[];
			filters: Record<string, string>;
			next: string | null;
		}>;

	it('refuses people who are not signed in, and everyone the users plugin says may not (the permission yuyay.log.read)', async () => {
		readers.clear();
		const s = setup();
		await expect(load(s, null)).rejects.toMatchObject({ status: 401 });
		await expect(load(s, user)).rejects.toMatchObject({ status: 403 });
		readers.add('ana@example.com');
		await expect(load(s, { id: 'u2', email: 'bob@example.com' })).rejects.toMatchObject({
			status: 403
		});
		expect(await load(s, user)).toMatchObject({ entries: [] });
		readers.clear();
	});

	it('`?id=` reads one entry, with its detail', async () => {
		readers.add('ana@example.com');
		const s = setup();
		const entry = await s.log.record({
			at: new Date(),
			action: 'update',
			actorEmail: 'bob@example.com',
			collection: 'posts',
			resourceId: 'p1',
			summary: { changes: { title: { from: 'a', to: 'b' } } }
		});
		const one = (await load(s, user, `?id=${entry.id}`)) as unknown as { entries: AuditEntry };
		expect(one.entries).toMatchObject({
			id: entry.id,
			collection: 'posts',
			summary: { changes: { title: { from: 'a', to: 'b' } } }
		});
		await expect(load(s, user, '?id=nope')).rejects.toMatchObject({ status: 404 });
		readers.clear();
	});

	it('filters by what the form sends, ignoring what makes no sense, and pages with a cursor', async () => {
		readers.add('ana@example.com');
		const s = setup();
		for (let i = 0; i < 53; i++)
			await s.log.record({
				at: new Date(Date.UTC(2026, 11, 1, 0, i)),
				action: 'update',
				actorEmail: i % 2 ? 'ana@example.com' : 'bob@example.com',
				collection: 'posts',
				resourceId: `p${i}`
			});
		const first = await load(s, user);
		expect(first.entries).toHaveLength(50);
		expect(first.next).toBe(first.entries[49].at.toISOString());
		const second = await load(s, user, `?before=${first.next}`);
		expect(second.entries).toHaveLength(3);
		expect(second.next).toBeNull();

		const ana = await load(s, user, '?actor=ana@example.com&collection=posts&action=update');
		expect(ana.entries.every((e) => e.actorEmail === 'ana@example.com')).toBe(true);
		const byDay = await load(s, user, '?from=2026-12-01&to=2026-12-01&resource=p3');
		expect(byDay.entries.map((e) => e.resourceId)).toEqual(['p3']);
		const nonsense = await load(s, user, '?from=yesterday&action=explode&before=never');
		expect(nonsense.entries).toHaveLength(50);
		expect(nonsense.filters).toMatchObject({ from: 'yesterday', action: 'explode' });
	});
});

describe('options', () => {
	it('suggests the right name for a typo, and checks nested ones', () => {
		expect(() => createYuyay({ critcal: true } as never)).toThrow(
			/unknown option "critcal"\. Did you mean "critical"\?/
		);
		expect(() => createYuyay({ paths: { lgo: '/x' } } as never)).toThrow(
			/unknown option "paths\.lgo"\. Did you mean "paths\.log"\?/
		);
		expect(() => createYuyay({ storage: { log: { name: {} } } } as never)).toThrow(
			/Did you mean "storage\.log\.names"\?/
		);
	});

	it('needs nothing itself but somewhere to store and someone who knows about people: pacha says what is missing', () => {
		expect(() => createPacha({ plugins: [createYuyay()] })).toThrow(
			/Plugin "yuyay" needs the system "pacha.authorizer"/
		);
		expect(() => createPacha({ plugins: [peoplePlugin, createYuyay()] })).toThrow(
			/System "yuyay.log" needs collections and none were given/
		);
	});

	it('declares its permission and menu entry, and provides its systems under typed names', () => {
		const yuyay = createYuyay({ paths: { log: '/admin/registro' } });
		const pacha = createPacha({ plugins: [peoplePlugin, yuyay], collections: memoryCollections() });
		expect(pacha.permissions().map((p) => p.key)).toEqual(['yuyay.log.read']);
		expect(pacha.adminNav().map((n) => [n.href, n.permission])).toEqual([
			['/admin/registro', 'yuyay.log.read']
		]);
		expect(yuyay.log).toBe(pacha.system(LogSystem));
		expect(yuyay.routes).toBe(yuyay.routes); // built once, not a system
	});
});
