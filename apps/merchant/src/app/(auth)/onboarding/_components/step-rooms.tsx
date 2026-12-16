"use client";

import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@orion/ui/button";
import { Input } from "@orion/ui/input";
import { Textarea } from "@orion/ui/textarea";
import { Combobox } from "@orion/ui/combobox";
import { FormField } from "@orion/ui/form-field";
import { Alert } from "@orion/ui/alert";
import { api, ApiError } from "@orion/shared/api/client";

interface RoomType {
  id: string;
  name: string;
  capacity: string;
  basePrice: string;
}

interface RoomGroup {
  id: string;
  floor: string;
  typeId: string;
  naming: "sequence" | "custom";
  count: string;
  firstNumber: string;
  labels: string;
}

const INITIAL_TYPE: RoomType = { id: "standard", name: "Standard", capacity: "2", basePrice: "2500" };

function roomGroup(id: string, floor: number, typeId: string): RoomGroup {
  return { id, floor: String(floor), typeId, naming: floor < 0 ? "custom" : "sequence", count: "1", firstNumber: "", labels: "" };
}

const ROOM_NUMBERING_OPTIONS = [
  { value: "sequence", label: "Sequential numbers" },
  { value: "custom", label: "Custom room labels" },
];

const isWhole = (value: string, min: number, max: number) =>
  /^-?\d+$/.test(value) && Number(value) >= min && Number(value) <= max;

function defaultFirstNumber(floor: string) {
  return isWhole(floor, 0, 200) ? String(Number(floor) * 100 + 1) : "";
}

function roomLabels(group: RoomGroup) {
  if (group.naming === "custom") return group.labels.split(/[,\n]/).map((label) => label.trim()).filter(Boolean);
  const first = group.firstNumber || defaultFirstNumber(group.floor);
  if (!isWhole(group.count, 1, 200) || !isWhole(first, 1, 99_999)) return [];
  return Array.from({ length: Number(group.count) }, (_, index) => String(Number(first) + index).padStart(first.length, "0"));
}

export function StepRooms({ onNext }: { onNext: () => void }) {
  const nextId = useRef(1);
  const [types, setTypes] = useState([INITIAL_TYPE]);
  const [groups, setGroups] = useState([{ ...roomGroup("first", 1, INITIAL_TYPE.id), count: "6" }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const previews = groups.map((group) => ({ group, labels: roomLabels(group) }));
  const total = previews.reduce((sum, { labels }) => sum + labels.length, 0);
  const typeOptions = types.map((type) => ({ value: type.id, label: type.name.trim() || "Unnamed room type" }));

  function updateType(id: string, patch: Partial<RoomType>) {
    setTypes((current) => current.map((type) => type.id === id ? { ...type, ...patch } : type));
  }

  function updateGroup(id: string, patch: Partial<RoomGroup>) {
    setGroups((current) => current.map((group) => group.id === id ? { ...group, ...patch } : group));
  }

  function addFloor() {
    const floors = groups.filter(({ floor }) => isWhole(floor, -5, 200)).map(({ floor }) => Number(floor));
    const nextFloor = Math.min(Math.max(0, ...floors) + 1, 200);
    setGroups([...groups, roomGroup(String(nextId.current++), nextFloor, types[0].id)]);
  }

  async function save() {
    if (groups.length === 0) return setError("Add a floor with rooms, or skip this step.");
    const seen = new Set<string>();
    const roomsByType = new Map<string, { roomNumber: string; floor: number }[]>();
    for (const { group, labels } of previews) {
      if (!isWhole(group.floor, -5, 200)) return setError("Enter a floor between -5 and 200. Use 0 for ground floor.");
      if (!labels.length) return setError(`Floor ${group.floor}: enter room labels or a valid starting number and count.`);
      const rooms = roomsByType.get(group.typeId) ?? [];
      if (rooms.length + labels.length > 200) return setError("Add up to 200 rooms per room type during setup.");
      for (const roomNumber of labels) {
        if (roomNumber.length > 20) return setError(`Floor ${group.floor}: room labels can have up to 20 characters.`);
        if (seen.has(roomNumber)) return setError(`Room ${roomNumber} appears twice. Use a unique label for each room.`);
        seen.add(roomNumber);
        rooms.push({ roomNumber, floor: Number(group.floor) });
      }
      roomsByType.set(group.typeId, rooms);
    }

    const roomTypes = [];
    const typeNames = new Set<string>();
    for (const type of types) {
      const rooms = roomsByType.get(type.id);
      if (!rooms) continue;
      const name = type.name.trim();
      if (!name || name.length > 80) return setError("Enter a name of up to 80 characters for each room type.");
      if (typeNames.has(name)) return setError(`Room type ${name} is listed twice. Use the same room type across floors.`);
      if (!isWhole(type.capacity, 1, 20)) return setError(`${name}: guests per room must be 1–20.`);
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(type.basePrice) || Number(type.basePrice) <= 0) {
        return setError(`${name}: enter a nightly price.`);
      }
      typeNames.add(name);
      roomTypes.push({ name, capacity: Number(type.capacity), basePrice: type.basePrice, rooms });
    }

    setError(null);
    setBusy(true);
    try {
      await api.post("/api/onboarding/rooms", { roomTypes });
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
      <fieldset disabled={busy} className="space-y-5">
        <section className="space-y-2" aria-label="Room types">
          <h2 className="font-semibold">Room types</h2>
          <p className="text-sm text-muted-foreground">Set the guest capacity and nightly rate for each type you use.</p>
          {types.map((type) => (
            <div key={type.id} className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3">
              <FormField label="Room type name" className="col-span-2">
                <Input maxLength={80} value={type.name} onChange={(e) => updateType(type.id, { name: e.target.value })} />
              </FormField>
              <FormField label="Guests per room">
                <Input inputMode="numeric" value={type.capacity} onChange={(e) => updateType(type.id, { capacity: e.target.value })} />
              </FormField>
              <FormField label="Nightly rate (৳)">
                <Input inputMode="decimal" value={type.basePrice} onChange={(e) => updateType(type.id, { basePrice: e.target.value })} />
              </FormField>
              {types.length > 1 && !groups.some((group) => group.typeId === type.id) && (
                <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setTypes(types.filter((item) => item.id !== type.id))}>
                  <Trash2 /> Remove room type
                </Button>
              )}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" disabled={types.length >= 10} onClick={() => setTypes([...types, { id: String(nextId.current++), name: "", capacity: "2", basePrice: "" }])}>
            <Plus /> Add room type
          </Button>
        </section>

        <section className="space-y-2" aria-label="Rooms by floor">
          <h2 className="font-semibold">Rooms by floor</h2>
          <p className="text-sm text-muted-foreground">Use 0 for ground floor. Add another group on the same floor if it has a different room type.</p>
          {previews.map(({ group, labels }) => (
            <div key={group.id} className="grid grid-cols-2 gap-2 rounded-lg border border-border p-3">
              <FormField label="Floor">
                <Input type="number" min={-5} max={200} value={group.floor} onChange={(e) => updateGroup(group.id, { floor: e.target.value })} />
              </FormField>
              <FormField label="Room type">
                <Combobox options={typeOptions} value={group.typeId} disabled={busy} clearable={false} onChange={(value) => value && updateGroup(group.id, { typeId: value })} />
              </FormField>
              <FormField label="Room naming" className="col-span-2">
                <Combobox options={ROOM_NUMBERING_OPTIONS} value={group.naming} disabled={busy} clearable={false} onChange={(value) => updateGroup(group.id, { naming: value === "custom" ? "custom" : "sequence" })} />
              </FormField>
              {group.naming === "sequence" ? (
                <>
                  <FormField label="How many rooms?">
                    <Input inputMode="numeric" value={group.count} onChange={(e) => updateGroup(group.id, { count: e.target.value })} />
                  </FormField>
                  <FormField label="First room number">
                    <Input inputMode="numeric" placeholder={defaultFirstNumber(group.floor) || "101"} value={group.firstNumber} onChange={(e) => updateGroup(group.id, { firstNumber: e.target.value })} />
                  </FormField>
                </>
              ) : (
                <FormField label="Room labels" description="Separate labels with commas or use one per line." className="col-span-2">
                  <Textarea rows={2} placeholder="3A, 3B, B, C" value={group.labels} onChange={(e) => updateGroup(group.id, { labels: e.target.value })} />
                </FormField>
              )}
              <p className="col-span-2 wrap-anywhere text-sm text-muted-foreground">
                {labels.length > 0 && (
                  <>{labels.length} {labels.length === 1 ? "room" : "rooms"} · {labels.slice(0, 4).join(", ")}{labels.length > 4 && ` … ${labels.at(-1)}`}</>
                )}
              </p>
              <Button type="button" variant="ghost" size="sm" className="col-span-2 justify-self-start" onClick={() => setGroups(groups.filter((item) => item.id !== group.id))}>
                <Trash2 /> Remove group
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={addFloor}>
            <Plus /> Add floor or group
          </Button>
        </section>
      </fieldset>

      <div className="flex gap-3">
        <Button type="button" variant="secondary" disabled={busy} onClick={onNext}>Skip for now</Button>
        <Button type="button" fullWidth loading={busy} loadingText="Adding rooms…" onClick={save}>
          Add {total} {total === 1 ? "room" : "rooms"}
        </Button>
      </div>
    </div>
  );
}
