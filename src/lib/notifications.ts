export type AppNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  read: boolean;
  created_at: string;
};

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Token of an invitation that can be answered from the notification itself. */
export const invitationToken = (n: AppNotification) =>
  n.type === "judge_invitation" ? text(n.payload?.invitation_token) : null;

/** Page a notification is about, or null if there is none to open. */
export function notificationPath(n: AppNotification): string | null {
  const slug = text(n.payload?.contest_slug);
  if (!slug) return null;
  switch (n.type) {
    case "org_participant_enrolled":
    case "org_participant_unenrolled":
      return `/contests/${slug}/inscriptions`;
    case "judge_assigned":
    case "judge_invitation_accepted":
    case "judge_invitation_rejected":
      return `/contests/${slug}`;
    case "judge_invitation":
      return null;
    default:
      return `/my-contests/${slug}`;
  }
}

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "Ahora";
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Hace ${days} ${days === 1 ? "día" : "días"}`;
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}
