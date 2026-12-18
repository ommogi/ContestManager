import type { ComponentType, Ref } from "react";
import { Music2, Trophy, type LucideIcon } from "lucide-react";
import { CalendarDaysIcon } from "@/components/icons/calendar-days-icon";
import { GridIcon } from "@/components/icons/grid-icon";
import { SettingsIcon } from "@/components/icons/settings-icon";
import type { AnimatedIconHandle, AnimatedIconProps } from "@/components/icons/types";
import { UsersIcon } from "@/components/icons/users-icon";
import { WalletIcon } from "@/components/icons/wallet-icon";

type AnimatedIcon = ComponentType<AnimatedIconProps & { ref?: Ref<AnimatedIconHandle> }>;
/** Snapicon, or lucide where the free Snapicon set has nothing. */
export type NavIcon = { animated: AnimatedIcon } | { lucide: LucideIcon };
export type NavItem = { href: string; label: string; icon: NavIcon };
export type NavSection = { label: string; items: NavItem[] };

const summary: NavItem = { href: "/dashboard", label: "Resumen", icon: { animated: GridIcon } };
const settings: NavItem = { href: "/settings", label: "Configuración", icon: { animated: SettingsIcon } };

const ORGANIZER: NavSection[] = [
  {
    label: "Organización",
    items: [
      summary,
      { href: "/contests", label: "Mis concursos", icon: { lucide: Trophy } },
      { href: "/judge-pool", label: "Jurados", icon: { animated: UsersIcon } },
      { href: "/works", label: "Obras", icon: { lucide: Music2 } },
      { href: "/calendar", label: "Calendario", icon: { animated: CalendarDaysIcon } },
    ],
  },
  { label: "Cuenta", items: [{ href: "/billing", label: "Facturación", icon: { animated: WalletIcon } }, settings] },
];

const MEMBER: NavSection[] = [
  {
    label: "Concursos",
    items: [
      summary,
      { href: "/my-contests", label: "Mis concursos", icon: { lucide: Trophy } },
      { href: "/my-calendar", label: "Mi calendario", icon: { animated: CalendarDaysIcon } },
    ],
  },
  { label: "Cuenta", items: [settings] },
];

export const navSections = (isOrgOwner: boolean) => (isOrgOwner ? ORGANIZER : MEMBER);
