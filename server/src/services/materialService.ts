import mongoose from 'mongoose';
import {
  materialRepository,
  type MaterialInput,
  type MaterialMetadataPatch,
} from '../repositories/materialRepository';
import { syncUnchargedMaterialUsagePrices } from './materialCustomerCostSync';
import type { ApiDocument } from '../types/apiDocument';
import {
  calcCustomerCost,
  deriveCurrentPricing,
} from '../utils/materialPricing';
import { toApiDocument } from '../utils/toApiDocument';
import {
  enrichMaterialsWithGroupQuantity,
  enrichMaterialsWithSeasonPurchaseAmount,
  syncInventoryGroupPricingFromMaterial,
} from '../utils/materialInventoryGroup';
import { materialPurchaseTrackingRepository } from '../repositories/materialPurchaseTrackingRepository';
import type { ListQuery } from '../utils/listQuery';
import { dunamAmountsMatch } from '../utils/operationTrackingPricing';
import { roundQuantity } from '../utils/quantityPrecision';

const DEFAULT_EFFECTIVE_FROM = new Date('2025-01-01T00:00:00.000Z');
const DEFAULT_SALE_PERCENT = 15;

function parseName(value: unknown): string {
  const name = String(value ?? '').trim();
  if (!name) {
    throw new Error('שם הוא שדה חובה');
  }
  return name;
}

function parseBuyingCost(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('מחיר קניה לא תקין');
  }
  return num;
}

function parseCurrentQuantity(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('כמות נוכחית לא תקינה');
  }
  return roundQuantity(num);
}

function parseInventoryGroup(value: unknown): string | null {
  if (value == null || value === '') return null;
  const group = String(value).trim();
  return group || null;
}

function parseAmountPerDunam(value: unknown): number | null {
  if (value == null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('כמות לדונם לא תקינה');
  }
  return roundQuantity(num);
}

function parseSalePercent(value: unknown): number {
  if (value == null || value === '') {
    return DEFAULT_SALE_PERCENT;
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error('אחוז מכירה לא תקין');
  }
  return num;
}

function parseEffectiveFrom(value: unknown): Date {
  if (value == null || value === '') {
    return DEFAULT_EFFECTIVE_FROM;
  }
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) {
    throw new Error('תאריך תחולה לא תקין');
  }
  return date;
}

function resolveEffectiveFrom(body: Record<string, unknown>): Date {
  if (body.effectiveFrom == null || body.effectiveFrom === '') {
    return new Date();
  }
  return parseEffectiveFrom(body.effectiveFrom);
}

function withCustomerCost(doc: Record<string, unknown>): ApiDocument {
  const apiDoc = toApiDocument(doc);
  const buyingCost = Number(apiDoc.currentBuyingCost ?? 0);
  const salePercent = Number(apiDoc.currentSalePercent ?? DEFAULT_SALE_PERCENT);
  return {
    ...apiDoc,
    customerCost: calcCustomerCost(buyingCost, salePercent),
  };
}

function buildMetadataPatch(
  body: Record<string, unknown>,
  options: { requireAll?: boolean } = {},
): Partial<MaterialMetadataPatch> {
  const { requireAll = false } = options;
  const patch: Partial<MaterialMetadataPatch> = {};
  const mustHave = (key: string) =>
    requireAll || Object.prototype.hasOwnProperty.call(body, key);

  if (mustHave('name')) {
    patch.name = parseName(body.name);
  }
  if (mustHave('currentQuantity')) {
    patch.currentQuantity = parseCurrentQuantity(body.currentQuantity);
  }
  if (mustHave('amountPerDunam') || Object.prototype.hasOwnProperty.call(body, 'amountPerDunam')) {
    patch.amountPerDunam = parseAmountPerDunam(body.amountPerDunam);
  }
  if (
    mustHave('inventoryGroup') ||
    Object.prototype.hasOwnProperty.call(body, 'inventoryGroup')
  ) {
    patch.inventoryGroup = parseInventoryGroup(body.inventoryGroup);
  }

  if (requireAll) {
    if (
      patch.name == null ||
      patch.currentQuantity == null
    ) {
      throw new Error('שדות חובה חסרים');
    }
  }
  return patch;
}

function hasPricingField(body: Record<string, unknown>): boolean {
  return (
    Object.prototype.hasOwnProperty.call(body, 'currentBuyingCost') ||
    Object.prototype.hasOwnProperty.call(body, 'cost') ||
    Object.prototype.hasOwnProperty.call(body, 'currentSalePercent') ||
    Object.prototype.hasOwnProperty.call(body, 'percent')
  );
}

type MaterialPricingRow = {
  _id?: unknown;
  inventoryGroup?: unknown;
  currentBuyingCost?: unknown;
  currentSalePercent?: unknown;
  pricingHistory?: MaterialInput['pricingHistory'];
};

async function applyPricingChange(
  id: string,
  existing: {
    currentBuyingCost: number;
    currentSalePercent: number;
    pricingHistory: MaterialInput['pricingHistory'];
  },
  body: Record<string, unknown>,
) {
  const nextCost =
    Object.prototype.hasOwnProperty.call(body, 'currentBuyingCost') ||
    Object.prototype.hasOwnProperty.call(body, 'cost')
      ? parseBuyingCost(body.currentBuyingCost ?? body.cost)
      : existing.currentBuyingCost;

  const nextPercent =
    Object.prototype.hasOwnProperty.call(body, 'currentSalePercent') ||
    Object.prototype.hasOwnProperty.call(body, 'percent')
      ? parseSalePercent(body.currentSalePercent ?? body.percent)
      : existing.currentSalePercent;

  const unchanged =
    nextCost === existing.currentBuyingCost &&
    nextPercent === existing.currentSalePercent;
  if (unchanged) {
    return null;
  }

  const effectiveFrom = resolveEffectiveFrom(body);
  const duplicateDate = existing.pricingHistory.some(
    (entry) => entry.effectiveFrom.getTime() === effectiveFrom.getTime(),
  );
  if (duplicateDate) {
    throw new Error('כבר קיים שינוי לתאריך תחולה זה');
  }

  const entry = { cost: nextCost, percent: nextPercent, effectiveFrom };
  const nextHistory = [...existing.pricingHistory, entry];
  const current = deriveCurrentPricing(nextHistory);
  const previousCustomerCost = calcCustomerCost(
    Number(existing.currentBuyingCost),
    Number(existing.currentSalePercent),
  );
  const nextCustomerCost = calcCustomerCost(current.cost, current.percent);

  let updated: NonNullable<
    Awaited<ReturnType<typeof materialRepository.appendPricingChange>>
  >;

  if (dunamAmountsMatch(previousCustomerCost, nextCustomerCost)) {
    const pricingResult = await materialRepository.appendPricingChange(
      id,
      entry,
      current.cost,
      current.percent,
    );
    if (!pricingResult) return null;
    updated = pricingResult;
  } else {
    const session = await mongoose.startSession();
    try {
      let updatedDoc: Awaited<
        ReturnType<typeof materialRepository.appendPricingChange>
      > = null;
      await session.withTransaction(async () => {
        const fresh = await materialRepository.findById(id, session);
        if (!fresh) {
          throw new Error('לא נמצא');
        }

        const freshDuplicate = fresh.pricingHistory.some(
          (historyEntry) =>
            new Date(historyEntry.effectiveFrom).getTime() === effectiveFrom.getTime(),
        );
        if (freshDuplicate) {
          throw new Error('כבר קיים שינוי לתאריך תחולה זה');
        }

        const freshCurrent = deriveCurrentPricing([
          ...fresh.pricingHistory,
          entry,
        ]);
        const pricingResult = await materialRepository.appendPricingChange(
          id,
          entry,
          freshCurrent.cost,
          freshCurrent.percent,
          session,
        );
        if (!pricingResult) {
          throw new Error('לא נמצא');
        }

        await syncUnchargedMaterialUsagePrices({
          materials: [
            {
              id,
              previousBuyingCost: Number(fresh.currentBuyingCost),
              previousSalePercent: Number(fresh.currentSalePercent),
            },
          ],
          nextBuyingCost: freshCurrent.cost,
          nextSalePercent: freshCurrent.percent,
          session,
        });
        updatedDoc = pricingResult;
      });
      if (!updatedDoc) {
        throw new Error('לא נמצא');
      }
      updated = updatedDoc;
    } finally {
      await session.endSession();
    }
  }

  const siblings = await syncInventoryGroupPricingFromMaterial(
    updated as MaterialPricingRow,
    entry,
  );
  await syncUnchargedMaterialUsagePrices({
    materials: siblings,
    nextBuyingCost: Number(updated.currentBuyingCost),
    nextSalePercent: Number(updated.currentSalePercent ?? DEFAULT_SALE_PERCENT),
  });
  return updated;
}

async function loadSeasonPurchaseTotals(
  seasonYear: number,
): Promise<Map<string, number>> {
  const totals = await materialPurchaseTrackingRepository.sumAmountByMaterial(seasonYear);
  return new Map(totals.map((row) => [String(row._id), Number(row.total ?? 0)]));
}

export const materialService = {
  async list(seasonYear?: number): Promise<ApiDocument[]> {
    const rows = (await materialRepository.findAll()) as Record<string, unknown>[];
    let enriched: Record<string, unknown>[] = enrichMaterialsWithGroupQuantity(rows);
    if (seasonYear != null) {
      const totals = await loadSeasonPurchaseTotals(seasonYear);
      enriched = enrichMaterialsWithSeasonPurchaseAmount(enriched, rows, totals);
    }
    return enriched.map(withCustomerCost);
  },

  async listPaginated(listQuery: ListQuery) {
    const result = await materialRepository.findPaginated(listQuery);
    // Group totals must cover every material, not only the current page.
    const allMaterials = (await materialRepository.findGroupFields()) as Record<
      string,
      unknown
    >[];
    let enriched: Record<string, unknown>[] = enrichMaterialsWithGroupQuantity(
      result.items as Record<string, unknown>[],
      allMaterials,
    );
    if (listQuery.season != null) {
      const totals = await loadSeasonPurchaseTotals(listQuery.season);
      enriched = enrichMaterialsWithSeasonPurchaseAmount(
        enriched,
        allMaterials,
        totals,
      );
    }
    return {
      ...result,
      items: enriched.map(withCustomerCost),
    };
  },

  async create(body: Record<string, unknown>): Promise<ApiDocument> {
    const metadata = buildMetadataPatch(body, { requireAll: true }) as MaterialMetadataPatch;
    const cost = parseBuyingCost(body.currentBuyingCost ?? body.cost);
    const percent = parseSalePercent(body.currentSalePercent ?? body.percent);
    const effectiveFrom = parseEffectiveFrom(body.effectiveFrom);
    const pricingHistory: MaterialInput['pricingHistory'] = [
      { cost, percent, effectiveFrom },
    ];
    const current = deriveCurrentPricing(pricingHistory);

    const input: MaterialInput = {
      ...metadata,
      currentQuantity: metadata.currentQuantity,
      currentBuyingCost: current.cost,
      currentSalePercent: current.percent,
      pricingHistory,
    };

    const created = await materialRepository.create(input);
    return withCustomerCost(created.toObject() as Record<string, unknown>);
  },

  async update(id: string, body: Record<string, unknown>): Promise<ApiDocument> {
    const metadata = buildMetadataPatch(body);
    const hasMetadata = Object.keys(metadata).length > 0;
    const hasPricing = hasPricingField(body);
    if (!hasMetadata && !hasPricing) {
      throw new Error('לא נמצאו שדות לעדכון');
    }

    const existing = await materialRepository.findById(id);
    if (!existing) {
      throw new Error('לא נמצא');
    }

    let updated = existing;
    if (hasMetadata) {
      const metadataResult = await materialRepository.updateMetadata(id, metadata);
      if (!metadataResult) {
        throw new Error('לא נמצא');
      }
      updated = metadataResult;
    }

    if (hasPricing) {
      const pricingResult = await applyPricingChange(id, updated, body);
      if (pricingResult) {
        updated = pricingResult;
      }
    }

    return withCustomerCost(updated as Record<string, unknown>);
  },

  async appendPricingChange(
    id: string,
    body: Record<string, unknown>,
  ): Promise<ApiDocument> {
    const existing = await materialRepository.findById(id);
    if (!existing) {
      throw new Error('לא נמצא');
    }

    const updated = await applyPricingChange(id, existing, body);
    if (!updated) {
      throw new Error('לא נמצא שינוי במחיר או באחוז');
    }

    return withCustomerCost(updated as Record<string, unknown>);
  },

  async remove(id: string): Promise<void> {
    const result = await materialRepository.delete(id);
    if (!result) {
      throw new Error('לא נמצא');
    }
  },

  async removeMany(ids: string[]): Promise<void> {
    await materialRepository.deleteMany(ids);
  },
};
