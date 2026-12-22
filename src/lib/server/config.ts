import type { CollectionNames, StorageOverride } from '@pacha-cms/core';
import type { CollectionFactory } from '@pacha-cms/core/collections';
import type { Selector } from './hooks.js';

/** The collection the trail lives in. Never audited itself. */
export const ENTRIES_COLLECTION = 'yuyay_entries';

/** Bookkeeping nobody wants in an audit trail: sessions (their logins are events), and what pacha keeps about assets (derived from documents, and heavy). */
export const DEFAULT_EXCLUDE = ['chakana_sessions', 'pacha_asset_links', 'pacha_asset_snapshots'];

export interface YuyayConfig {
	/** Where the entries live. @default the `collections` of `createPacha` */
	collections?: CollectionFactory;
	/** The real name of the collection (`yuyay_entries`): `{ yuyay_entries: 'audit' }`, or a function. @default none */
	names?: CollectionNames;
	/** A different place for the log system. @default none */
	storage?: { log?: StorageOverride };
	/**
	 * Audit only these collections, by the name the plugin asks for (`'khipu_charts'`) or a pattern (`/^khipu_/`).
	 * @default every collection
	 */
	only?: Selector[];
	/**
	 * Never audit these. Stored sessions are left out by default, because the logins and logouts they come from are reported as events.
	 * @default ['chakana_sessions', 'pacha_asset_links', 'pacha_asset_snapshots']
	 */
	exclude?: Selector[];
	/**
	 * Collections whose reads (`get`, `find`) are recorded too. Reads are not audited unless you list them here: they are many, and most
	 * are the system looking something up, not a person looking at something.
	 * @default none
	 */
	reads?: Selector[];
	/**
	 * `true`: an entry is written before the change, as `pending`, and the change is refused if the entry cannot be written; afterwards it
	 * becomes `done` or `failed`. A `pending` entry that never closes means the process stopped in between.
	 * `false`: the entry is written after the change, and if that fails the change stands and the failure is reported to `onHookError`.
	 * @default false
	 */
	critical?: boolean;
	/** Where the log screen lives, for the admin menu entry. */
	paths?: {
		/** @default '/admin/audit' */
		log?: string;
	};
}
