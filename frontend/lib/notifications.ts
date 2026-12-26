import { create } from "zustand";
import { getUnreadCount, markNotificationsRead } from "@/lib/api";

/** Unread count, shared by the menu, the mobile bell and the notifications page. */
export const useUnread = create<{ unread: number }>(() => ({ unread: 0 }));

export async function refreshUnread() {
  // The count is a hint, so a failed check keeps the last one instead of showing an error.
  await getUnreadCount().then(useUnread.setState, () => undefined);
}

export async function clearUnread() {
  await markNotificationsRead().then(useUnread.setState, () => undefined);
}
