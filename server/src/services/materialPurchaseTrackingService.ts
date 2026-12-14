import { Types } from 'mongoose';
import { MaterialModel } from '../models/Material';
import { SupplierModel } from '../models/Supplier';
import {
  materialPurchaseTrackingRepository,
  type MaterialPurchaseTrackingInput,
} from '../repositories/materialPurchaseTrackingRepository';
import type { ApiDocument } from '../types/apiDocument';
import {
  materialPurchaseTrackingToApiDocument,
  materialPurchaseTrackingToApiDocuments,
} from '../utils/materialPurchaseTrackingApiMapper';
import { syncInventoryGroupPricingFromMaterial } from '../utils/materialInventoryGroup';
import { syncUnchargedMaterialUsagePrices } from './materialCustomerCostSync';
import { roundQuantity } from '../utils/quantityPrecision';
import type { MaterialPricingEntryInput } from '../repositories/materialRepository';

function parseDate(value: unknown): Date {
  if (value == null || value === '') return new Date();
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new Error('תאריך לא תקין');
  }
  return date;
}

function parseNumber(value: unknown, label: string): number {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    throw new Error(`${label} לא תקין`);
  }
  return num;
}

function parsePositiveNumber(value: unknown, label: string): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${label} לא תקין`);
  }
  return num;
}

async function resolveMaterialObjectId(materialId: unknown): Promise<Types.ObjectId> {
  const id = String(materialId ?? '').trim();
  if (!Types.ObjectId.isValid(id)) {
    throw new Error('חומר לא נמצא');
  }
  const material = await MaterialModel.findById(id).select('_id').lean();
  if (!material?._id) {
    throw new Error('חומר לא נמצא');
  }
  return material._id as Types.ObjectId;
}

async function resolveSupplierObjectId(supplierId: unknown): Promise<Types.ObjectId> {
  const id = String(supplierId ?? '').trim();
  if (!Types.ObjectId.isValid(id)) {
    throw new Error('ספק לא נמצא');
  }
  const supplier = await SupplierModel.findById(id).select('_id').lean();
  if (!supplier?._id) {
    throw new Error('ספק לא נמצא');
  }
  return supplier._id as Types.ObjectId;
}

function calcFinalPrice(unitPrice: number, amount: number): number {
  return Number((unitPrice * amount).toFixed(3));
}

function parseNotes(value: unknown): string {
  return String(value ?? '').trim();
}

async function applyMaterialQuantityDelta(materialId: Types.ObjectId, delta: number) {
  if (delta === 0) return;

  const material = await MaterialModel.findById(materialId)
    .select('_id currentQuantity')
    .lean();
  if (!material) {
    throw new Error('חומר לא נמצא');
  }

  const nextQuantity = roundQuantity(
    Number(material.currentQuantity ?? 0) + delta,
  );

  await MaterialModel.findByIdAndUpdate(
    material._id,
    { $set: { currentQuantity: nextQuantity } },
    { runValidators: true },
  );
}

function toMaterialObjectId(value: unknown): Types.ObjectId {
  if (value && typeof value === 'object' && '_id' in value) {
    return value._id as Types.ObjectId;
  }
  return value as Types.ObjectId;
}

async function syncMaterialQuantityAfterPurchaseUpdate(
  existing: Record<string, unknown>,
  patch: Partial<MaterialPurchaseTrackingInput>,
) {
  const oldMaterialId = toMaterialObjectId(existing.material);
  const oldAmount = Number(existing.amount ?? 0);
  const newMaterialId = patch.material ?? oldMaterialId;
  const newAmount = patch.amount ?? oldAmount;

  if (String(oldMaterialId) === String(newMaterialId)) {
    if (patch.amount == null) return;
    await applyMaterialQuantityDelta(newMaterialId, newAmount - oldAmount);
    return;
  }

  await applyMaterialQuantityDelta(oldMaterialId, -oldAmount);
  await applyMaterialQuantityDelta(newMaterialId, newAmount);
}

async function revertMaterialQuantityAfterPurchaseDelete(
  existing: Record<string, unknown>,
): Promise<void> {
  const materialId = toMaterialObjectId(existing.material);
  const amount = Number(existing.amount ?? 0);
  await applyMaterialQuantityDelta(materialId, -amount);
}

type MaterialPriceSource = {
  _id: unknown;
  inventoryGroup?: unknown;
  currentBuyingCost?: unknown;
  currentSalePercent?: unknown;
};

/**
 * Sets the material's current buying price, copies it to inventory group
 * siblings, and updates uncharged usage prices. `history` is the material's
 * full pricing history to save.
 */
async function applyMaterialPurchasePrice(
  material: MaterialPriceSource,
  unitPrice: number,
  history: MaterialPricingEntryInput[],
) {
  const currentBuyingCost = Number(material.currentBuyingCost ?? 0);
  const currentSalePercent = Number(material.currentSalePercent ?? 15);

  await MaterialModel.findByIdAndUpdate(
    material._id,
    { $set: { currentBuyingCost: unitPrice, pricingHistory: history } },
    { runValidators: true },
  );

  const siblings = await syncInventoryGroupPricingFromMaterial(
    {
      _id: material._id,
      inventoryGroup: material.inventoryGroup,
      currentBuyingCost: unitPrice,
      currentSalePercent,
      pricingHistory: history,
    },
    history[history.length - 1],
  );
  await syncUnchargedMaterialUsagePrices({
    materials: [
      {
        id: String(material._id),
        previousBuyingCost: currentBuyingCost,
        previousSalePercent: currentSalePercent,
      },
      ...siblings,
    ],
    nextBuyingCost: unitPrice,
    nextSalePercent: currentSalePercent,
  });
}

function toPricingHistory(value: unknown): MaterialPricingEntryInput[] {
  return ((value ?? []) as MaterialPricingEntryInput[]).map((entry) => ({
    cost: Number(entry.cost),
    percent: Number(entry.percent),
    effectiveFrom: new Date(entry.effectiveFrom),
  }));
}

async function syncMaterialAfterPurchaseCreate(input: MaterialPurchaseTrackingInput) {
  const material = await MaterialModel.findById(input.material).lean();
  if (!material) {
    throw new Error('חומר לא נמצא');
  }

  const nextQuantity = Number(material.currentQuantity ?? 0) + input.amount;
  const currentBuyingCost = Number(material.currentBuyingCost ?? 0);
  const currentSalePercent = Number(material.currentSalePercent ?? 15);
  const shouldUpdateCost = currentBuyingCost !== input.unitPrice;

  await MaterialModel.findByIdAndUpdate(
    material._id,
    { $set: { currentQuantity: roundQuantity(nextQuantity) } },
    { runValidators: true },
  );

  if (shouldUpdateCost) {
    const history = [
      ...toPricingHistory(material.pricingHistory),
      {
        cost: input.unitPrice,
        percent: currentSalePercent,
        effectiveFrom: input.date,
      },
    ];
    await applyMaterialPurchasePrice(material, input.unitPrice, history);
  }
}

/**
 * Returns the history with the entry created by this purchase updated to the
 * new price and date. The entry is matched by the purchase's old price and old
 * date; when several match, the last one is used. If none matches, an entry is
 * added.
 */
function updatePurchaseHistoryEntry(
  history: MaterialPricingEntryInput[],
  previous: { unitPrice: number; date: Date },
  next: { unitPrice: number; date: Date },
  percent: number,
): MaterialPricingEntryInput[] {
  let matchIndex = -1;
  history.forEach((entry, index) => {
    if (
      entry.cost === previous.unitPrice &&
      entry.effectiveFrom.getTime() === previous.date.getTime()
    ) {
      matchIndex = index;
    }
  });

  if (matchIndex === -1) {
    return [
      ...history,
      { cost: next.unitPrice, percent, effectiveFrom: next.date },
    ];
  }

  return history.map((entry, index) =>
    index === matchIndex
      ? { ...entry, cost: next.unitPrice, effectiveFrom: next.date }
      : entry,
  );
}

/** Same history update as `updatePurchaseHistoryEntry`, for group siblings. */
async function updateInventoryGroupSiblingHistory(
  material: { _id: unknown; inventoryGroup?: unknown },
  previous: { unitPrice: number; date: Date },
  next: { unitPrice: number; date: Date },
) {
  const group = String(material.inventoryGroup ?? '').trim();
  if (!group) return;

  const siblings = await MaterialModel.find({
    inventoryGroup: group,
    _id: { $ne: material._id },
  })
    .select('_id pricingHistory currentSalePercent')
    .lean();

  for (const sibling of siblings) {
    const history = updatePurchaseHistoryEntry(
      toPricingHistory(sibling.pricingHistory),
      previous,
      next,
      Number(sibling.currentSalePercent ?? 15),
    );
    await MaterialModel.findByIdAndUpdate(
      sibling._id,
      { $set: { pricingHistory: history } },
      { runValidators: true },
    );
  }
}

async function syncMaterialPriceAfterPurchaseUpdate(
  purchaseId: string,
  existing: Record<string, unknown>,
  updated: Record<string, unknown>,
) {
  const previous = {
    unitPrice: Number(existing.unitPrice ?? 0),
    date: new Date(existing.date as string | Date),
  };
  const next = {
    unitPrice: Number(updated.unitPrice ?? 0),
    date: new Date(updated.date as string | Date),
  };
  const priceChanged = previous.unitPrice !== next.unitPrice;
  const dateChanged = previous.date.getTime() !== next.date.getTime();
  if (!priceChanged && !dateChanged) return;

  const material = await MaterialModel.findById(
    toMaterialObjectId(updated.material),
  ).lean();
  if (!material) {
    throw new Error('חומר לא נמצא');
  }

  const history = updatePurchaseHistoryEntry(
    toPricingHistory(material.pricingHistory),
    previous,
    next,
    Number(material.currentSalePercent ?? 15),
  );
  await updateInventoryGroupSiblingHistory(material, previous, next);

  const latestId = await materialPurchaseTrackingRepository.findLatestIdByMaterial(
    material._id as Types.ObjectId,
  );
  const isLatest = latestId === purchaseId;
  const currentBuyingCost = Number(material.currentBuyingCost ?? 0);

  if (isLatest && priceChanged && currentBuyingCost !== next.unitPrice) {
    await applyMaterialPurchasePrice(material, next.unitPrice, history);
    return;
  }

  await MaterialModel.findByIdAndUpdate(
    material._id,
    { $set: { pricingHistory: history } },
    { runValidators: true },
  );
}

async function buildTrackingPatch(
  body: Record<string, unknown>,
  options: { requireAll?: boolean } = {},
): Promise<Partial<MaterialPurchaseTrackingInput>> {
  const { requireAll = false } = options;
  const patch: Partial<MaterialPurchaseTrackingInput> = {};
  const mustHave = (key: string) => requireAll || Object.prototype.hasOwnProperty.call(body, key);

  if (mustHave('date')) {
    patch.date = parseDate(body.date);
  }

  if (mustHave('material')) {
    patch.material = await resolveMaterialObjectId(body.material);
  }

  if (mustHave('supplier')) {
    patch.supplier = await resolveSupplierObjectId(body.supplier);
  }

  if (mustHave('unitPrice')) {
    patch.unitPrice = parsePositiveNumber(body.unitPrice, 'מחיר לקג/ליטר');
  }

  if (mustHave('amount')) {
    patch.amount = roundQuantity(parseNumber(body.amount, 'כמות'));
  }

  if (mustHave('notes')) {
    patch.notes = parseNotes(body.notes);
  }

  const unitPrice = patch.unitPrice;
  const amount = patch.amount;
  if (unitPrice != null && amount != null) {
    patch.finalPrice = calcFinalPrice(unitPrice, amount);
  }

  return patch;
}

export const materialPurchaseTrackingService = {
  async list(seasonYear?: number): Promise<ApiDocument[]> {
    const rows = await materialPurchaseTrackingRepository.findAll(seasonYear);
    return materialPurchaseTrackingToApiDocuments(rows as Record<string, unknown>[]);
  },

  async listPaginated(listQuery: import('../utils/listQuery').ListQuery) {
    const result = await materialPurchaseTrackingRepository.findPaginated(listQuery);
    return {
      ...result,
      items: materialPurchaseTrackingToApiDocuments(
        result.items as Record<string, unknown>[],
      ),
    };
  },

  async create(body: Record<string, unknown>): Promise<ApiDocument> {
    const patch = await buildTrackingPatch(body, { requireAll: true });
    if (
      patch.date == null ||
      patch.material == null ||
      patch.supplier == null ||
      patch.unitPrice == null ||
      patch.amount == null
    ) {
      throw new Error('שדות חובה חסרים');
    }
    const input: MaterialPurchaseTrackingInput = {
      date: patch.date,
      material: patch.material,
      supplier: patch.supplier,
      unitPrice: patch.unitPrice,
      amount: patch.amount,
      finalPrice: calcFinalPrice(patch.unitPrice, patch.amount),
      notes: patch.notes ?? '',
    };
    const created = await materialPurchaseTrackingRepository.create(input);
    try {
      await syncMaterialAfterPurchaseCreate(input);
    } catch (error) {
      await materialPurchaseTrackingRepository.delete(String(created._id));
      throw error;
    }
    const populated = await materialPurchaseTrackingRepository.findById(String(created._id));
    return materialPurchaseTrackingToApiDocument(
      (populated ?? created.toObject()) as Record<string, unknown>,
    );
  },

  async update(id: string, body: Record<string, unknown>): Promise<ApiDocument> {
    const existing = await materialPurchaseTrackingRepository.findById(id);
    if (!existing) {
      throw new Error('לא נמצא');
    }

    const patch = await buildTrackingPatch(body);
    if (Object.keys(patch).length === 0) {
      throw new Error('לא נמצאו שדות לעדכון');
    }

    if (patch.unitPrice != null || patch.amount != null) {
      const unitPrice = patch.unitPrice ?? Number(existing.unitPrice ?? 0);
      const amount = patch.amount ?? Number(existing.amount ?? 0);
      patch.finalPrice = calcFinalPrice(unitPrice, amount);
    }

    if (patch.amount != null || patch.material != null) {
      await syncMaterialQuantityAfterPurchaseUpdate(
        existing as Record<string, unknown>,
        patch,
      );
    }

    const updated = await materialPurchaseTrackingRepository.update(id, patch);
    if (!updated) {
      throw new Error('לא נמצא');
    }

    await syncMaterialPriceAfterPurchaseUpdate(
      id,
      existing as Record<string, unknown>,
      updated as Record<string, unknown>,
    );

    return materialPurchaseTrackingToApiDocument(updated as Record<string, unknown>);
  },

  async remove(id: string): Promise<void> {
    const existing = await materialPurchaseTrackingRepository.findById(id);
    if (!existing) {
      throw new Error('לא נמצא');
    }

    await revertMaterialQuantityAfterPurchaseDelete(existing as Record<string, unknown>);
    await materialPurchaseTrackingRepository.delete(id);
  },

  async removeMany(ids: string[]): Promise<void> {
    const uniqueIds = [...new Set(ids.map((id) => String(id ?? '').trim()).filter(Boolean))];
    if (uniqueIds.length === 0) return;

    const rows = await Promise.all(
      uniqueIds.map((rowId) => materialPurchaseTrackingRepository.findById(rowId)),
    );
    if (rows.some((row) => row == null)) {
      throw new Error('לא נמצא');
    }

    for (const row of rows) {
      await revertMaterialQuantityAfterPurchaseDelete(row as Record<string, unknown>);
    }
    await materialPurchaseTrackingRepository.deleteMany(uniqueIds);
  },
};
