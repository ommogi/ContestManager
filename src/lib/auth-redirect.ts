/** Who is looking at the page, as far as routing cares. `null` means signed out. */
export type Viewer = { isOrgOwner: boolean; needsOnboarding: boolean } | null;

const LOGIN = "/auth/login";
const CALLBACK = "/auth/callback";
const ONBOARDING = "/onboarding";
/** Where the password recovery link ends up. Needs the session that link opens. */
export const NEW_PASSWORD = "/auth/new-password";

/** Open to everyone, signed in or not. */
const OPEN = ["/join", "/c", "/invite", CALLBACK, "/terms", "/privacy"];
/** For signed-out visitors: anyone signed in is sent to their own page. */
const SIGNED_OUT_ONLY = [LOGIN, "/auth/reset-password"];
/** Organizers only. */
const ORG_ONLY = ["/contests", "/judge-pool", "/works"];

const under = (path: string, bases: string[]) => bases.some((base) => path === base || path.startsWith(`${base}/`));

export const homePath = (viewer: NonNullable<Viewer>) => (viewer.isOrgOwner ? "/contests" : "/my-contests");

/** A `returnTo` that stays on this site, or "" (browsers read `/\host` as `//host`). */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "";
  return value;
}

export const withReturnTo = (path: string, returnTo: string) =>
  returnTo ? `${path}?returnTo=${encodeURIComponent(returnTo)}` : path;

export const isPublicPath = (path: string) => path === "/" || under(path, OPEN) || under(path, SIGNED_OUT_ONLY);

/** Where this visit has to go instead, or null if it can stay. */
export function redirectFor(path: string, search: string, viewer: Viewer): string | null {
  if (!viewer) return isPublicPath(path) ? null : LOGIN;

  const params = new URLSearchParams(search);
  // Onboarding links here so that someone can switch accounts.
  if (path === LOGIN && params.get("from") === "onboarding") return null;

  if (path === "/" || under(path, SIGNED_OUT_ONLY)) {
    const returnTo = safeReturnTo(params.get("returnTo"));
    return returnTo ? withReturnTo(CALLBACK, returnTo) : homePath(viewer);
  }

  if (viewer.needsOnboarding && !under(path, [ONBOARDING, CALLBACK, NEW_PASSWORD, "/terms", "/privacy"])) {
    return withReturnTo(ONBOARDING, under(path, ["/join"]) ? path + search : "");
  }

  if (under(path, ORG_ONLY) && !viewer.isOrgOwner) return "/my-contests";
  return null;
}

/** Where the callback sends someone once their session is known. */
export function afterSignIn(viewer: Viewer, returnTo: string): string {
  if (!viewer) return withReturnTo(LOGIN, returnTo);
  if (returnTo === NEW_PASSWORD) return returnTo;
  if (viewer.needsOnboarding) return withReturnTo(ONBOARDING, returnTo);
  return returnTo || homePath(viewer);
}
