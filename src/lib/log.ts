import { invoke } from "@tauri-apps/api/core";

export const LOG_LEVELS = ["trace", "debug", "info", "warn", "error"] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];
export type LogStyle = "cyan" | "dim" | "green" | "magenta" | "yellow";

interface Segment {
	text: string;
	style?: LogStyle;
}

export interface LogMessage {
	segments: Segment[];
}

export type Message = string | LogMessage;

class StyledValue {
	public constructor(
		public readonly style: LogStyle,
		public readonly text: string,
	) {}
}

function styled(style: LogStyle) {
	return (value: unknown) => new StyledValue(style, String(value));
}

export const cyan = styled("cyan");
export const dim = styled("dim");
export const green = styled("green");
export const magenta = styled("magenta");
export const yellow = styled("yellow");

export function fmt(strings: TemplateStringsArray, ...values: unknown[]): LogMessage {
	const segments: Segment[] = [];
	let text = strings[0];

	for (const [i, value] of values.entries()) {
		if (value instanceof StyledValue) {
			segments.push({ text }, { text: value.text, style: value.style });
			text = "";
		} else {
			text += String(value);
		}

		text += strings[i + 1];
	}

	segments.push({ text });

	return { segments: segments.filter((segment) => segment.text) };
}

const fallback = {
	trace: console.debug,
	debug: console.debug,
	info: console.info,
	warn: console.warn,
	error: console.error,
} satisfies Record<LogLevel, (...data: unknown[]) => void>;

function describe(cause: unknown): string {
	if (cause instanceof Error) return cause.toString();
	if (typeof cause === "string") return cause;

	try {
		return JSON.stringify(cause);
	} catch {
		return Object.prototype.toString.call(cause);
	}
}

async function emit(level: LogLevel, message: Message, cause?: unknown): Promise<void> {
	const segments = typeof message === "string" ? [{ text: message }] : [...message.segments];

	if (cause !== undefined) {
		segments.push({ text: `: ${describe(cause)}` });
	}

	try {
		return await invoke<void>("log", { level, segments });
	} catch (invokeError) {
		fallback[level](segments.map((segment) => segment.text).join(""));
		console.error("Failed to forward log to backend:", invokeError);
	}
}

export const log = {
	trace: (message: Message) => emit("trace", message),
	debug: (message: Message) => emit("debug", message),
	info: (message: Message) => emit("info", message),
	warn: (message: Message, cause?: unknown) => emit("warn", message, cause),
	error: (message: Message, cause?: unknown) => emit("error", message, cause),
	swallow:
		(message: Message, level: LogLevel = "error") =>
		(cause: unknown) =>
			emit(level, message, cause),
};
