<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { useMessages } from '@pacha-cms/core/client';
	import { GenericCRUD } from 'viracocha';
	import type { InterfaceMetadata } from 'viracocha';
	import { yuyayMessages } from '../../messages/index.js';
	import { actionLabels, entryMetadata } from '../meta.js';
	import type { EntryRow } from '../meta.js';
	import type { LogFilters } from '../../server/routes.js';

	let {
		data,
		meta,
		icon,
		labelOne,
		labelMany
	}: {
		/** What `yuyay.routes.log.load` returned. */
		/** An array is the list; with `?id=`, the one entry being read. */
		data: {
			entries: EntryRow[] | EntryRow;
			filters: LogFilters;
			actions: string[];
			next: string | null;
		};
		/** Replaces the default columns. Start from `entryMetadata()` and change what you need. */
		meta?: InterfaceMetadata<EntryRow>;
		icon?: unknown;
		/** @default the "Entry" of the language */
		labelOne?: string;
		/** @default the "Audit log" of the language */
		labelMany?: string;
	} = $props();

	const t = useMessages(yuyayMessages);

	// Reading one entry: the filters and the paging are for the list.
	const reading = $derived(page.url.searchParams.has('id'));

	const labels = $derived(actionLabels(t));

	/** The same filters, to read the next page. */
	const nextHref = $derived.by(() => {
		if (!data.next) return null;
		const params = new SvelteURLSearchParams(
			Object.entries(data.filters).filter(([, value]) => value)
		);
		params.set('before', data.next);
		return `?${params}`;
	});
</script>

<!-- What to look for is asked of the server, which reads the log by cursor: the table below shows what came back. -->
{#if !reading}
	<form method="GET" class="mb-6 grid gap-2 md:grid-cols-4">
		<input
			class="input input-bordered"
			name="actor"
			placeholder={t('ui.actor')}
			value={data.filters.actor}
			aria-label={t('ui.actorLabel')}
		/>
		<input
			class="input input-bordered"
			name="collection"
			placeholder={t('ui.collection')}
			value={data.filters.collection}
			aria-label={t('ui.collection')}
		/>
		<input
			class="input input-bordered"
			name="resource"
			placeholder={t('ui.resource')}
			value={data.filters.resource}
			aria-label={t('ui.resourceLabel')}
		/>
		<select class="select select-bordered" name="action" aria-label={t('ui.actionLabel')}>
			<option value="">{t('ui.anyAction')}</option>
			{#each data.actions as action (action)}
				<option value={action} selected={data.filters.action === action}>
					{labels[action] ?? action}
				</option>
			{/each}
		</select>
		<label class="flex items-center gap-2">
			{t('ui.from')}
			<input
				class="input input-bordered w-full"
				type="date"
				name="from"
				value={data.filters.from}
			/>
		</label>
		<label class="flex items-center gap-2">
			{t('ui.to')}
			<input class="input input-bordered w-full" type="date" name="to" value={data.filters.to} />
		</label>
		<input
			class="input input-bordered"
			name="type"
			placeholder={t('ui.type')}
			value={data.filters.type}
			aria-label={t('ui.typeLabel')}
		/>
		<button class="btn btn-primary" type="submit">{t('ui.filter')}</button>
	</form>
{/if}

<GenericCRUD
	labelOne={labelOne ?? t('ui.labelOne')}
	labelMany={labelMany ?? t('ui.labelMany')}
	{icon}
	meta={meta ?? entryMetadata(t)}
	{data}
	idKey="id"
	dataKey="entries"
	pageSize={50}
	creation={{ enabled: false }}
	update={{ enabled: false }}
	deletion={{ enabled: false }}
/>

{#if nextHref && !reading}<a class="btn btn-ghost mt-4" href={nextHref}>{t('ui.older')}</a>{/if}
