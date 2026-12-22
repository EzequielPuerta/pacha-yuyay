import {
	AuthorizerSystem,
	checkOptions,
	composition,
	definePlugin,
	msg,
	provide
} from '@pacha-cms/core';
import type { Plugin } from '@pacha-cms/core';
import { yuyayMessages } from '../messages/index.js';
import type { YuyayT } from '../messages/index.js';
import { entrySchema } from '../schemas.js';
import { DEFAULT_EXCLUDE, ENTRIES_COLLECTION } from './config.js';
import type { YuyayConfig } from './config.js';
import { auditHooks } from './hooks.js';
import { PERMISSIONS } from './permissions.js';
import { createRoutes } from './routes.js';
import { LogSystem, LogSystemImplementation } from './systems/index.js';

/**
 * An audit trail for pacha: who created, changed or deleted what and when (and viewed it, for the collections you ask), plus what
 * the systems report, such as logins. It listens to the hooks that pacha puts on every collection, so no plugin has to know about it.
 *
 * @example
 * const yuyay = createYuyay({
 *   reads: ['khipu_datasets']                      // also record who looks at datasets
 * });
 * const pacha = createPacha({ plugins: [chakana, khipu, yuyay], collections });
 */
export function createYuyay(config: YuyayConfig = {}) {
	checkOptions('createYuyay', config, {
		collections: {},
		names: {},
		storage: { fields: { log: { fields: { collections: {}, blobs: {}, names: {} } } } },
		only: {},
		exclude: {},
		reads: {},
		critical: {},
		paths: { fields: { log: {} } }
	});
	const paths = { log: config.paths?.log ?? '/admin/audit' };
	const host = composition('yuyay');
	// What yuyay says, in the language of the request being served: asked of `pacha` when it is needed, not when this runs.
	const t: YuyayT = (key, ...args) => host.pacha.scoped(yuyayMessages)(key, ...args);
	const log = () => host.pacha.system(LogSystem);

	const plugin: Plugin = definePlugin({
		name: 'yuyay',
		messages: yuyayMessages,
		// Reading the trail needs this permission, which administrators give to roles like any other. The users plugin answers.
		requires: [AuthorizerSystem],
		permissions: [{ key: PERMISSIONS.read, label: msg(yuyayMessages, 'permissions.read') }],
		adminNav: [
			{
				label: msg(yuyayMessages, 'nav.log'),
				href: paths.log,
				permission: PERMISSIONS.read,
				order: 95
			}
		],
		storage: { collections: config.collections, names: config.names, systems: config.storage },
		onCompose: host.bind,
		hooks: auditHooks({
			own: ENTRIES_COLLECTION,
			only: config.only,
			exclude: config.exclude ?? DEFAULT_EXCLUDE,
			reads: config.reads ?? [],
			critical: config.critical ?? false,
			log
		}),
		systems: [
			provide(
				LogSystem,
				({ collections }) =>
					new LogSystemImplementation(
						collections(ENTRIES_COLLECTION, {
							schema: entrySchema,
							indexes: [
								{ fields: ['at'] },
								{ fields: ['actorId', 'at'] },
								{ fields: ['collection', 'resourceId', 'at'] }
							]
						})
					)
			)
		]
	});

	// The `load` of the log screen is not a system (nothing is stored): it is built from the systems, once.
	const routes = host.lazy((pacha) => {
		const authorizer = pacha.system(AuthorizerSystem);
		return createRoutes({
			t,
			log: pacha.system(LogSystem),
			canView: (user) => authorizer.can(user, PERMISSIONS.read)
		});
	});

	return {
		plugin,
		/** The log, once `createPacha` has composed the plugin. Also `pacha.system(LogSystem)`. */
		get log() {
			return log();
		},
		/** The ready-made `load` of the log screen. */
		get routes() {
			return routes();
		},
		paths
	};
}

export type Yuyay = ReturnType<typeof createYuyay>;
