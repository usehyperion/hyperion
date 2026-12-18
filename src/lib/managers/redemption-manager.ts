import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
import type { ChannelPointReward } from "#lib/twitch/pubsub.ts";

const TTL = 15 * 1000;

interface Pending {
	message?: UserMessage;
	reward?: ChannelPointReward;
	timeout: ReturnType<typeof setTimeout>;
}

/**
 * Correlates channel point redemptions that involve a chat message. The message and the reward
 * arrive separately and in either order, so whichever comes first waits for the other.
 */
export class RedemptionManager {
	readonly #pending = new Map<string, Pending>();

	public attachMessage(rewardId: string, userId: string, message: UserMessage) {
		this.#match(`${rewardId}:${userId}`, { message });
	}

	public attachReward(reward: ChannelPointReward, userId: string) {
		this.#match(`${reward.id}:${userId}`, { reward });
	}

	public clear() {
		for (const { timeout } of this.#pending.values()) {
			clearTimeout(timeout);
		}

		this.#pending.clear();
	}

	#match(key: string, half: Omit<Pending, "timeout">) {
		const pending = this.#pending.get(key);
		const message = half.message ?? pending?.message;
		const reward = half.reward ?? pending?.reward;

		clearTimeout(pending?.timeout);

		if (message && reward) {
			message.redemption = reward;
			this.#pending.delete(key);
			return;
		}

		this.#pending.set(key, {
			message,
			reward,
			timeout: setTimeout(() => this.#pending.delete(key), TTL),
		});
	}
}
