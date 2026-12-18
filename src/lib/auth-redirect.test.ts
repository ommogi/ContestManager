import { describe, expect, it } from "vitest";
import { afterSignIn, redirectFor, safeReturnTo } from "./auth-redirect";

const owner = { isOrgOwner: true, needsOnboarding: false };
const user = { isOrgOwner: false, needsOnboarding: false };
const newcomer = { isOrgOwner: false, needsOnboarding: true };

describe("redirectFor", () => {
  it("sends signed-out visitors to the login, except on public pages", () => {
    for (const path of ["/contests", "/settings", "/onboarding", "/dashboard", "/calendar"]) {
      expect(redirectFor(path, "", null)).toBe("/auth/login");
    }
    for (const path of ["/", "/auth/login", "/auth/callback", "/auth/reset-password", "/terms", "/privacy", "/join/abc", "/c/piano", "/invite/pool/abc"]) {
      expect(redirectFor(path, "", null)).toBeNull();
    }
  });

  it("does not confuse a public prefix with another page", () => {
    expect(redirectFor("/contests/piano", "", null)).toBe("/auth/login");
    expect(redirectFor("/calendar", "", user)).toBeNull();
  });

  it("takes signed-in people from the access pages to their own", () => {
    expect(redirectFor("/auth/login", "", owner)).toBe("/contests");
    expect(redirectFor("/", "", user)).toBe("/my-contests");
    expect(redirectFor("/auth/reset-password", "", user)).toBe("/my-contests");
  });

  it("keeps returnTo when the login page redirects", () => {
    expect(redirectFor("/auth/login", "?returnTo=%2Fjoin%2Fabc", user)).toBe("/auth/callback?returnTo=%2Fjoin%2Fabc");
    expect(redirectFor("/auth/login", "?returnTo=%2F%2Fevil.test", user)).toBe("/my-contests");
  });

  it("leaves the login open to switch accounts from onboarding", () => {
    expect(redirectFor("/auth/login", "?from=onboarding", newcomer)).toBeNull();
  });

  it("asks for onboarding first, remembering an inscription", () => {
    expect(redirectFor("/my-contests", "", newcomer)).toBe("/onboarding");
    expect(redirectFor("/join/abc", "?x=1", newcomer)).toBe("/onboarding?returnTo=%2Fjoin%2Fabc%3Fx%3D1");
    expect(redirectFor("/onboarding", "", newcomer)).toBeNull();
    expect(redirectFor("/terms", "", newcomer)).toBeNull();
  });

  it("keeps organizer pages to organizers", () => {
    for (const path of ["/contests", "/contests/piano", "/judge-pool", "/works"]) {
      expect(redirectFor(path, "", user)).toBe("/my-contests");
      expect(redirectFor(path, "", owner)).toBeNull();
    }
  });
});

describe("afterSignIn", () => {
  it("goes to onboarding, then returnTo, then home", () => {
    expect(afterSignIn(newcomer, "/join/abc")).toBe("/onboarding?returnTo=%2Fjoin%2Fabc");
    expect(afterSignIn(user, "/join/abc")).toBe("/join/abc");
    expect(afterSignIn(owner, "")).toBe("/contests");
    expect(afterSignIn(null, "/settings")).toBe("/auth/login?returnTo=%2Fsettings");
  });
});

describe("password recovery", () => {
  it("reaches the new password form, even before onboarding", () => {
    expect(afterSignIn(user, "/auth/new-password")).toBe("/auth/new-password");
    expect(afterSignIn(newcomer, "/auth/new-password")).toBe("/auth/new-password");
    expect(redirectFor("/auth/new-password", "", newcomer)).toBeNull();
  });

  it("needs the session the link opens", () => {
    expect(redirectFor("/auth/new-password", "", null)).toBe("/auth/login");
  });
});

describe("safeReturnTo", () => {
  it("only accepts paths of this site", () => {
    expect(safeReturnTo("/settings?tab=1")).toBe("/settings?tab=1");
    for (const bad of ["//evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "/\t/evil.test", "", null, undefined]) {
      expect(safeReturnTo(bad)).toBe("");
    }
  });
});
