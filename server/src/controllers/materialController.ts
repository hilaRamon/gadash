import type { Request, Response } from 'express';
import { materialService } from '../services/materialService';
import { asyncHandler } from '../utils/asyncHandler';
import { respondToListRequest } from '../utils/listResponse';
import { parseSeasonQuery } from '../utils/seasonRange';

export const materialController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const seasonYear = parseSeasonQuery(req.query as Record<string, unknown>);
    await respondToListRequest(
      req,
      res,
      () => materialService.list(seasonYear),
      (listQuery) =>
        materialService.listPaginated({
          ...listQuery,
          season: listQuery.season ?? seasonYear,
        }),
    );
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await materialService.create(req.body);
    res.status(201).json(data);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const data = await materialService.update(req.params.id, req.body);
    res.json(data);
  }),

  appendPricingChange: asyncHandler(async (req: Request, res: Response) => {
    const data = await materialService.appendPricingChange(req.params.id, req.body);
    res.status(201).json(data);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await materialService.remove(req.params.id);
    res.status(204).send();
  }),

  bulkRemove: asyncHandler(async (req: Request, res: Response) => {
    const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : [];
    await materialService.removeMany(ids);
    res.status(204).send();
  }),
};
