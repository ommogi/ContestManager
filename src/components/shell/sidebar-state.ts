/** Desktop sidebar, collapsed or not. In a cookie so the server already paints it in place. */
export const SIDEBAR_COOKIE = "sidebar_collapsed";

export function saveSidebarCollapsed(collapsed: boolean) {
  document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
}
