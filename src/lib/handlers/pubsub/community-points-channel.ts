import Redemption from "#lib/components/message/Redemption.svelte";
import { defineChannelHandler } from "#lib/handlers/helper.ts";

export default defineChannelHandler("pubsub", {
	name: "community-points-channel-v1",
	async handle(msg, channel) {
		if (msg.type !== "reward-redeemed") {
			return;
		}

		const { redemption } = msg.data;

		// Input-required rewards also emit a PRIVMSG; attach the reward to that
		// message instead of rendering it separately
		if (redemption.reward.is_user_input_required) {
			channel.chat.redemptions.attachReward(redemption.reward, redemption.user.id);
		} else {
			const viewer = await channel.viewers.fetch(redemption.user.id);

			channel.chat.event(
				Redemption,
				{
					reward: redemption.reward,
					viewer,
				},
				{ bare: true },
			);
		}
	},
});
