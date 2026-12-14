import { MaterialModel } from '../models/Material';
import { roundQuantity } from './quantityPrecision';
import type { MaterialPricingEntryInput } from '../repositories/materialRepository';

type MaterialQuantityRow = {
  inventoryGroup?: unknown;
  currentQuantity?: unknown;
};

type MaterialGroupMemberRow = {
  _id?: unknown;
  inventoryGroup?: unknown;
};

type MaterialPricingRow = {
  _id?: unknown;
  inventoryGroup?: unknown;
  currentBuyingCost?: unknown;
  currentSalePercent?: unknown;
  pricingHistory?: MaterialPricingEntryInput[];
};

export type InventoryGroupPricingSibling = {
  id: string;
  previousBuyingCost: number;
  previousSalePercent: number;
};

function normalizePricingEntry(
  entry: MaterialPricingEntryInput,
): MaterialPricingEntryInput {
  return {
    cost: entry.cost,
    percent: entry.percent,
    effectiveFrom: new Date(entry.effectiveFrom),
  };
}

export async function syncInventoryGroupPricingFromMaterial(
  source: MaterialPricingRow,
  latestEntry?: MaterialPricingEntryInput,
): Promise<InventoryGroupPricingSibling[]> {
  const group = String(source.inventoryGroup ?? '').trim();
  if (!group || source._id == null) return [];

  const history = source.pricingHistory ?? [];
  const entry = latestEntry ?? history[history.length - 1];
  if (!entry) return [];

  const normalizedEntry = normalizePricingEntry(entry);
  const currentBuyingCost = Number(source.currentBuyingCost ?? 0);
  const currentSalePercent = Number(source.currentSalePercent ?? 15);

  const siblings = await MaterialModel.find({
    inventoryGroup: group,
    _id: { $ne: source._id },
  })
    .select('_id pricingHistory currentBuyingCost currentSalePercent')
    .lean();

  const previousPricing: InventoryGroupPricingSibling[] = [];

  for (const sibling of siblings) {
    previousPricing.push({
      id: String(sibling._id),
      previousBuyingCost: Number(sibling.currentBuyingCost ?? 0),
      previousSalePercent: Number(sibling.currentSalePercent ?? 15),
    });
    const siblingHistory = (sibling.pricingHistory ??
      []) as MaterialPricingEntryInput[];
    const duplicateDate = siblingHistory.some(
      (historyEntry) =>
        new Date(historyEntry.effectiveFrom).getTime() ===
        normalizedEntry.effectiveFrom.getTime(),
    );

    const update: {
      $set: { currentBuyingCost: number; currentSalePercent: number };
      $push?: { pricingHistory: MaterialPricingEntryInput };
    } = {
      $set: {
        currentBuyingCost,
        currentSalePercent,
      },
    };

    if (!duplicateDate) {
      update.$push = { pricingHistory: normalizedEntry };
    }

    await MaterialModel.findByIdAndUpdate(sibling._id, update, {
      runValidators: true,
    });
  }

  return previousPricing;
}

export function buildGroupQuantityMap(
  materials: MaterialQuantityRow[],
): Map<string, number> {
  const totals = new Map<string, number>();

  for (const material of materials) {
    const group = String(material.inventoryGroup ?? "").trim();
    if (!group) continue;

    const quantity = Number(material.currentQuantity ?? 0);
    if (!Number.isFinite(quantity)) continue;

    const next = (totals.get(group) ?? 0) + quantity;
    totals.set(group, roundQuantity(next));
  }

  return totals;
}

export function getDisplayQuantity(
  row: MaterialQuantityRow,
  groupQuantityMap: Map<string, number>,
): number {
  const group = String(row.inventoryGroup ?? "").trim();
  if (group) {
    return groupQuantityMap.get(group) ?? Number(row.currentQuantity ?? 0);
  }
  return Number(row.currentQuantity ?? 0);
}

/**
 * Sums a per-material value by trimmed inventory group.
 * `valueById` maps a material id (as string) to its value; missing ids count as 0.
 */
export function buildGroupTotals(
  materials: MaterialGroupMemberRow[],
  valueById: Map<string, number>,
): Map<string, number> {
  const totals = new Map<string, number>();

  for (const material of materials) {
    const group = String(material.inventoryGroup ?? "").trim();
    if (!group) continue;

    const value = Number(valueById.get(String(material._id)) ?? 0);
    if (!Number.isFinite(value)) continue;

    const next = (totals.get(group) ?? 0) + value;
    totals.set(group, roundQuantity(next));
  }

  return totals;
}

/**
 * Adds `groupQuantity` to each row. Group totals are summed from `groupSource`,
 * which should be the full set of materials when `materials` is only a page.
 */
export function enrichMaterialsWithGroupQuantity<
  T extends MaterialQuantityRow & Record<string, unknown>,
>(
  materials: T[],
  groupSource: MaterialQuantityRow[] = materials,
): Array<T & { groupQuantity: number }> {
  const groupQuantityMap = buildGroupQuantityMap(groupSource);
  return materials.map((row) => ({
    ...row,
    groupQuantity: getDisplayQuantity(row, groupQuantityMap),
  }));
}

/**
 * Adds `seasonPurchaseAmount`: the material's own purchase total for the season,
 * or the whole inventory group's total when the material belongs to a group.
 */
export function enrichMaterialsWithSeasonPurchaseAmount<
  T extends MaterialGroupMemberRow & Record<string, unknown>,
>(
  materials: T[],
  allMaterials: MaterialGroupMemberRow[],
  totalsByMaterial: Map<string, number>,
): Array<T & { seasonPurchaseAmount: number }> {
  const groupTotals = buildGroupTotals(allMaterials, totalsByMaterial);

  return materials.map((row) => {
    const ownTotal = totalsByMaterial.get(String(row._id)) ?? 0;
    const group = String(row.inventoryGroup ?? "").trim();
    const total = group ? (groupTotals.get(group) ?? ownTotal) : ownTotal;
    return {
      ...row,
      seasonPurchaseAmount: roundQuantity(total),
    };
  });
}
