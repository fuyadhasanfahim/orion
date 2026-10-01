"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Merge } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import type { GuestListResponse, GuestProfile } from "./types";

interface Candidate {
  id: string;
  name: string;
  phone: string;
  email: string | null;
}

/**
 * Fold a duplicate profile into this guest: suggested duplicates first (same
 * name, email or ID), or search for any other guest.
 */
export function GuestMergeDialog({
  guest,
  onOpenChange,
  onMerged,
}: {
  /** The profile to keep; null = closed. */
  guest: GuestProfile | null;
  onOpenChange: (open: boolean) => void;
  onMerged: () => void;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [picked, setPicked] = React.useState<Candidate | null>(null);
  const [busy, setBusy] = React.useState(false);
  const debounced = useDebouncedValue(search, 300);

  const { data: suggestions, isLoading } = useQuery({
    queryKey: ["guests", guest?.id, "duplicates"],
    queryFn: () => api.get<{ guests: Candidate[] }>(`/api/guests/${guest!.id}/duplicates`),
    enabled: guest !== null,
  });
  const { data: results } = useQuery({
    queryKey: ["guests", "merge-search", debounced],
    queryFn: () => api.get<GuestListResponse>(`/api/guests?search=${encodeURIComponent(debounced)}&pageSize=8`),
    enabled: guest !== null && debounced.length >= 2,
  });

  const candidates: Candidate[] =
    debounced.length >= 2
      ? (results?.data ?? []).filter((g) => g.id !== guest?.id)
      : (suggestions?.guests ?? []);

  function close(open: boolean) {
    if (!open) {
      setSearch("");
      setPicked(null);
    }
    onOpenChange(open);
  }

  async function merge() {
    if (!guest || !picked) return;
    setBusy(true);
    try {
      const result = await api.post<{ movedReservations: number }>(`/api/guests/${guest.id}/merge`, {
        duplicateId: picked.id,
      });
      toast.success(`Merged — ${result.movedReservations} reservation(s) moved to ${guest.name}.`);
      await queryClient.invalidateQueries({ queryKey: ["guests"] });
      close(false);
      onMerged();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't merge these guests.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={guest !== null} onOpenChange={close}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Merge a duplicate</DialogTitle>
          <DialogDescription>
            Pick the duplicate profile. Its reservations move to {guest?.name}, any details {guest?.name} is missing
            are copied over, and the duplicate is deleted.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch("")}
            placeholder="Search by name, phone or email…"
          />
          <p className="text-xs font-medium text-muted-foreground">
            {debounced.length >= 2 ? "Search results" : "Suggested duplicates (same name, email or ID)"}
          </p>
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : candidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {debounced.length >= 2 ? "No other guests match." : "No likely duplicates found — search above."}
            </p>
          ) : (
            <ul role="listbox" aria-label="Duplicate guest" className="space-y-1.5">
              {candidates.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={picked?.id === c.id}
                    onClick={() => setPicked(c)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      picked?.id === c.id ? "border-accent bg-accent/10" : "border-border hover:bg-muted/50",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{c.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {c.phone}
                        {c.email ? ` · ${c.email}` : ""}
                      </span>
                    </span>
                    {picked?.id === c.id && <Badge variant="info">Duplicate</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {picked && guest && (
            <Alert variant="warning" title="This can't be undone">
              <span className="flex flex-wrap items-center gap-1.5">
                {picked.name} ({picked.phone}) <ArrowRight className="size-3.5" /> {guest.name} ({guest.phone})
              </span>
            </Alert>
          )}
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button icon={<Merge />} disabled={!picked} loading={busy} loadingText="Merging…" onClick={merge}>
            Merge into {guest?.name}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
