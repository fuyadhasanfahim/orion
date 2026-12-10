"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { BedDouble, Hotel, ShieldCheck, Sparkles } from "lucide-react";
import hotelReception from "@/assets/hotel-reception.webp";
import { cn } from "@/lib/utils";

const HIGHLIGHTS = [
  { icon: BedDouble, text: "Real-time rooms, reservations and housekeeping in one view" },
  { icon: ShieldCheck, text: "Role-based access built for owners, front desk and staff" },
  { icon: Sparkles, text: "A calm, premium workspace your team will actually enjoy" },
];

export function BrandPanel({ year }: { year: number }) {
  const showReception = usePathname() === "/sign-in";

  return (
    <div className={cn(
      "relative hidden h-full overflow-hidden lg:flex lg:flex-col lg:justify-between lg:p-14 xl:p-16",
      showReception ? "bg-neutral-950 text-white" : "bg-primary text-primary-foreground",
    )}>
      {showReception ? (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {/* Photo by Neon Wang: https://unsplash.com/photos/kfnWOD1Tbp8 */}
          <Image
            src={hotelReception}
            alt=""
            fill
            sizes="(min-width: 1024px) 60vw, 1px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-black/65" />
        </div>
      ) : (
        <>
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(60% 50% at 20% 10%, color-mix(in oklch, var(--accent) 35%, transparent), transparent 70%), radial-gradient(50% 40% at 90% 90%, color-mix(in oklch, var(--accent-2) 30%, transparent), transparent 70%)",
            }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.07]"
            style={{
              backgroundImage:
                "linear-gradient(color-mix(in oklch, var(--primary-foreground) 100%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklch, var(--primary-foreground) 100%, transparent) 1px, transparent 1px)",
              backgroundSize: "36px 36px",
            }}
            aria-hidden="true"
          />
        </>
      )}

      <div className="relative flex items-center gap-2.5">
        <Hotel className="size-7" />
        <span className="text-xl font-semibold tracking-tight">Orion</span>
      </div>

      <div className="relative max-w-lg space-y-10">
        <blockquote className="space-y-4">
          <p className="text-3xl leading-snug font-medium tracking-tight xl:text-4xl">
            &ldquo;Orion is the first system that feels like it was actually designed
            for how a hotel runs.&rdquo;
          </p>
          <footer className={cn("text-sm", showReception ? "text-white/90" : "text-primary-foreground/60")}>
            Diego Ruiz · Owner, The Aurelia Hotel
          </footer>
        </blockquote>

        <ul className="space-y-4">
          {HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3">
              <span className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                showReception ? "bg-white/10" : "bg-primary-foreground/10 glow-accent-sm",
              )}>
                <Icon className="size-4" />
              </span>
              <span className={cn("text-sm", showReception ? "text-white/90" : "text-primary-foreground/80")}>
                {text}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className={cn("relative text-xs", showReception ? "text-white/90" : "text-primary-foreground/40")}>
        © {year} Orion. Invitation-only hotel management.
      </p>
    </div>
  );
}
