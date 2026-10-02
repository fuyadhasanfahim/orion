"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  CalendarPlus,
  FileText,
  LogIn,
  LogOut,
  Mail,
  Percent,
  Repeat,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { StatCard, StatGrid, StatGridSkeleton } from "@/components/ui/stat-card";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n/provider";

// Headline stat cards for each page, backed by /api/stats/* (server-side
// counts — guests/staff are paginated, so the browser can't count them).
// Every mutation that changes these invalidates the ["stats"] prefix.
export const STATS_QUERY_KEY = ["stats"] as const;

interface FrontDeskStats {
  arrivalsToday: number;
  departuresToday: number;
  overdueDepartures: number;
  inHouse: number;
  upcoming: number;
  totalRooms: number;
  occupancyPercent: number;
  roomsReady: number;
  roomsNeedCleaning: number;
  roomsOutOfService: number;
  roomsInMaintenance: number;
}

interface GuestStats {
  totalGuests: number;
  returningGuests: number;
  newThisMonth: number;
  inHouseGuests: number;
}

interface BillingStats {
  openFolios: number;
  outstanding: string;
  collectedThisMonth: string;
  invoicesThisMonth: number;
}

interface StaffStats {
  totalStaff: number;
  managers: number;
  frontDesk: number;
  pendingInvitations: number;
}

function useStats<T>(name: string) {
  return useQuery({
    queryKey: [...STATS_QUERY_KEY, name],
    queryFn: () => api.get<T>(`/api/stats/${name}`),
  });
}

// Stats are a garnish on top of each page's real content — if they fail,
// the page still works, so render nothing rather than an error block.
function useFrontDesk() {
  return useStats<FrontDeskStats>("front-desk");
}

/** Overview + Reservations: today's front-desk picture. */
export function FrontDeskStatCards() {
  const t = useT();
  const { data, isLoading } = useFrontDesk();
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard
        index={0}
        icon={LogIn}
        tone="accent"
        label={t("Arrivals today")}
        value={data.arrivalsToday}
        hint={t("Not checked in yet")}
      />
      <StatCard
        index={1}
        icon={LogOut}
        tone={data.overdueDepartures > 0 ? "warning" : "info"}
        label={t("Due out")}
        value={data.departuresToday}
        hint={
          data.overdueDepartures > 0
            ? t("incl. {count} overdue", { count: data.overdueDepartures })
            : t("Departing today")
        }
      />
      <StatCard
        index={2}
        icon={UserCheck}
        tone="success"
        label={t("In house")}
        value={data.inHouse}
        hint={t("of {count} rooms", { count: data.totalRooms })}
      />
      <StatCard index={3} icon={CalendarClock} label={t("Upcoming bookings")} value={data.upcoming} />
    </StatGrid>
  );
}

/** Rooms + Housekeeping: room readiness at a glance. */
export function RoomStatCards() {
  const t = useT();
  const { data, isLoading } = useFrontDesk();
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard
        index={0}
        icon={Percent}
        tone="accent"
        label={t("Occupancy")}
        value={data.occupancyPercent}
        format="percent"
        hint={t("{inHouse} of {total} rooms occupied", { inHouse: data.inHouse, total: data.totalRooms })}
      />
      <StatCard index={1} icon={BedDouble} tone="success" label={t("Ready for guests")} value={data.roomsReady} />
      <StatCard
        index={2}
        icon={Sparkles}
        tone="warning"
        label={t("Needs cleaning")}
        value={data.roomsNeedCleaning}
      />
      <StatCard
        index={3}
        icon={Wrench}
        tone="destructive"
        label={t("Out of service")}
        value={data.roomsOutOfService}
        hint={
          data.roomsInMaintenance > 0
            ? t("{count} in scheduled maintenance", { count: data.roomsInMaintenance })
            : undefined
        }
      />
    </StatGrid>
  );
}

export function GuestStatCards() {
  const t = useT();
  const { data, isLoading } = useStats<GuestStats>("guests");
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard index={0} icon={Users} tone="accent" label={t("Total guests")} value={data.totalGuests} />
      <StatCard
        index={1}
        icon={Repeat}
        tone="success"
        label={t("Returning guests")}
        value={data.returningGuests}
        hint={t("More than one stay")}
      />
      <StatCard index={2} icon={UserPlus} tone="info" label={t("New this month")} value={data.newThisMonth} />
      <StatCard index={3} icon={UserCheck} label={t("In house now")} value={data.inHouseGuests} />
    </StatGrid>
  );
}

export function BillingStatCards() {
  const t = useT();
  const { data, isLoading } = useStats<BillingStats>("billing");
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  const outstanding = Number(data.outstanding);
  return (
    <StatGrid>
      <StatCard index={0} icon={Wallet} tone="accent" label={t("Open folios")} value={data.openFolios} />
      <StatCard
        index={1}
        icon={AlertTriangle}
        tone={outstanding > 0 ? "destructive" : "success"}
        label={t("Outstanding")}
        value={outstanding}
        format="money"
        hint={t("Unpaid on folios and invoices")}
      />
      <StatCard
        index={2}
        icon={CalendarPlus}
        tone="success"
        label={t("Collected this month")}
        value={Number(data.collectedThisMonth)}
        format="money"
        hint={t("Payments minus refunds")}
      />
      <StatCard index={3} icon={FileText} tone="info" label={t("Invoices this month")} value={data.invoicesThisMonth} />
    </StatGrid>
  );
}

export function StaffStatCards() {
  const t = useT();
  const { data, isLoading } = useStats<StaffStats>("staff");
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard index={0} icon={Users} tone="accent" label={t("Team members")} value={data.totalStaff} />
      <StatCard
        index={1}
        icon={Shield}
        tone="info"
        label={t("Owners & managers")}
        value={data.managers}
      />
      <StatCard index={2} icon={UserCheck} tone="success" label={t("Front desk")} value={data.frontDesk} />
      <StatCard
        index={3}
        icon={Mail}
        tone="warning"
        label={t("Pending invitations")}
        value={data.pendingInvitations}
      />
    </StatGrid>
  );
}
