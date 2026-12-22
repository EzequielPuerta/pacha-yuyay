import { AttributeType, formatDatetime } from 'viracocha';
import type { InterfaceMetadata } from 'viracocha';
import { defaultT } from '../messages/index.js';
import type { YuyayT } from '../messages/index.js';
import type { AuditEntry } from '../schemas.js';

export type EntryRow = AuditEntry;

/** What each action of the trail is called, in the language of `t`. */
export const actionLabels = (t: YuyayT): Record<string, string> => ({
	create: t('actions.create'),
	update: t('actions.update'),
	delete: t('actions.delete'),
	view: t('actions.view'),
	event: t('actions.event')
});
const statusLabels = (t: YuyayT): Record<string, string> => ({
	done: t('statuses.done'),
	pending: t('statuses.pending'),
	failed: t('statuses.failed')
});

/**
 * The columns of the audit screen, as viracocha metadata. Spread it and override or add entries.
 * The trail is read, never written from here, so these have no form fields. `t` is yuyay's messages, from `useMessages(yuyayMessages)`.
 */
export function entryMetadata(t: YuyayT = defaultT) {
	const ACTION_LABELS = actionLabels(t);
	const STATUS_LABELS = statusLabels(t);
	return {
		at: { label: t('columns.at'), type: AttributeType.datetime, formatter: formatDatetime() },
		actorEmail: {
			label: t('columns.who'),
			type: AttributeType.text,
			formatter: () => (value: unknown, row: unknown) =>
				String(value ?? (row as EntryRow | undefined)?.actorId ?? '—')
		},
		action: {
			label: t('columns.action'),
			type: AttributeType.select,
			options: Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })),
			formatter: () => (value: unknown) => ACTION_LABELS[String(value)] ?? String(value ?? '')
		},
		collection: {
			label: t('columns.on'),
			type: AttributeType.text,
			formatter: () => (value: unknown, row: unknown) => {
				const entry = row as EntryRow | undefined;
				return entry?.action === 'event'
					? (entry.type ?? '')
					: [value, entry?.resourceId].filter(Boolean).join(' · ');
			}
		},
		status: {
			label: t('columns.status'),
			type: AttributeType.select,
			options: Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
			formatter: () => (value: unknown) =>
				value === 'done' ? '' : (STATUS_LABELS[String(value)] ?? String(value ?? ''))
		},
		system: { label: t('columns.system'), type: AttributeType.text, excludedFromList: true },
		ip: { label: t('columns.ip'), type: AttributeType.text, excludedFromList: true },
		summary: {
			label: t('columns.details'),
			type: AttributeType.textarea,
			excludedFromList: true,
			formatter: () => (value: unknown) =>
				value && typeof value === 'object' && Object.keys(value).length
					? JSON.stringify(value, null, 2)
					: ''
		}
	} satisfies InterfaceMetadata<EntryRow>;
}
