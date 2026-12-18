"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Icon } from "@/components/icon";
import { ChevronLeftIcon } from "@/components/icons/chevron-left-icon";
import { ChevronsUpDownIcon } from "@/components/icons/chevrons-up-down-icon";
import { LogOutIcon } from "@/components/icons/log-out-icon";
import { MenuIcon } from "@/components/icons/menu-icon";
import { SearchIcon } from "@/components/icons/search-icon";
import { SettingsIcon } from "@/components/icons/settings-icon";
import type { AnimatedIconHandle } from "@/components/icons/types";
import { navSections, type NavItem } from "@/components/shell/nav-items";
import { SearchDialog } from "@/components/shell/search-dialog";
import { saveSidebarCollapsed } from "@/components/shell/sidebar-state";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UserAvatar } from "@/components/user-avatar";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";
import { BRAND_LOGO_URL } from "~~/shared/brand-assets";

const noop = () => () => {};
const useModKey = () =>
  useSyncExternalStore(noop, () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"), () => "⌘");

/** Text that fades out when the sidebar collapses. It stays in the DOM for screen readers. */
const fade = (collapsed: boolean) =>
  cn("whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none", collapsed && "opacity-0");

/** Label to the right of an icon, only while the sidebar is collapsed. */
function RailTip({ label, show, children }: { label: ReactNode; show: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Radix does not report the close while the tooltip is forced shut: without
  // this, every link brushed past would pop up at once on collapsing.
  const [prevShow, setPrevShow] = useState(show);
  if (prevShow !== show) {
    setPrevShow(show);
    setOpen(false);
  }
  return (
    <Tooltip open={show && open} onOpenChange={(next) => setOpen(show && next)}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>{label}</TooltipContent>
    </Tooltip>
  );
}

function NavLink({ item, collapsed, badge, onNavigate }: { item: NavItem; collapsed: boolean; badge?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  const iconRef = useRef<AnimatedIconHandle>(null);
  const { icon } = item;
  return (
    <RailTip label={badge ? `${item.label} · ${badge}` : item.label} show={collapsed}>
      <Link
        href={item.href}
        onClick={onNavigate}
        onMouseEnter={() => iconRef.current?.startAnimation()}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex h-9 items-center gap-3 overflow-hidden rounded-xl px-3 text-sm transition-colors",
          collapsed ? "w-10" : "w-full",
          active ? "bg-primary/12 font-medium text-primary" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
        )}
      >
        <span className="flex shrink-0">
          {"animated" in icon
            ? <Icon as={icon.animated} ref={iconRef} trigger="manual" size={17} strokeWidth={1.6} />
            : <icon.lucide aria-hidden size={17} strokeWidth={1.6} />}
        </span>
        <span className={cn("flex-1", fade(collapsed))}>{item.label}</span>
        {badge && <span className={cn("text-xs text-muted-foreground tabular-nums", fade(collapsed))}>{badge}</span>}
      </Link>
    </RailTip>
  );
}

function SearchButton({ collapsed, onOpen }: { collapsed: boolean; onOpen: () => void }) {
  const mod = useModKey();
  return (
    <RailTip label={`Buscar · ${mod} K`} show={collapsed}>
      <button
        type="button"
        onClick={onOpen}
        aria-keyshortcuts="Meta+K Control+K"
        className={cn(
          "flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-xl border bg-foreground/[0.04] px-3 text-sm text-muted-foreground transition-colors hover:text-foreground",
          collapsed ? "w-10" : "w-full",
        )}
      >
        <Icon as={SearchIcon} size={16} className="shrink-0" />
        <span className={cn("flex-1 text-left", fade(collapsed))}>Buscar…</span>
        <kbd aria-hidden className={cn("rounded-md border bg-foreground/[0.04] px-1.5 py-0.5 font-sans text-[0.7rem]", fade(collapsed))}>{mod} K</kbd>
      </button>
    </RailTip>
  );
}

function CollapseToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const mod = useModKey();
  const label = collapsed ? "Expandir menú" : "Contraer menú";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onToggle}
          aria-label={label}
          aria-expanded={!collapsed}
          aria-controls="app-sidebar"
          aria-keyshortcuts="Meta+B Control+B"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground"
        >
          <span className={cn("flex transition-transform duration-200 motion-reduce:transition-none", collapsed && "rotate-180")}>
            <Icon as={ChevronLeftIcon} size={17} strokeWidth={1.6} />
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side={collapsed ? "right" : "bottom"} sideOffset={collapsed ? 10 : 4}>{label} · {mod} B</TooltipContent>
    </Tooltip>
  );
}

function UserMenu({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { session, profile, viewer, signOut } = useAuth();
  const name = profile?.full_name || session?.user.email || "";
  const role = viewer?.isOrgOwner ? "Organización" : "Participante o jurado";
  const avatar = <UserAvatar seed={session?.user.id ?? ""} src={profile?.avatar_url} size={36} />;
  return (
    <DropdownMenu>
      <RailTip label={name} show={collapsed}>
        <DropdownMenuTrigger asChild>
          {collapsed ? (
            <button type="button" aria-label={`${name}, ${role}`} className="flex size-10 items-center justify-center rounded-full transition-colors hover:bg-sidebar-accent">
              {avatar}
            </button>
          ) : (
            <button type="button" className="flex w-full items-center gap-3 rounded-xl border bg-card/60 p-2 text-left hover:bg-sidebar-accent">
              {avatar}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{name}</span>
                <span className="block truncate text-xs text-muted-foreground">{role}</span>
              </span>
              <Icon as={ChevronsUpDownIcon} size={15} className="text-muted-foreground" />
            </button>
          )}
        </DropdownMenuTrigger>
      </RailTip>
      <DropdownMenuContent side={collapsed ? "right" : "top"} align={collapsed ? "end" : "start"} sideOffset={collapsed ? 10 : 4} className="w-56">
        <DropdownMenuLabel className="truncate">{session?.user.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings" onClick={onNavigate}><Icon as={SettingsIcon} size={15} /> Mi perfil</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <Icon as={LogOutIcon} size={15} /> Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarBody({ collapsed = false, onToggleCollapsed, onNavigate, onSearch }: {
  collapsed?: boolean;
  /** Desktop only. */
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
  onSearch: () => void;
}) {
  const { viewer, organization } = useAuth();
  const isOrgOwner = !!viewer?.isOrgOwner;
  const balance = useApi<{ organization: { ticket_balance: number } }>(isOrgOwner ? "/api/billing/balance" : null);
  const tickets = balance.data?.organization.ticket_balance;
  return (
    <div className="flex h-full flex-col gap-4">
      <div className={cn("flex gap-1 pt-1", collapsed ? "w-10 flex-col items-center gap-2" : "items-center")}>
        <Link
          href={isOrgOwner ? "/contests" : "/my-contests"}
          onClick={onNavigate}
          aria-label={collapsed ? "ContestManager, inicio" : undefined}
          className={cn("flex min-w-0 items-center gap-2.5 px-1", collapsed ? "w-10 overflow-hidden" : "flex-1")}
        >
          {/* The logo is drawn for dark backgrounds. */}
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950">
            {/* eslint-disable-next-line @next/next/no-img-element -- already sized, served from public Storage */}
            <img src={BRAND_LOGO_URL} alt="" width={28} height={28} className="size-7 object-contain" />
          </span>
          <span className={cn("min-w-0 leading-tight", fade(collapsed))}>
            <span className="block truncate text-sm font-semibold">ContestManager</span>
            {organization && <span className="block truncate text-xs text-muted-foreground">{organization.name}</span>}
          </span>
        </Link>
        {onToggleCollapsed && <CollapseToggle collapsed={collapsed} onToggle={onToggleCollapsed} />}
      </div>
      <SearchButton collapsed={collapsed} onOpen={onSearch} />
      <nav className="grid gap-4" aria-label="Principal">
        {navSections(isOrgOwner).map((section) => (
          <div key={section.label} className="grid gap-0.5">
            <p aria-hidden={collapsed || undefined} className={cn("px-3 pb-1 text-xs text-muted-foreground", fade(collapsed))}>{section.label}</p>
            {section.items.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                collapsed={collapsed}
                onNavigate={onNavigate}
                badge={item.href === "/billing" && tickets !== undefined ? `${tickets} tickets` : undefined}
              />
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto">
        <UserMenu collapsed={collapsed} onNavigate={onNavigate} />
      </div>
    </div>
  );
}

export function AppNav({ defaultCollapsed, mobileActions }: { defaultCollapsed: boolean; mobileActions: ReactNode }) {
  const { viewer } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") setSearchOpen((open) => !open);
      // In a rich text editor ⌘B is bold.
      else if (key === "b" && !(event.target instanceof HTMLElement && event.target.isContentEditable)) setCollapsed((value) => !value);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => saveSidebarCollapsed(collapsed), [collapsed]);

  return (
    <>
      <aside
        id="app-sidebar"
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 overflow-x-hidden overflow-y-auto bg-sidebar p-3 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:block",
          collapsed ? "w-16" : "w-64",
        )}
      >
        {/* Fixed width: while it animates the content is clipped, not laid out again. */}
        <div className="h-full w-58">
          <SidebarBody collapsed={collapsed} onToggleCollapsed={() => setCollapsed(!collapsed)} onSearch={() => setSearchOpen(true)} />
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b bg-sidebar/95 px-4 py-2 backdrop-blur lg:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Abrir menú"><Icon as={MenuIcon} size={20} /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 bg-sidebar p-3 pt-10" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Menú</SheetTitle>
            <SidebarBody
              onNavigate={() => setMenuOpen(false)}
              onSearch={() => {
                setMenuOpen(false);
                setSearchOpen(true);
              }}
            />
          </SheetContent>
        </Sheet>
        <span className="truncate font-semibold">ContestManager</span>
        <div className="ml-auto">{mobileActions}</div>
      </header>
      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} isOrgOwner={!!viewer?.isOrgOwner} />
    </>
  );
}
