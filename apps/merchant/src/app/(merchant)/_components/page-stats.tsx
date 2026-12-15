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
import { StatCard, StatGrid, StatGridSkeleton } from "@orion/ui/stat-card";
import { api } from "@orion/shared/api/client";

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
  const { data, isLoading } = useFrontDesk();
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard
        index={0}
        icon={LogIn}
        tone="accent"
        label="Arrivals today"
        value={data.arrivalsToday}
        hint="Not checked in yet"
      />
      <StatCard
        index={1}
        icon={LogOut}
        tone={data.overdueDepartures > 0 ? "warning" : "info"}
        label="Due out"
        value={data.departuresToday}
        hint={data.overdueDepartures > 0 ? `incl. ${data.overdueDepartures} overdue` : "Departing today"}
      />
      <StatCard
        index={2}
        icon={UserCheck}
        tone="success"
        label="In house"
        value={data.inHouse}
        hint={`of ${data.totalRooms} rooms`}
      />
      <StatCard index={3} icon={CalendarClock} label="Upcoming bookings" value={data.upcoming} />
    </StatGrid>
  );
}

/** Rooms + Housekeeping: room readiness at a glance. */
export function RoomStatCards() {
  const { data, isLoading } = useFrontDesk();
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard
        index={0}
        icon={Percent}
        tone="accent"
        label="Occupancy"
        value={data.occupancyPercent}
        format="percent"
        hint={`${data.inHouse} of ${data.totalRooms} rooms occupied`}
      />
      <StatCard index={1} icon={BedDouble} tone="success" label="Ready for guests" value={data.roomsReady} />
      <StatCard
        index={2}
        icon={Sparkles}
        tone="warning"
        label="Needs cleaning"
        value={data.roomsNeedCleaning}
      />
      <StatCard
        index={3}
        icon={Wrench}
        tone="destructive"
        label="Out of service"
        value={data.roomsOutOfService}
        hint={data.roomsInMaintenance > 0 ? `${data.roomsInMaintenance} in scheduled maintenance` : undefined}
      />
    </StatGrid>
  );
}

export function GuestStatCards() {
  const { data, isLoading } = useStats<GuestStats>("guests");
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard index={0} icon={Users} tone="accent" label="Total guests" value={data.totalGuests} />
      <StatCard
        index={1}
        icon={Repeat}
        tone="success"
        label="Returning guests"
        value={data.returningGuests}
        hint="More than one stay"
      />
      <StatCard index={2} icon={UserPlus} tone="info" label="New this month" value={data.newThisMonth} />
      <StatCard index={3} icon={UserCheck} label="In house now" value={data.inHouseGuests} />
    </StatGrid>
  );
}

export function BillingStatCards() {
  const { data, isLoading } = useStats<BillingStats>("billing");
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  const outstanding = Number(data.outstanding);
  return (
    <StatGrid>
      <StatCard index={0} icon={Wallet} tone="accent" label="Open folios" value={data.openFolios} />
      <StatCard
        index={1}
        icon={AlertTriangle}
        tone={outstanding > 0 ? "destructive" : "success"}
        label="Outstanding"
        value={outstanding}
        format="money"
        hint="Unpaid on folios and invoices"
      />
      <StatCard
        index={2}
        icon={CalendarPlus}
        tone="success"
        label="Collected this month"
        value={Number(data.collectedThisMonth)}
        format="money"
        hint="Payments minus refunds"
      />
      <StatCard index={3} icon={FileText} tone="info" label="Invoices this month" value={data.invoicesThisMonth} />
    </StatGrid>
  );
}

export function StaffStatCards() {
  const { data, isLoading } = useStats<StaffStats>("staff");
  if (isLoading) return <StatGridSkeleton />;
  if (!data) return null;
  return (
    <StatGrid>
      <StatCard index={0} icon={Users} tone="accent" label="Team members" value={data.totalStaff} />
      <StatCard
        index={1}
        icon={Shield}
        tone="info"
        label="Owners & managers"
        value={data.managers}
      />
      <StatCard index={2} icon={UserCheck} tone="success" label="Front desk" value={data.frontDesk} />
      <StatCard
        index={3}
        icon={Mail}
        tone="warning"
        label="Pending invitations"
        value={data.pendingInvitations}
      />
    </StatGrid>
  );
}
