import type { Menu } from "@tauri-apps/api/menu";
import { platform as getPlatform } from "@tauri-apps/plugin-os";

export const platform = getPlatform();

export function debounce<F extends (...args: Parameters<F>) => ReturnType<F>>(
	fn: F,
	timeout: number,
) {
	let id: ReturnType<typeof setTimeout>;

	const debounced = (...args: Parameters<F>) => {
		clearTimeout(id);
		id = setTimeout(() => fn(...args), timeout);
	};

	return Object.assign(debounced, {
		/**
		 * Drops the pending call, if any.
		 */
		cancel() {
			clearTimeout(id);
		},
	});
}

export function chunk<T>(items: T[], size: number): T[][] {
	const chunks: T[][] = [];

	for (let i = 0; i < items.length; i += size) {
		chunks.push(items.slice(i, i + size));
	}

	return chunks;
}

export async function openMenu(event: MouseEvent, menufn: () => Promise<Menu>) {
	event.preventDefault();

	const menu = await menufn();
	await menu.popup();
}

export function mentions(text: string, username: string | undefined) {
	return !!username && new RegExp(`@${RegExp.escape(username)}\\b`, "i").test(text);
}

export function parseMarkdown(text: string) {
	return text
		.replace(/`([^`]+)`/g, "<code>$1</code>")
		.replace(
			/\[([^\]]+)\]\(([^)]+)\)/g,
			'<a class="underline underline-offset-2 hover:text-fg" href="$2" target="_blank" rel="noopener noreferrer">$1</a>',
		)
		.replace(/(\*\*)(.*?)\1/g, "<strong>$2</strong>")
		.replace(/(\*)(.*?)\1/g, "<em>$2</em>");
}
