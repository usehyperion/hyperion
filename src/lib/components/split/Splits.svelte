<script lang="ts">
	import type { DockviewApi, DockviewTheme } from "dockview";
	import type { Snippet } from "svelte";
	import { createDockview } from "dockview";
	import { getAllContexts, untrack } from "svelte";

	import { app } from "#lib/app.svelte.ts";
	import { CHANNEL_MIME, createTab } from "#lib/splits/layout.ts";
	import { render } from "#lib/splits/render.ts";

	import GroupActions from "./GroupActions.svelte";
	import SplitView from "./SplitView.svelte";
	import Tab from "./Tab.svelte";
	import Watermark from "./Watermark.svelte";

	interface Props {
		/**
		 * Rendered when the layout has no groups.
		 */
		empty: Snippet;
	}

	const { empty }: Props = $props();

	const context = getAllContexts();

	const theme: DockviewTheme = {
		name: "hyperion",
		className: "dockview-theme-hyperion",
	};

	function isChannelDrag(event: DragEvent | PointerEvent): event is DragEvent {
		return event instanceof DragEvent && !!event.dataTransfer?.types.includes(CHANNEL_MIME);
	}

	function listen(api: DockviewApi) {
		return [
			api.onUnhandledDragOver((event) => {
				if (isChannelDrag(event.nativeEvent)) {
					event.accept();
				}
			}),
			api.onDidDrop((event) => {
				if (!isChannelDrag(event.nativeEvent)) {
					return;
				}

				const channel = app.channels.get(
					event.nativeEvent.dataTransfer?.getData(CHANNEL_MIME) ?? "",
				);

				if (!channel) {
					return;
				}

				app.splits.drop(createTab(channel), event.group, event.position, event.index);
			}),
		];
	}

	/**
	 * Untracked since restoring and syncing the layout reads and writes the stored layout, which
	 * would otherwise rerun the attachment forever.
	 */
	function dockview(node: HTMLElement) {
		return untrack(() => mountDockview(node));
	}

	function mountDockview(node: HTMLElement) {
		const api = createDockview(node, {
			theme,
			disableFloatingGroups: true,
			createComponent: () =>
				render(SplitView, context, (params) => ({ api: params.api }), "split-view"),
			createTabComponent: () =>
				render(Tab, context, (params) => ({ api: params.api }), "split-tab"),
			createRightHeaderActionComponent: () =>
				render(
					GroupActions,
					context,
					(params) => ({ group: params.group }),
					"split-actions",
				),
			createWatermarkComponent: () =>
				render(
					Watermark,
					context,
					(params) => ({ group: params.group, empty }),
					"split-watermark",
				),
		});

		const subscriptions = listen(api);
		app.splits.attach(api);

		return () => {
			app.splits.detach();

			for (const subscription of subscriptions) {
				subscription.dispose();
			}

			api.dispose();
		};
	}
</script>

<div class="size-full" {@attach dockview}></div>
