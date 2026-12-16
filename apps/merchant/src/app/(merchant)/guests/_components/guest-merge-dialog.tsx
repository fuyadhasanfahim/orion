"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Merge } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Combobox } from "@orion/ui/combobox";
import { FormField } from "@orion/ui/form-field";
import { Alert } from "@orion/ui/alert";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orion/ui/dialog";
import { toast } from "@orion/ui/toast";
import { api, ApiError } from "@orion/shared/api/client";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";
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
  const term = search.trim().slice(0, 200);
  const debounced = useDebouncedValue(term, 300);

  const suggestions = useQuery({
    queryKey: ["guests", guest?.id, "duplicates"],
    queryFn: () => api.get<{ guests: Candidate[] }>(`/api/guests/${guest!.id}/duplicates`),
    enabled: guest !== null,
  });
  const results = useQuery({
    queryKey: ["guests", "merge-search", debounced],
    queryFn: () => api.get<GuestListResponse>(`/api/guests?search=${encodeURIComponent(debounced)}&pageSize=8`),
    enabled: guest !== null && term === debounced && debounced.length >= 2,
  });

  const matches = term.length >= 2 ? results : suggestions;
  const searching = (term.length >= 2 && term !== debounced) || matches.isFetching;
  const candidates: Candidate[] = searching
    ? []
    : (term.length >= 2 ? results.data?.data ?? [] : suggestions.data?.guests ?? [])
        .filter((candidate) => candidate.id !== guest?.id);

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
          <FormField
            label="Duplicate guest"
            description="Suggested duplicates appear first. Enter at least two characters to search all guests."
            required
          >
            <Combobox
              value={picked?.id}
              selectedLabel={picked?.name}
              onChange={(value) => setPicked(candidates.find((candidate) => candidate.id === value) ?? null)}
              onSearchChange={setSearch}
              searching={searching}
              options={candidates.map((candidate) => ({
                value: candidate.id,
                label: candidate.name,
                description: [candidate.phone, candidate.email].filter(Boolean).join(" · "),
              }))}
              placeholder="Choose a duplicate profile"
              searchPlaceholder="Search by name, phone or email…"
              emptyText={matches.isError
                ? "Couldn't load guests. Try searching again."
                : term.length >= 2 ? "No other guests match." : "No suggested duplicates."}
              disabled={busy}
              modal
            />
          </FormField>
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
