import { error } from '@sveltejs/kit';
import type { ServerLoad } from '@sveltejs/kit';
import { ACTIONS } from '../schemas.js';
import type { YuyayT } from '../messages/index.js';
import type { AuditEntry } from '../schemas.js';
import type { AuditQuery, LogSystem } from './systems/log.js';

export interface RoutesDeps {
	/** yuyay's messages, in the language of the request being served. */
	t: YuyayT;
	log: LogSystem;
	/** May this person read the trail? The users plugin answers, from the roles: the permission is `yuyay.log.read`. */
	canView: (user: { id?: string; email: string }) => Promise<boolean>;
}

/** The filters of the log screen, as the form sends them. */
export interface LogFilters {
	actor: string;
	collection: string;
	resource: string;
	action: string;
	type: string;
	from: string;
	to: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PAGE = 50;

/** The query a form describes. Anything that does not make sense (a date that is not a date) is left out, not an error. */
export function queryFrom(params: URLSearchParams): { query: AuditQuery; filters: LogFilters } {
	const get = (key: string) => (params.get(key) ?? '').trim();
	const filters: LogFilters = {
		actor: get('actor'),
		collection: get('collection'),
		resource: get('resource'),
		action: get('action'),
		type: get('type'),
		from: get('from'),
		to: get('to')
	};
	const query: AuditQuery = {};
	if (filters.actor) {
		if (filters.actor.includes('@')) query.actorEmail = filters.actor;
		else query.actorId = filters.actor;
	}
	if (filters.collection) query.collection = filters.collection;
	if (filters.resource) query.resourceId = filters.resource;
	if ((ACTIONS as readonly string[]).includes(filters.action))
		query.action = filters.action as AuditEntry['action'];
	if (filters.type) query.type = filters.type;
	if (DAY.test(filters.from)) query.from = new Date(`${filters.from}T00:00:00.000Z`);
	if (DAY.test(filters.to)) query.to = new Date(`${filters.to}T23:59:59.999Z`);
	const before = new Date(get('before'));
	if (get('before') && !Number.isNaN(before.getTime())) query.before = before;
	return { query, filters };
}

/** Ready-made `load` for the log screen. One line in a route file: `export const { load } = yuyay.routes.log;` */
export function createRoutes(deps: RoutesDeps) {
	const log = {
		load: (async ({ url, locals }) => {
			const user = (locals as { user?: { id?: string; email: string } | null }).user;
			if (!user) error(401, deps.t('errors.notAuthenticated'));
			if (!(await deps.canView(user))) error(403, deps.t('errors.notAllowedToRead'));

			// `?id=`: the screen is reading one entry, which comes under the same key as the list.
			const id = url.searchParams.get('id');
			if (id) {
				const entry = await deps.log.get(id);
				if (!entry) error(404, deps.t('errors.notFound'));
				return {
					entries: entry,
					filters: queryFrom(new URLSearchParams()).filters,
					actions: [...ACTIONS],
					next: null
				};
			}

			const { query, filters } = queryFrom(url.searchParams);
			const found = await deps.log.query({ ...query, limit: PAGE + 1 });
			const entries = found.slice(0, PAGE);
			return {
				entries,
				filters,
				actions: [...ACTIONS],
				/** Pass it back as `before` to read the next page. */
				next: found.length > PAGE ? entries[entries.length - 1].at.toISOString() : null
			};
		}) satisfies ServerLoad
	};
	return { log };
}
