import { defineMessages, scopedTranslator } from '@pacha-cms/core/i18n';
import type { CatalogOf, ScopedTranslate } from '@pacha-cms/core/i18n';

/**
 * Everything yuyay says to people, in every language it ships. The app can override any of them, by its full key, in
 * `createPacha({ messages: { en: { 'yuyay.nav.log': 'History' } } })`, and add a language the same way.
 */
export const yuyayMessages = defineMessages('yuyay', {
	es: {
		'nav.log': 'Auditoría',
		'permissions.read': 'Ver el registro de auditoría',
		'errors.notAuthenticated': 'No autenticado',
		'errors.notAllowedToRead': 'No tenés permiso para ver el registro',
		'errors.notFound': 'No encontrado',
		'ui.labelOne': 'Registro',
		'ui.labelMany': 'Registro de auditoría',
		'ui.actor': 'Persona (email o id)',
		'ui.actorLabel': 'Persona',
		'ui.collection': 'Colección',
		'ui.resource': 'Id del recurso',
		'ui.resourceLabel': 'Recurso',
		'ui.actionLabel': 'Acción',
		'ui.anyAction': 'Cualquier acción',
		'ui.from': 'Desde',
		'ui.to': 'Hasta',
		'ui.type': 'Tipo de evento (chakana.login)',
		'ui.typeLabel': 'Tipo de evento',
		'ui.filter': 'Filtrar',
		'ui.older': 'Más antiguos',
		'columns.at': 'Cuándo',
		'columns.who': 'Quién',
		'columns.action': 'Qué hizo',
		'columns.on': 'Sobre',
		'columns.status': 'Estado',
		'columns.system': 'Sistema',
		'columns.ip': 'IP',
		'columns.details': 'Detalle',
		'actions.create': 'Creó',
		'actions.update': 'Modificó',
		'actions.delete': 'Eliminó',
		'actions.view': 'Vio',
		'actions.event': 'Evento',
		'statuses.done': 'Hecho',
		'statuses.pending': 'Pendiente',
		'statuses.failed': 'Falló'
	},
	en: {
		'nav.log': 'Audit log',
		'permissions.read': 'See the audit log',
		'errors.notAuthenticated': 'Not authenticated',
		'errors.notAllowedToRead': 'You are not allowed to see the log',
		'errors.notFound': 'Not found',
		'ui.labelOne': 'Entry',
		'ui.labelMany': 'Audit log',
		'ui.actor': 'Person (email or id)',
		'ui.actorLabel': 'Person',
		'ui.collection': 'Collection',
		'ui.resource': 'Resource id',
		'ui.resourceLabel': 'Resource',
		'ui.actionLabel': 'Action',
		'ui.anyAction': 'Any action',
		'ui.from': 'From',
		'ui.to': 'To',
		'ui.type': 'Event type (chakana.login)',
		'ui.typeLabel': 'Event type',
		'ui.filter': 'Filter',
		'ui.older': 'Older',
		'columns.at': 'When',
		'columns.who': 'Who',
		'columns.action': 'What they did',
		'columns.on': 'On',
		'columns.status': 'Status',
		'columns.system': 'System',
		'columns.ip': 'IP',
		'columns.details': 'Details',
		'actions.create': 'Created',
		'actions.update': 'Changed',
		'actions.delete': 'Deleted',
		'actions.view': 'Viewed',
		'actions.event': 'Event',
		'statuses.done': 'Done',
		'statuses.pending': 'Pending',
		'statuses.failed': 'Failed'
	}
});

/** `t` for yuyay's own messages: `t('errors.notFound')`. */
export type YuyayT = ScopedTranslate<CatalogOf<typeof yuyayMessages>>;

/** Spanish, for code that runs outside a request (a script, a test) and was given no `t`. */
export const defaultT: YuyayT = scopedTranslator(yuyayMessages);
