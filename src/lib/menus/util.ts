import type { Menu, MenuOptions } from "@tauri-apps/api/menu";

export type MenuItem = NonNullable<MenuOptions["items"]>[number];

export const SEPARATOR = { item: "Separator" } as const;

export async function openMenu(event: MouseEvent, menufn: () => Promise<Menu>) {
	event.preventDefault();

	const menu = await menufn();
	await menu.popup();
}
