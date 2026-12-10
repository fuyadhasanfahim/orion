"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ChevronDown, CircleUser, LogOut, Monitor, Moon, Settings, Sun, Wallet } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownRadioGroup,
  DropdownRadioItem,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import { signOut } from "@/lib/auth/client";

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const noop = () => () => {};
/** `theme` is only known on the client — avoids a hydration mismatch. */
function useMounted() {
  return React.useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

function ThemeSwitcher() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const current = mounted ? theme : undefined;
  const currentLabel = THEMES.find((option) => option.value === current)?.label;
  const activeLabel = current === "system" && resolvedTheme
    ? `System · ${resolvedTheme === "dark" ? "Dark" : "Light"}`
    : currentLabel;

  return (
    <>
      <DropdownLabel className="flex items-center justify-between gap-2">
        Appearance
        {activeLabel && <span className="text-foreground">{activeLabel}</span>}
      </DropdownLabel>
      <DropdownRadioGroup aria-label="Appearance" value={current} onValueChange={setTheme}>
        {THEMES.map(({ value, label, icon: Icon }) => (
          <DropdownRadioItem
            key={value}
            value={value}
            onSelect={(event) => event.preventDefault()}
          >
            <Icon aria-hidden="true" />
            {label}
          </DropdownRadioItem>
        ))}
      </DropdownRadioGroup>
    </>
  );
}

export function AccountMenu({
  name,
  email,
  billingHref,
  settingsHref,
  profileHref = "/profile",
}: {
  name: string;
  email: string;
  billingHref?: string;
  profileHref?: string;
  /** Omit where there's no settings page (Super Admin console). */
  settingsHref?: string;
}) {
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          aria-label="Account menu"
          className="group inline-flex h-11 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 outline-none transition-colors hover:bg-surface/70 focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-surface/70"
        >
          <Avatar fallback={initials(name)} size="sm" status="online" />
          <ChevronDown
            aria-hidden="true"
            className="size-3.5 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
          />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="max-h-(--radix-dropdown-menu-content-available-height) w-64 overflow-y-auto">
        <DropdownLabel className="space-y-0.5">
          <p className="truncate font-medium text-foreground">{name}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{email}</p>
        </DropdownLabel>
        <DropdownSeparator />
        <ThemeSwitcher />
        <DropdownSeparator />
        <DropdownItem asChild>
          <Link href={profileHref}>
            <CircleUser />
            Profile
          </Link>
        </DropdownItem>
        {billingHref && (
          <DropdownItem asChild>
            <Link href={billingHref}>
              <Wallet />
              Billing
            </Link>
          </DropdownItem>
        )}
        {settingsHref && (
          <DropdownItem asChild>
            <Link href={settingsHref}>
              <Settings />
              Settings
            </Link>
          </DropdownItem>
        )}
        <DropdownSeparator />
        <DropdownItem destructive onSelect={handleSignOut}>
          <LogOut />
          Sign out
        </DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}
