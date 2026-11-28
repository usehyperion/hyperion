<script lang="ts">
	import type { User } from "@usehyperion/types";

	interface Props {
		user?: User;
		name?: string;
	}

	const { user, name }: Props = $props();
</script>

<span class="username font-semibold" style:color={user?.color}>{user?.displayName || name}</span>
