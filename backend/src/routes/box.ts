/**
 * Box Router (Tahap 3: Box Penyimpanan & QR Scan Isi)
 * FieldOps Inventory v2
 */

import express from 'express';
import { AuthenticatedRequest, requireAuth, requireFeature } from '../middleware/authMiddleware';
import { StockService } from '../services/stockService';
import { ConfirmationService } from '../services/confirmationService';

const router = express.Router();

router.get('/', requireAuth, async (_req, res) => {
  try {
    const list = await StockService.listBoxes();
    return res.json({ success: true, boxes: list });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const boxId = String(req.params.id);
    let contents;
    if (boxId.startsWith('BOX-') || boxId.startsWith('box-') || !boxId.includes('-')) {
      const boxByKode = await StockService.getBoxByKode(boxId);
      if (boxByKode) {
        contents = await StockService.getBoxContents(boxByKode.id);
      } else {
        contents = await StockService.getBoxContents(boxId);
      }
    } else {
      contents = await StockService.getBoxContents(boxId);
    }

    return res.json({ success: true, ...contents });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post(
  '/',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const { kode, keterangan } = req.body;
      if (!kode || String(kode).trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Kode Box wajib diisi (contoh: BOX-A-01).' });
      }

      const created = await StockService.createBox(String(kode), keterangan, req.user!.id);
      return res.status(201).json({ success: true, message: 'Box berhasil dibuat.', box: created });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.post(
  '/move',
  requireAuth,
  requireFeature('stock_in_out'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const { item_id, produk_id, box_asal_id, box_tujuan_id, jumlah, catatan } = req.body;
      if (!box_asal_id || !box_tujuan_id) {
        return res.status(400).json({ success: false, message: 'box_asal_id dan box_tujuan_id wajib diisi.' });
      }

      const result = await StockService.pindahBox({
        itemId: item_id,
        produkId: produk_id ? Number(produk_id) : undefined,
        boxAsalId: String(box_asal_id),
        boxTujuanId: String(box_tujuan_id),
        jumlah: jumlah ? Number(jumlah) : undefined,
        userId: req.user!.id,
        catatan
      });

      return res.json(result);
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.delete(
  '/bulk',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const ids = Array.from(new Set(rawIds.map((x: unknown) => String(x).trim()).filter(Boolean))) as string[];
      const preCheck = await StockService.canDeleteBoxBulk(ids);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Storage Box terpilih tidak dapat dihapus.' });
      }

      const targetId = `bulk:${[...ids].sort().join(',')}`;
      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_box',
        targetId
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_box',
          targetId
        });
      }

      const result = await StockService.deleteBoxBulk(ids, req.user!.id);
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = String(req.params.id);
      const preCheck = await StockService.canDeleteBox(id);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Storage Box tidak dapat dihapus.' });
      }

      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_box',
        id
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_box',
          targetId: id
        });
      }

      const result = await StockService.deleteBox(id, req.user!.id);
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

export default router;
