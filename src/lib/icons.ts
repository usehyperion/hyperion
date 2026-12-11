import type { Component } from "svelte";
import type { SVGAttributes } from "svelte/elements";

export type SvgComponent = Component<SVGAttributes<SVGSVGElement>>;

// General actions
export { default as IconAdd } from "~icons/hugeicons/add-01";
export { default as IconClear } from "~icons/hugeicons/cancel-01";
export { default as IconClose } from "~icons/hugeicons/cancel-01";
export { default as IconCopied } from "~icons/hugeicons/tick-02";
export { default as IconCopy } from "~icons/hugeicons/copy-01";
export { default as IconDelete } from "~icons/hugeicons/delete-02";
export { default as IconHide } from "~icons/hugeicons/cancel-01";
export { default as IconLoading } from "~icons/hugeicons/loading-03";
export { default as IconOpenFolder } from "~icons/hugeicons/folder-open";
export { default as IconPopout } from "~icons/hugeicons/square-arrow-up-right";
export { default as IconRefresh } from "~icons/hugeicons/refresh";
export { default as IconRemove } from "~icons/hugeicons/cancel-01";
export { default as IconReset } from "~icons/hugeicons/reload";
export { default as IconSearch } from "~icons/hugeicons/search-01";

// Navigation and disclosure
export { default as IconCollapse } from "~icons/hugeicons/arrow-up-01";
export { default as IconDisclosure } from "~icons/hugeicons/arrow-right-01";
export { default as IconExpand } from "~icons/hugeicons/arrow-down-01";
export { default as IconJoin } from "~icons/hugeicons/arrow-right-01";
export { default as IconNext } from "~icons/hugeicons/arrow-right-01";
export { default as IconPrevious } from "~icons/hugeicons/arrow-left-01";
export { default as IconScrollToBottom } from "~icons/hugeicons/arrow-down-02";

// Form controls
export { default as IconChecked } from "~icons/hugeicons/tick-02";
export { default as IconIndeterminate } from "~icons/hugeicons/minus-sign";

// Status
export { default as IconError } from "~icons/hugeicons/alert-circle";
export { default as IconWarning } from "~icons/hugeicons/alert-02";

// App chrome
export { default as IconAbout } from "~icons/hugeicons/information-circle";
export { default as IconLogOut } from "~icons/hugeicons/logout-03";
export { default as IconSettings } from "~icons/hugeicons/settings-02";
export { default as IconSidebar } from "~icons/hugeicons/sidebar-left";
export { default as IconUpdate } from "~icons/hugeicons/download-01";
export { default as IconWhispers } from "~icons/hugeicons/message-multiple-01";

// Settings categories
export { default as IconAdvanced } from "~icons/hugeicons/toolbox";
export { default as IconAppearance } from "~icons/hugeicons/paint-board";
export { default as IconChat } from "~icons/hugeicons/bubble-chat";
export { default as IconClearCache } from "~icons/hugeicons/clean";
export { default as IconHighlights } from "~icons/hugeicons/highlighter";
export { default as IconModeration } from "~icons/hugeicons/shield-01";
export { default as IconNotifications } from "~icons/hugeicons/notification-01";
export { default as IconPlugins } from "~icons/hugeicons/puzzle";
export { default as IconSplits } from "~icons/hugeicons/layout-01";

// Splits and tabs
export { default as IconDock } from "~icons/hugeicons/dock";
export { default as IconGrip } from "~icons/hugeicons/drag-drop-vertical";
export { default as IconMaximize } from "~icons/hugeicons/maximize-screen";
export { default as IconMore } from "~icons/hugeicons/more-horizontal";
export { default as IconRestore } from "~icons/hugeicons/minimize-screen";
export { default as IconSplitDown } from "~icons/hugeicons/layout-2-row";
export { default as IconSplitRight } from "~icons/hugeicons/layout-2-column";
export { default as IconUnfoldLess } from "~icons/hugeicons/unfold-less";
export { default as IconUnfoldMore } from "~icons/hugeicons/unfold-more";

// Channels and streams
export { default as IconCategory } from "~icons/hugeicons/game-controller-03";
export { default as IconChannels } from "~icons/hugeicons/live-streaming-02";
export { default as IconEphemeral } from "~icons/hugeicons/timer-02";
export { default as IconGuests } from "~icons/hugeicons/user-multiple";
export { default as IconRecent } from "~icons/hugeicons/time-quarter-pass";
export { default as IconUptime } from "~icons/hugeicons/clock-01";
export { default as IconViewers } from "~icons/hugeicons/user-group";

// Messages and message actions
export { default as IconBan } from "~icons/hugeicons/auction";
export { default as IconCancelReply } from "~icons/hugeicons/cancel-circle";
export { default as IconPin } from "~icons/hugeicons/pin";
export { default as IconPinDuration } from "~icons/hugeicons/clock-01";
export { default as IconRepliedTo } from "~icons/hugeicons/arrow-move-up-right";
export { default as IconReply } from "~icons/hugeicons/arrow-move-up-left";
export { default as IconSend } from "~icons/hugeicons/sent";
export { default as IconTimeout } from "~icons/hugeicons/clock-01";
export { default as IconUnpin } from "~icons/hugeicons/pin-off";
export { default as IconViews } from "~icons/hugeicons/view";

// Events and notices
export { default as IconAnnouncement } from "~icons/hugeicons/megaphone-01";
export { default as IconBitsBadge } from "~icons/hugeicons/party";
export { default as IconCancelPrediction } from "~icons/hugeicons/unavailable";
export { default as IconCharity } from "~icons/hugeicons/hand-heart";
export { default as IconEndPoll } from "~icons/hugeicons/stop";
export { default as IconGiftSub } from "~icons/hugeicons/gift";
export { default as IconLockPrediction } from "~icons/hugeicons/lock-keyhole";
export { default as IconPoll } from "~icons/hugeicons/bar-chart-horizontal";
export { default as IconPrediction } from "~icons/hugeicons/badge-question-mark";
export { default as IconWatchStreak } from "~icons/hugeicons/fire";
export { default as IconWinner } from "~icons/hugeicons/crown";

// Emotes
export { default as IconEmotes } from "~icons/hugeicons/smile";
export { default as IconNoResults } from "~icons/hugeicons/sad-01";

// Users and highlights
export { default as IconAvatarFallback } from "~icons/hugeicons/user";
export { default as IconBroadcaster } from "~icons/hugeicons/video-01";
export { default as IconCreated } from "~icons/hugeicons/birthday-cake";
export { default as IconFirstTimeChat } from "~icons/hugeicons/sparkles";
export { default as IconFollowing } from "~icons/hugeicons/favourite";
export { default as IconKeywordHighlight } from "~icons/hugeicons/highlighter";
export { default as IconMention } from "~icons/hugeicons/at";
export { default as IconModerator } from "~icons/hugeicons/sword-03";
export { default as IconReturningChatter } from "~icons/hugeicons/repeat";
export { default as IconSubscriber } from "~icons/hugeicons/star";
export { default as IconSuspiciousUser } from "~icons/hugeicons/security-warning";
export { default as IconVip } from "~icons/hugeicons/diamond-02";
