export const MINUTE = 60;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function formatDuration(seconds: number) {
	if (seconds === 0) {
		return "";
	}

	const parts: string[] = [];

	const days = Math.floor(seconds / DAY);

	if (days) {
		parts.push(`${days}d`);
		seconds %= DAY;
	}

	const hours = Math.floor(seconds / HOUR);

	if (hours) {
		parts.push(`${hours}h`);
		seconds %= HOUR;
	}

	const minutes = Math.floor(seconds / MINUTE);

	if (minutes) {
		parts.push(`${minutes}m`);
		seconds %= MINUTE;
	}

	if (seconds) {
		parts.push(`${seconds}s`);
	}

	return parts.join(" ");
}
