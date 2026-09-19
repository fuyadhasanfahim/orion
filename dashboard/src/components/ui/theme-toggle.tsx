"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
} from "@/components/ui/dropdown";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

const noop = () => () => {};

/** `theme` is only known once mounted on the client — this avoids a hydration mismatch. */
function useMounted() {
  return React.useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  // Before mount, `theme` may already reflect the persisted value while the
  // server always rendered "system" — force "system" until mounted so the
  // hydrated markup matches the server-rendered markup exactly.
  const current = mounted ? (OPTIONS.find((o) => o.value === theme) ?? OPTIONS[2]) : OPTIONS[2];
  const Icon = current.icon;

  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label="Change theme"
          disabled={!mounted}
        >
          <Icon />
        </Button>
      </DropdownTrigger>
      <DropdownContent align="end">
        {OPTIONS.map((option) => (
          <DropdownItem
            key={option.value}
            onSelect={() => setTheme(option.value)}
            className={theme === option.value ? "text-accent" : undefined}
          >
            <option.icon />
            {option.label}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}
