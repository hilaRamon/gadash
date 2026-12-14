import { Types } from 'mongoose';
import { MaterialPurchaseTrackingModel } from '../models/MaterialPurchaseTracking';
import type { ListQuery } from '../utils/listQuery';
import { listPaginatedDocuments } from '../utils/listPaginatedDocuments';
import { toObjectIds } from '../utils/mongoIds';
import { buildSeasonDateQuery } from '../utils/seasonRange';

export type MaterialPurchaseTrackingInput = {
  date: Date;
  material: Types.ObjectId;
  supplier: Types.ObjectId;
  unitPrice: number;
  amount: number;
  finalPrice: number;
  notes?: string;
};

const materialPopulate = { path: 'material', select: '_id name' };
const supplierPopulate = { path: 'supplier', select: '_id name' };

export const materialPurchaseTrackingRepository = {
  findAll(seasonYear?: number) {
    const filter = seasonYear != null ? buildSeasonDateQuery(seasonYear) : {};
    return MaterialPurchaseTrackingModel.find(filter)
      .populate(materialPopulate)
      .populate(supplierPopulate)
      .sort({ date: -1 })
      .lean();
  },

  /** Total purchased amount per material within the given season. */
  sumAmountByMaterial(seasonYear: number) {
    return MaterialPurchaseTrackingModel.aggregate<{
      _id: Types.ObjectId;
      total: number;
    }>([
      { $match: buildSeasonDateQuery(seasonYear) },
      { $group: { _id: '$material', total: { $sum: '$amount' } } },
    ]);
  },

  findPaginated(listQuery: ListQuery) {
    return listPaginatedDocuments(
      'materialPurchaseTrackings',
      MaterialPurchaseTrackingModel,
      listQuery,
      [materialPopulate, supplierPopulate],
    );
  },

  /** Id of the material's latest purchase: newest date, then most recently created. */
  async findLatestIdByMaterial(materialId: Types.ObjectId): Promise<string | null> {
    const latest = await MaterialPurchaseTrackingModel.findOne({ material: materialId })
      .sort({ date: -1, createdAt: -1 })
      .select('_id')
      .lean();
    return latest?._id ? String(latest._id) : null;
  },

  findById(id: string) {
    return MaterialPurchaseTrackingModel.findById(id)
      .populate(materialPopulate)
      .populate(supplierPopulate)
      .lean();
  },

  create(data: MaterialPurchaseTrackingInput) {
    return MaterialPurchaseTrackingModel.create(data);
  },

  update(id: string, data: Partial<MaterialPurchaseTrackingInput>) {
    return MaterialPurchaseTrackingModel.findByIdAndUpdate(id, data, {
      returnDocument: 'after',
      runValidators: true,
    })
      .populate(materialPopulate)
      .populate(supplierPopulate)
      .lean();
  },

  delete(id: string) {
    return MaterialPurchaseTrackingModel.findByIdAndDelete(id).lean();
  },

  deleteMany(ids: string[]) {
    return MaterialPurchaseTrackingModel.deleteMany({ _id: { $in: toObjectIds(ids) } });
  },

  insertMany(rows: MaterialPurchaseTrackingInput[]) {
    return MaterialPurchaseTrackingModel.insertMany(rows);
  },

  deleteAll() {
    return MaterialPurchaseTrackingModel.deleteMany({});
  },
};
