/**
 * Groups of classes: what a pack is good for. A class is in two of them at most ("Reformer" and "Every class"), and keeps
 * each in a column of its own; a pack reads one column alone. So a group stays in the column it was first used in, and
 * nobody is asked which one that is.
 */
import { idOf, str, type Row } from "../data/rows.ts";

type Slot = "group_id" | "wide_group_id";
const SLOTS: readonly Slot[] = ["group_id", "wide_group_id"];
export interface Clash { why: "both" | "two"; kind: string; groups: string[] }

const nameOf = (rows: readonly Row[], id: string | null) => str(rows.find((r) => String(r["id"]) === id)?.["name"]) ?? "";
export const inGroup = (kind: Row, group: string): boolean => SLOTS.some((s) => idOf(kind[s]) === group);
export const kindsIn = (kinds: Iterable<Row>, group: string): Row[] => [...kinds].filter((k) => inGroup(k, group));
export const packsFor = (packs: readonly Row[], group: string): Row[] => packs.filter((p) => p["covers"] !== "item" && idOf(p["group_id"]) === group);

/** The column a group is kept in: a pack made for it says so, sold ones read the same; else the classes in it. Null: used by nothing yet. */
export function slotOf(group: string, kinds: Iterable<Row>, packs: readonly Row[]): Slot | null {
  const pack = packsFor(packs, group)[0];
  if (pack !== undefined) return pack["covers"] === "type" ? "wide_group_id" : "group_id";
  const all = [...kinds];
  return SLOTS.find((s) => all.some((k) => idOf(k[s]) === group)) ?? null;
}

/** Where a class keeps the groups ticked for it, or which two of them it can't be in at once. */
export function placed(name: string, ticked: readonly string[], kinds: readonly Row[], packs: readonly Row[], groups: readonly Row[]): Record<Slot, string | null> | Clash {
  if (ticked.length > 2) return { why: "two", kind: name, groups: ticked.slice(0, 2).map((g) => nameOf(groups, g)) };
  const out: Record<Slot, string | null> = { group_id: null, wide_group_id: null };
  const free: string[] = [];
  for (const g of ticked) {
    const slot = slotOf(g, kinds, packs);
    if (slot === null) free.push(g);
    else if (out[slot] !== null) return { why: "both", kind: name, groups: [nameOf(groups, out[slot]), nameOf(groups, g)] };
    else out[slot] = g;
  }
  for (const g of free) out[out.group_id === null ? "group_id" : "wide_group_id"] = g;
  return out;
}

/** What to write when these classes and no others are to be in the group (`null`: one not made yet), or the class that can't be. */
export function moved(group: string | null, name: string, wanted: ReadonlySet<string>, kinds: readonly Row[], packs: readonly Row[], groups: readonly Row[]): { slot: Slot; add: string[]; drop: { kind: string; slot: Slot }[] } | Clash {
  const joining = kinds.filter((k) => wanted.has(String(k["id"])) && (group === null || !inGroup(k, group)));
  const empty = (slot: Slot) => joining.find((k) => idOf(k[slot]) !== null);
  const slot = (group === null ? null : slotOf(group, kinds, packs)) ?? SLOTS.find((s) => empty(s) === undefined) ?? null;
  const held = slot === null ? joining.find((k) => SLOTS.every((s) => idOf(k[s]) !== null)) : empty(slot);
  if (held !== undefined) {
    const its = SLOTS.map((s) => idOf(held[s])).filter((x) => x !== null);
    if (its.length === 2) return { why: "two", kind: str(held["name"]) ?? "", groups: its.map((x) => nameOf(groups, x)) };
    return { why: "both", kind: str(held["name"]) ?? "", groups: [nameOf(groups, its[0]!), name] };
  }
  // Two classes, each with another of its two columns taken: no one column holds the group for both.
  if (slot === null) {
    const first = joining.find((k) => idOf(k["group_id"]) !== null)!;
    return { why: "both", kind: str(first["name"]) ?? "", groups: [nameOf(groups, idOf(first["group_id"])), name] };
  }
  const drop = group === null ? [] : kinds.flatMap((k) => (wanted.has(String(k["id"])) ? [] : SLOTS.filter((s) => idOf(k[s]) === group).map((s) => ({ kind: String(k["id"]), slot: s }))));
  return { slot, add: joining.map((k) => String(k["id"])), drop };
}
