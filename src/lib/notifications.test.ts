import { describe, expect, it } from "vitest";
import { invitationToken, notificationPath, timeAgo, type AppNotification } from "./notifications";

const make = (type: string, payload: AppNotification["payload"] = { contest_slug: "piano" }): AppNotification => ({
  id: "1", type, title: "", body: "", payload, read: false, created_at: "2026-12-18T10:00:00Z",
});

describe("notifications", () => {
  it("opens the page each kind is about", () => {
    expect(notificationPath(make("org_participant_enrolled"))).toBe("/contests/piano/inscriptions");
    expect(notificationPath(make("judge_invitation_accepted"))).toBe("/contests/piano");
    expect(notificationPath(make("round_started"))).toBe("/my-contests/piano");
    expect(notificationPath(make("judge_invitation"))).toBeNull();
    expect(notificationPath(make("round_started", null))).toBeNull();
  });

  it("only offers to answer invitations that carry a token", () => {
    expect(invitationToken(make("judge_invitation", { invitation_token: "t" }))).toBe("t");
    expect(invitationToken(make("judge_invitation", {}))).toBeNull();
    expect(invitationToken(make("round_started", { invitation_token: "t" }))).toBeNull();
  });

  it("says how long ago", () => {
    const at = (iso: string) => timeAgo("2026-12-18T10:00:00Z", new Date(iso).getTime());
    expect(at("2026-12-18T10:00:30Z")).toBe("Ahora");
    expect(at("2026-12-18T10:05:00Z")).toBe("Hace 5 min");
    expect(at("2026-12-18T13:00:00Z")).toBe("Hace 3 h");
    expect(at("2026-12-19T11:00:00Z")).toBe("Hace 1 día");
  });
});
