"use client";

import * as React from "react";
import {
  Bed,
  Hotel,
  Mail,
  Plus,
  Search as SearchIcon,
  Settings,
  Trash2,
  User,
} from "lucide-react";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, EmailInput } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { SearchInput } from "@/components/ui/search-input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioItem } from "@/components/ui/radio";
import { Switch } from "@/components/ui/switch";
import { Avatar } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner, InlineLoading } from "@/components/ui/spinner";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
  DropdownTrigger,
} from "@/components/ui/dropdown";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ConfirmModal } from "@/components/ui/modal";
import { DataTable } from "@/components/ui/data-table";
import { Pagination } from "@/components/ui/pagination";
import { toast } from "@/components/ui/toast";
import { ThemeToggle } from "@/components/ui/theme-toggle";

const ROOM_TYPES = [
  { value: "standard", label: "Standard Room" },
  { value: "deluxe", label: "Deluxe Room" },
  { value: "suite", label: "Executive Suite" },
  { value: "penthouse", label: "Penthouse" },
];

type Reservation = {
  id: string;
  guest: string;
  room: string;
  status: string;
};

const RESERVATIONS: Reservation[] = [
  { id: "R-1042", guest: "Amara Chen", room: "204 · Deluxe", status: "confirmed" },
  { id: "R-1043", guest: "Diego Ruiz", room: "310 · Suite", status: "pending" },
  { id: "R-1044", guest: "Priya Nair", room: "118 · Standard", status: "cancelled" },
];

const features = tableFeatures({});
const columnHelper = createColumnHelper<typeof features, Reservation>();
const columns = columnHelper.columns([
  columnHelper.accessor("id", { header: "Reservation" }),
  columnHelper.accessor("guest", { header: "Guest" }),
  columnHelper.accessor("room", { header: "Room" }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: (info) => <StatusBadge status={info.getValue()} />,
  }),
]);

export function FoundationShowcase() {
  const [loading, setLoading] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [roomType, setRoomType] = React.useState<string | undefined>();
  const [comboRoom, setComboRoom] = React.useState<string | undefined>();
  const [page, setPage] = React.useState(3);
  const [showEmptyTable, setShowEmptyTable] = React.useState(false);

  const table = useTable({
    features,
    columns,
    data: showEmptyTable ? [] : RESERVATIONS,
  });

  const handleLoadingDemo = () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 1600);
  };

  return (
    <TooltipProvider>
      <div className="mx-auto max-w-5xl space-y-10 px-6 py-16 sm:px-10">
        <header className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-accent">
              <Hotel className="size-5" />
              <span className="text-sm font-medium tracking-wide uppercase">Orion</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Frontend foundation
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground">
              The reusable UI system Orion screens will be built from — buttons, inputs,
              overlays, tables and feedback states, in one consistent design language.
            </p>
          </div>
          <ThemeToggle />
        </header>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-muted-foreground">Buttons</h2>
          <Card>
            <CardContent className="flex flex-wrap items-center gap-3 pt-6">
              <Button>Save changes</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="destructive" icon={<Trash2 />}>
                Delete
              </Button>
              <Button variant="link">Link action</Button>
              <Button size="icon" variant="secondary" aria-label="Settings">
                <Settings />
              </Button>
              <Button loading={loading} loadingText="Saving…" onClick={handleLoadingDemo}>
                {loading ? "Saving" : "Trigger loading"}
              </Button>
              <Button disabled>Disabled</Button>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-muted-foreground">Status badges</h2>
          <Card>
            <CardContent className="flex flex-wrap items-center gap-2 pt-6">
              {["available", "occupied", "reserved", "cleaning", "maintenance", "pending", "confirmed", "cancelled", "active", "expired"].map(
                (s) => (
                  <StatusBadge key={s} status={s} />
                ),
              )}
              <Badge variant="outline">Outline</Badge>
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Guest details</CardTitle>
              <CardDescription>Form field composition, ready for React Hook Form.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormField label="Full name" required>
                <Input placeholder="Amara Chen" prefix={<User />} />
              </FormField>
              <FormField label="Email" description="Used for the booking confirmation.">
                <EmailInput placeholder="guest@example.com" prefix={<Mail />} />
              </FormField>
              <FormField label="Password" error="Must be at least 8 characters">
                <PasswordInput placeholder="••••••••" />
              </FormField>
              <FormField label="Room type" optional>
                <Select value={roomType} onValueChange={setRoomType}>
                  <SelectTrigger onClear={roomType ? () => setRoomType(undefined) : undefined}>
                    {ROOM_TYPES.find((r) => r.value === roomType)?.label ?? "Select a room type"}
                  </SelectTrigger>
                  <SelectContent>
                    {ROOM_TYPES.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Searchable room (combobox)">
                <Combobox options={ROOM_TYPES} value={comboRoom} onChange={setComboRoom} />
              </FormField>
              <FormField label="Notes">
                <Textarea placeholder="Late check-in requested…" />
              </FormField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Preferences</CardTitle>
              <CardDescription>Checkboxes, radio, switches and search.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <SearchInput placeholder="Search reservations, guests, rooms…" />
              <div className="flex items-center gap-2">
                <Checkbox id="housekeeping" defaultChecked />
                <label htmlFor="housekeeping" className="text-sm text-foreground">
                  Daily housekeeping
                </label>
              </div>
              <div className="flex items-center justify-between">
                <label htmlFor="notify" className="text-sm text-foreground">
                  Email notifications
                </label>
                <Switch id="notify" defaultChecked />
              </div>
              <RadioGroup defaultValue="king" className="flex gap-4">
                <div className="flex items-center gap-2">
                  <RadioItem value="king" id="king" />
                  <label htmlFor="king" className="text-sm text-foreground">King bed</label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioItem value="twin" id="twin" />
                  <label htmlFor="twin" className="text-sm text-foreground">Twin beds</label>
                </div>
              </RadioGroup>
              <Separator />
              <div className="flex items-center gap-3">
                <Avatar fallback="AC" status="online" />
                <Avatar fallback="DR" status="busy" />
                <Avatar fallback="PN" status="away" />
                <SimpleIconTooltip />
              </div>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">Reservations table</h2>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Checkbox checked={showEmptyTable} onCheckedChange={(v) => setShowEmptyTable(!!v)} />
                Show empty state
              </label>
              <Dropdown>
                <DropdownTrigger asChild>
                  <Button variant="outline" size="sm" icon={<Plus />}>
                    New
                  </Button>
                </DropdownTrigger>
                <DropdownContent align="end">
                  <DropdownLabel>Create</DropdownLabel>
                  <DropdownItem>
                    <Bed /> New reservation
                  </DropdownItem>
                  <DropdownItem>
                    <User /> New guest
                  </DropdownItem>
                  <DropdownSeparator />
                  <DropdownItem destructive onSelect={() => setConfirmOpen(true)}>
                    <Trash2 /> Clear all
                  </DropdownItem>
                </DropdownContent>
              </Dropdown>
            </div>
          </div>
          <DataTable
            table={table}
            emptyTitle="No reservations yet"
            emptyDescription="New bookings will show up here as they come in."
            emptyIcon={<SearchIcon />}
          />
          <Pagination page={page} pageCount={10} onPageChange={setPage} />
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-muted-foreground">Feedback & loading</h2>
          <Card>
            <CardContent className="space-y-4 pt-6">
              <Alert variant="info" title="Heads up">
                Rooms on the 3rd floor are under maintenance until Friday.
              </Alert>
              <Alert variant="success" title="Reservation confirmed">
                A confirmation email has been sent to the guest.
              </Alert>
              <Alert variant="warning" title="Payment pending">
                This booking will be released in 2 hours if unpaid.
              </Alert>
              <div className="flex flex-wrap items-center gap-6">
                <Spinner />
                <InlineLoading label="Refreshing availability…" />
                <div className="flex items-center gap-2">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3 w-32" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
              </div>
              <EmptyState
                icon={<SearchIcon />}
                title="No matching rooms"
                description="Try widening your date range or clearing filters."
                action={
                  <Button variant="secondary" size="sm">
                    Clear filters
                  </Button>
                }
              />
              <Button variant="secondary" onClick={() => toast.success("Reservation saved")}>
                Trigger toast
              </Button>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-4">
          <h2 className="text-sm font-medium text-muted-foreground">Tabs & dialogs</h2>
          <Card>
            <CardContent className="space-y-6 pt-6">
              <Tabs defaultValue="overview">
                <TabsList>
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="billing">Billing</TabsTrigger>
                  <TabsTrigger value="disabled" disabled>
                    Locked
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="overview" className="pt-4 text-sm text-muted-foreground">
                  Occupancy is at 82% for this week across all floors.
                </TabsContent>
                <TabsContent value="billing" className="pt-4 text-sm text-muted-foreground">
                  3 invoices are pending guest payment confirmation.
                </TabsContent>
              </Tabs>

              <div className="flex flex-wrap gap-3">
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="secondary">Open dialog</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>New reservation</DialogTitle>
                      <DialogDescription>
                        Header and footer stay fixed — only this body scrolls.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogBody className="space-y-4">
                      {Array.from({ length: 20 }).map((_, i) => (
                        <FormField key={i} label={`Field ${i + 1}`}>
                          <Input placeholder="Example value" />
                        </FormField>
                      ))}
                    </DialogBody>
                    <DialogFooter>
                      <DialogTrigger asChild>
                        <Button variant="secondary">Cancel</Button>
                      </DialogTrigger>
                      <Button>Create reservation</Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
                  Cancel reservation
                </Button>
              </div>
            </CardContent>
          </Card>
        </section>

        <ConfirmModal
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Cancel this reservation?"
          description="This can't be undone. The guest will be notified automatically."
          confirmText="Cancel reservation"
          destructive
          onConfirm={() => {
            setConfirmOpen(false);
            toast.success("Reservation cancelled");
          }}
        />
      </div>
    </TooltipProvider>
  );
}

function SimpleIconTooltip() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="Collapse sidebar">
          <Settings />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Settings</TooltipContent>
    </Tooltip>
  );
}
