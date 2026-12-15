import type { Viewer } from "#lib/models/viewer.svelte.ts";
import type { BanEvasionEvaluation, LowTrustTreatment } from "#lib/twitch/pubsub.ts";
import SuspicionStatus from "#lib/components/message/events/SuspicionStatus.svelte";
import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { fromPubSubFragments } from "#lib/models/message/fragment.ts";
import { UserMessage } from "#lib/models/message/user-message.svelte.ts";

const TREATMENT_NAMES = {
	ACTIVE_MONITORING: "monitoring",
	RESTRICTED: "restricting",
	NO_TREATMENT: null,
} as const;

function applyTreatment(
	viewer: Viewer,
	treatment: LowTrustTreatment,
	evaluation: BanEvasionEvaluation,
) {
	viewer.monitored = treatment === "ACTIVE_MONITORING";
	viewer.restricted = treatment === "RESTRICTED";
	viewer.possibleBanEvader = evaluation !== "UNLIKELY_EVADER";
}

export default defineChannelHandler("pubsub", {
	name: "low-trust-users",
	async handle(payload, channel) {
		if (payload.type === "low_trust_user_new_message") {
			const { low_trust_user: user, message_content: content } = payload.data;

			const message = UserMessage.from(channel, {
				id: payload.data.message_id,
				text: content.text,
				fragments: fromPubSubFragments(content.fragments),
				sender: {
					id: user.sender.user_id,
					login: user.sender.login,
					name: user.sender.display_name,
				},
				color: user.sender.chat_color ?? null,
			});

			applyTreatment(message.viewer, user.treatment, user.ban_evasion_evaluation);

			channel.chat.add(message);

			return;
		}

		const { treatment, target_user_id, updated_by, ban_evasion_evaluation } = payload.data;

		const [viewer, moderator] = await Promise.all([
			channel.viewers.fetch(target_user_id),
			channel.viewers.fetch(updated_by.id),
		]);

		let previous: (typeof TREATMENT_NAMES)[keyof typeof TREATMENT_NAMES] = null;

		if (viewer.monitored) {
			previous = "monitoring";
		} else if (viewer.restricted) {
			previous = "restricting";
		}

		const current = TREATMENT_NAMES[treatment];

		applyTreatment(viewer, treatment, ban_evasion_evaluation);

		// A removed treatment can't be described without knowing what it was.
		const described = current ?? previous;

		if (!described) {
			return;
		}

		channel.chat.event(SuspicionStatus, {
			active: current !== null,
			treatment: described,
			viewer,
			moderator,
		});
	},
});
