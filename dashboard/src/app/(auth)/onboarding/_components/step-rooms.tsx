"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { api, ApiError } from "@/lib/api";

interface RoomTypeRow {
  key: number;
  name: string;
  capacity: string;
  basePrice: string;
  roomCount: string;
  firstRoomNumber: string;
}

const STARTER_ROWS: RoomTypeRow[] = [
  { key: 1, name: "Standard", capacity: "2", basePrice: "2500", roomCount: "6", firstRoomNumber: "101" },
  { key: 2, name: "Deluxe", capacity: "2", basePrice: "4000", roomCount: "4", firstRoomNumber: "201" },
];

const isWhole = (v: string, min: number, max: number) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max;

function rowError(r: RoomTypeRow): string | null {
  if (!r.name.trim()) return "Name every room type.";
  if (!isWhole(r.capacity, 1, 20)) return `${r.name}: guests per room must be 1–20.`;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(r.basePrice) || Number(r.basePrice) <= 0) return `${r.name}: enter a nightly price.`;
  if (!isWhole(r.roomCount, 1, 200)) return `${r.name}: how many rooms (1–200)?`;
  if (!isWhole(r.firstRoomNumber, 1, 99_999)) return `${r.name}: enter the first room number, like 101.`;
  return null;
}

/** Room types and how many rooms of each — "101" × 6 creates 101–106. */
export function StepRooms({ onNext }: { onNext: () => void }) {
  const [rows, setRows] = React.useState(STARTER_ROWS);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const total = rows.reduce((sum, r) => sum + (isWhole(r.roomCount, 1, 200) ? Number(r.roomCount) : 0), 0);

  const update = (key: number, patch: Partial<RoomTypeRow>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function save() {
    const problem = rows.length === 0 ? "Add at least one room type, or skip." : rows.map(rowError).find(Boolean);
    if (problem) return setError(problem);
    setError(null);
    setBusy(true);
    try {
      await api.post("/api/onboarding/rooms", {
        roomTypes: rows.map((r) => ({
          name: r.name.trim(),
          capacity: Number(r.capacity),
          basePrice: r.basePrice,
          roomCount: Number(r.roomCount),
          firstRoomNumber: Number(r.firstRoomNumber),
        })),
      });
      onNext();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add the rooms. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error && <Alert variant="destructive">{error}</Alert>}
      <p className="text-sm text-muted-foreground">
        Add each kind of room you have, how many, and the first room number. You can rename, re-price or add rooms
        anytime later.
      </p>

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.key} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-center gap-2">
              <Input
                aria-label="Room type name"
                placeholder="Room type, e.g. Deluxe"
                value={r.name}
                onChange={(e) => update(r.key, { name: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove ${r.name || "room type"}`}
                onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}
              >
                <Trash2 />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  ["capacity", "Guests", "numeric"],
                  ["basePrice", "৳ / night", "decimal"],
                  ["roomCount", "Rooms", "numeric"],
                  ["firstRoomNumber", "First no.", "numeric"],
                ] as const
              ).map(([field, label, mode]) => (
                <label key={field} className="space-y-1 text-xs text-muted-foreground">
                  <span>{label}</span>
                  <Input inputMode={mode} value={r[field]} onChange={(e) => update(r.key, { [field]: e.target.value })} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setRows((all) => [
              ...all,
              {
                key: Date.now(),
                name: "",
                capacity: "2",
                basePrice: "",
                roomCount: "1",
                firstRoomNumber: String((all.length + 1) * 100 + 1),
              },
            ])
          }
        >
          <Plus /> Add room type
        </Button>
        <span className="text-sm text-muted-foreground">
          {total} room{total === 1 ? "" : "s"} in total
        </span>
      </div>

      <div className="flex gap-3">
        <Button type="button" variant="secondary" onClick={onNext}>
          Skip for now
        </Button>
        <Button type="button" fullWidth loading={busy} loadingText="Adding rooms…" onClick={save}>
          Add {total} room{total === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}
