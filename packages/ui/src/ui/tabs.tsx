"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { motion } from "framer-motion";
import { cn } from "@orion/shared/utils";

interface TabsContextValue {
  value?: string;
  indicatorId: string;
}

const TabsContext = React.createContext<TabsContextValue | null>(null);

export function Tabs({
  value,
  defaultValue,
  onValueChange,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const indicatorId = React.useId();
  const [uncontrolledValue, setUncontrolledValue] = React.useState(defaultValue);
  const activeValue = value ?? uncontrolledValue;

  return (
    <TabsContext.Provider value={{ value: activeValue, indicatorId }}>
      <TabsPrimitive.Root
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          setUncontrolledValue(next);
          onValueChange?.(next);
        }}
        {...props}
      />
    </TabsContext.Provider>
  );
}

export function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-muted p-1",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  children,
  value,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const ctx = React.useContext(TabsContext);
  const isActive = ctx?.value === value;

  return (
    <TabsPrimitive.Trigger
      value={value}
      className={cn(
        // `isolate` gives each trigger its own stacking context, so the -z-10
        // indicator sits behind the label but still above TabsList's
        // background — without it the pill rendered underneath the strip and
        // the active tab looked unselected.
        "relative isolate inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none transition-colors",
        "hover:text-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:pointer-events-none disabled:opacity-50",
        "data-[state=active]:text-foreground",
        "[&_svg]:size-4",
        className,
      )}
      {...props}
    >
      {isActive && (
        // Solid raised pill (shadcn-style): --tab-active is lighter than the
        // muted strip in both themes, plus a hairline border and soft shadow. Slides between tabs via the shared layoutId.
        <motion.span
          layoutId={ctx ? `${ctx.indicatorId}-indicator` : undefined}
          className="absolute inset-0 -z-10 rounded-md border border-border bg-tab-active shadow-sm"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      {children}
    </TabsPrimitive.Trigger>
  );
}

export function TabsContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content className={cn("outline-none", className)} {...props} asChild>
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.15, ease: "easeOut" }}
      >
        {children}
      </motion.div>
    </TabsPrimitive.Content>
  );
}
