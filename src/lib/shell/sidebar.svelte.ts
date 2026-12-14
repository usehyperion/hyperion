import { storage } from "#lib/shell/stores.ts";

class Sidebar {
	/**
	 * Whether the sidebar is collapsed.
	 */
	public get collapsed() {
		return storage.state.sidebarCollapsed;
	}

	public set collapsed(value: boolean) {
		storage.state.sidebarCollapsed = value;
	}

	public toggle() {
		this.collapsed = !this.collapsed;
	}
}

export const sidebar = new Sidebar();
