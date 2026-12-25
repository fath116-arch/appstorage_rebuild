/**
 * Catalog Router (Jenis, Atribut, Produk, Labels) — v1.4.0 Produk-Only Model
 */

import express from 'express';
import { AuthenticatedRequest, requireAuth, requireFeature } from '../middleware/authMiddleware';
import { CatalogService } from '../services/catalogService';
import { ConfirmationService } from '../services/confirmationService';
import { getPatternsFromDb } from './snPatterns';

const router = express.Router();

function normalizeRouteSumberId(raw: unknown, modeStok?: unknown): 'scan_sn' | 'otomatis' {
  const mode = String(modeStok ?? '').trim().toLowerCase();
  if (mode === 'roll_meter' || mode === 'roll' || mode === 'kabel' || mode === 'cable') {
    return 'otomatis';
  }
  return String(raw ?? '').trim().toLowerCase() === 'scan_sn' ? 'scan_sn' : 'otomatis';
}

async function validateActiveSnPatternRule(
  sumberId: string | undefined,
  polaId: unknown,
  modeStok?: unknown
): Promise<{ valid: true; normalizedPola?: string } | { valid: false; message: string }> {
  const normalizedMode = String(modeStok ?? '').trim().toLowerCase();
  if (normalizedMode === 'roll_meter') {
    return { valid: true };
  }
  const canonicalSumber = normalizeRouteSumberId(sumberId, modeStok);
  const trimmed = typeof polaId === 'string' ? polaId.trim() : '';
  if (!trimmed) {
    const label = canonicalSumber === 'scan_sn' ? 'Scan SN' : 'Auto Generate SN';
    return {
      valid: false,
      message: `Produk dengan metode ${label} wajib memilih template aktif dari menu SN Patterns.`
    };
  }
  try {
    new RegExp(trimmed, 'i');
  } catch {
    return {
      valid: false,
      message: 'Format pola SN tidak valid.'
    };
  }
  const patterns = await getPatternsFromDb();
  const matched = patterns.find(
    (p) => Boolean(p.aktif) && typeof p.pola_regex === 'string' && p.pola_regex.trim() === trimmed
  );
  if (!matched) {
    return {
      valid: false,
      message: 'Pola SN yang dipilih tidak terdaftar atau sedang nonaktif di menu SN Patterns.'
    };
  }
  return { valid: true, normalizedPola: matched.pola_regex.trim() };
}

// ============================================================================
// JENIS (Kategori Utama)
// ============================================================================

router.get('/jenis', requireAuth, async (_req, res) => {
  try {
    const list = await CatalogService.listJenis();
    return res.json({ success: true, jenis: list });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/jenis/:id', requireAuth, async (req, res) => {
  try {
    const item = await CatalogService.getJenisById(parseInt(String(req.params.id), 10));
    if (!item) return res.status(404).json({ success: false, message: 'Jenis tidak ditemukan.' });
    return res.json({ success: true, jenis: item });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post(
  '/jenis',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const { nama, sumber_id_bawaan, prefix_id_bawaan, atributs } = req.body;
      if (!nama || String(nama).trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Nama Jenis wajib diisi.' });
      }

      const created = await CatalogService.createJenis(
        { nama, sumber_id_bawaan: normalizeRouteSumberId(sumber_id_bawaan), prefix_id_bawaan, atributs },
        req.user!.id
      );

      return res.status(201).json({ success: true, message: 'Jenis berhasil dibuat.', jenis: created });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

router.put(
  '/jenis/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const { nama, sumber_id_bawaan, prefix_id_bawaan } = req.body;
      if (!nama || String(nama).trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Nama kategori wajib diisi.' });
      }

      const updated = await CatalogService.updateJenis(
        id,
        { nama, sumber_id_bawaan: normalizeRouteSumberId(sumber_id_bawaan), prefix_id_bawaan },
        req.user!.id
      );

      return res.json({ success: true, message: 'Kategori berhasil diperbarui.', jenis: updated });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.delete(
  '/jenis/bulk',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const ids = Array.from(new Set(rawIds.map((x: unknown) => parseInt(String(x), 10)).filter((n: number) => Number.isFinite(n) && n > 0))) as number[];
      const preCheck = await CatalogService.canDeleteJenisBulk(ids);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Kategori terpilih tidak dapat dihapus.' });
      }

      const targetId = `bulk:${ids.map(String).sort().join(',')}`;
      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_kind',
        targetId
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_kind',
          targetId
        });
      }

      const result = await CatalogService.deleteJenisBulk(ids, req.user!.id);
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
  '/jenis/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const rawMode = String(req.body?.mode || req.query?.mode || 'block').trim();
      const mode = (rawMode === 'move_products' || rawMode === 'cascade') ? rawMode : 'block';
      const targetJenisId = req.body?.target_jenis_id || req.query?.target_jenis_id
        ? parseInt(String(req.body?.target_jenis_id || req.query?.target_jenis_id), 10)
        : undefined;

      const preCheck = await CatalogService.canDeleteJenisWithOptions(id, {
        mode,
        target_jenis_id: targetJenisId
      });
      if (!preCheck.canDelete) {
        return res.status(400).json({
          success: false,
          message: preCheck.message || 'Kategori tidak dapat dihapus.',
          activeProductCount: preCheck.activeProductCount,
          blockingProducts: preCheck.blockingProducts
        });
      }

      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_kind',
        String(id)
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_kind',
          targetId: String(id)
        });
      }

      const result = await CatalogService.deleteJenisWithOptions(id, req.user!.id, {
        mode,
        target_jenis_id: targetJenisId
      });
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ============================================================================
// ATRIBUT
// ============================================================================

router.get('/jenis/:id/attributes', requireAuth, async (req, res) => {
  try {
    const jenisId = parseInt(String(req.params.id), 10);
    const atributs = await CatalogService.listAtributByJenis(jenisId);
    return res.json({ success: true, atributs });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post(
  '/attributes',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req, res) => {
    try {
      const { jenis_id, kode, nama, tipe_isian, satuan, wajib, urutan, masuk_nama, opsi } = req.body;
      if (!jenis_id || !kode || !nama || !tipe_isian) {
        return res.status(400).json({ success: false, message: 'Parameter atribut belum lengkap.' });
      }

      const created = await CatalogService.createAtribut({
        jenis_id: parseInt(String(jenis_id), 10),
        kode,
        nama,
        tipe_isian,
        satuan,
        wajib,
        urutan,
        masuk_nama,
        opsi
      });

      return res.status(201).json({ success: true, message: 'Atribut berhasil ditambahkan.', atribut: created });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

router.put(
  '/attributes/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const { kode, nama, tipe_isian, satuan, wajib, urutan, masuk_nama, opsi } = req.body;
      if (!kode || !nama) {
        return res.status(400).json({ success: false, message: 'Kode dan nama atribut wajib diisi.' });
      }

      const updated = await CatalogService.updateAtribut(
        id,
        { kode, nama, tipe_isian, satuan, wajib, urutan, masuk_nama, opsi },
        req.user!.id
      );
      return res.json({ success: true, message: 'Atribut berhasil diperbarui.', atribut: updated });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.delete(
  '/attributes/bulk',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const ids = Array.from(new Set(rawIds.map((x: unknown) => parseInt(String(x), 10)).filter((n: number) => Number.isFinite(n) && n > 0))) as number[];
      const preCheck = await CatalogService.canDeleteAtributBulk(ids);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Atribut terpilih tidak dapat dihapus.' });
      }

      const targetId = `bulk:${ids.map(String).sort().join(',')}`;
      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_attribute',
        targetId
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_attribute',
          targetId
        });
      }

      const result = await CatalogService.deleteAtributBulk(ids, req.user!.id);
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
  '/attributes/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const preCheck = await CatalogService.canDeleteAtribut(id);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Atribut tidak dapat dihapus.' });
      }

      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_attribute',
        String(id)
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_attribute',
          targetId: String(id)
        });
      }

      const result = await CatalogService.deleteAtribut(id, req.user!.id);
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

router.post(
  '/attributes/:id/options',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req, res) => {
    try {
      const atributId = parseInt(String(req.params.id), 10);
      const { nilai } = req.body;
      if (!nilai || String(nilai).trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Nilai opsi tidak boleh kosong.' });
      }

      const option = await CatalogService.addAtributOpsi(atributId, String(nilai).trim());
      return res.status(201).json({ success: true, option });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ============================================================================
// PRODUK (Single-Level SKU & Aturan ID)
// ============================================================================

router.get('/tipe-stok-suggestions', requireAuth, async (_req, res) => {
  try {
    const suggestions = await CatalogService.getTipeStokSuggestions();
    return res.json({ success: true, suggestions });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/products', requireAuth, async (req, res) => {
  try {
    const { jenis_id, kategori_id, kategori, kategori_barang, search, status } = req.query;
    const prods = await CatalogService.listProdukWithFullDetails({
      jenis_id: jenis_id || kategori_id ? parseInt(String(jenis_id || kategori_id), 10) : undefined,
      kategori: kategori as string,
      kategori_barang: kategori_barang as string,
      search: search as string,
      status: status as string
    });
    return res.json({ success: true, products: prods });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.get('/products/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(String(req.params.id), 10);
    const prod = await CatalogService.getProdukById(id);
    if (!prod) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan.' });
    return res.json({ success: true, product: prod });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.post(
  '/products',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const {
        jenis_id,
        nama,
        kategori,
        kategori_barang,
        tipe_stok,
        catatan,
        sumber_id,
        mode_stok,
        prefix_id,
        pola_id,
        roll_length_default,
        stok_awal,
        box_id
      } = req.body;
      if (!jenis_id || !nama) {
        return res.status(400).json({ success: false, message: 'Jenis dan nama produk wajib diisi.' });
      }

      const effectiveSumber = normalizeRouteSumberId(sumber_id, mode_stok);
      const effectiveMode = mode_stok === 'roll_meter' ? 'roll_meter' : 'per_id';
      const patternCheck = await validateActiveSnPatternRule(effectiveSumber, pola_id, effectiveMode);
      if (!patternCheck.valid) {
        return res.status(400).json({ success: false, message: patternCheck.message });
      }

      const created = await CatalogService.createProduk(
        {
          jenis_id: parseInt(String(jenis_id), 10),
          nama,
          kategori: kategori === 'recycle' ? 'recycle' : 'fast_moving',
          kategori_barang: kategori_barang === 'Alat' ? 'Alat' : 'Barang Habis Pakai',
          tipe_stok: tipe_stok ? String(tipe_stok) : undefined,
          catatan,
          sumber_id: effectiveSumber,
          mode_stok: effectiveMode,
          prefix_id,
          pola_id: patternCheck.normalizedPola ?? pola_id,
          roll_length_default: roll_length_default !== undefined && roll_length_default !== null ? Number(roll_length_default) : undefined,
          stok_awal: stok_awal ? parseInt(String(stok_awal), 10) : 0,
          box_id: box_id ? String(box_id) : undefined
        },
        req.user!.id
      );

      return res.status(201).json({ success: true, message: 'Produk berhasil dibuat.', product: created });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.put(
  '/products/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const {
        nama,
        kategori,
        kategori_barang,
        tipe_stok,
        catatan,
        sumber_id,
        mode_stok,
        prefix_id,
        pola_id,
        roll_length_default
      } = req.body;

      const shouldValidatePattern = sumber_id !== undefined || pola_id !== undefined || mode_stok !== undefined;
      let normalizedPatternPola: string | undefined;
      const existingProd = await CatalogService.getProdukById(id);
      const effectiveMode = mode_stok === 'roll_meter'
        ? 'roll_meter'
        : mode_stok !== undefined
          ? 'per_id'
          : existingProd?.mode_stok === 'roll_meter'
            ? 'roll_meter'
            : 'per_id';
      const effectiveSumber = sumber_id !== undefined || mode_stok !== undefined
        ? normalizeRouteSumberId(sumber_id ?? existingProd?.sumber_id, effectiveMode)
        : undefined;
      if (shouldValidatePattern) {
        const effectivePola = pola_id !== undefined ? pola_id : existingProd?.pola_id;
        const patternCheck = await validateActiveSnPatternRule(
          effectiveSumber ?? existingProd?.sumber_id,
          effectivePola,
          effectiveMode
        );
        if (!patternCheck.valid) {
          return res.status(400).json({ success: false, message: patternCheck.message });
        }
        normalizedPatternPola = patternCheck.normalizedPola;
      }

      const updated = await CatalogService.updateProduk(
        id,
        {
          nama,
          kategori: kategori === 'recycle' ? 'recycle' : 'fast_moving',
          kategori_barang: kategori_barang === 'Alat' ? 'Alat' : 'Barang Habis Pakai',
          tipe_stok: tipe_stok ? String(tipe_stok) : undefined,
          catatan,
          sumber_id: effectiveSumber,
          mode_stok: mode_stok !== undefined ? effectiveMode : undefined,
          prefix_id,
          pola_id: normalizedPatternPola ?? pola_id,
          roll_length_default: roll_length_default !== undefined ? (roll_length_default === null ? null : Number(roll_length_default)) : undefined
        },
        req.user!.id
      );

      const regenCount = Number(updated.regeneratedCount || 0);
      return res.json({
        success: true,
        message:
          regenCount > 0
            ? `Produk berhasil diperbarui dan ${regenCount} SN aktif di gudang telah di-generate ulang.`
            : 'Produk berhasil diperbarui.',
        product: updated,
        regeneratedCount: regenCount
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.put(
  '/products/:id/id-rule',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const produkId = parseInt(String(req.params.id), 10);
      const { nama, sumber_id, mode_stok, roll_length_default, prefix_id, pola_id, alasan, confirmation_token } = req.body;

      if (!alasan || String(alasan).trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Alasan koreksi wajib diisi.' });
      }

      const prod = await CatalogService.getProdukById(produkId);
      if (!prod) return res.status(404).json({ success: false, message: 'Produk tidak ditemukan.' });

      if (prod.id_dikunci) {
        const token = (req.headers['x-confirmation-token'] as string) || confirmation_token;
        const validation = await ConfirmationService.consumeConfirmationToken(
          token,
          req.user!.id,
          'change_id_rule',
          String(produkId)
        );
        if (!validation.valid) {
          return res.status(403).json({
            success: false,
            message: `Aturan ID produk ini sudah dikunci karena sudah pernah ada stok masuk. ${validation.message}`,
            requiresConfirmation: true,
            actionType: 'change_id_rule',
            targetId: String(produkId)
          });
        }
      }

      const effectiveRuleMode = mode_stok === 'roll_meter'
        ? 'roll_meter'
        : mode_stok !== undefined
          ? 'per_id'
          : prod.mode_stok === 'roll_meter'
            ? 'roll_meter'
            : 'per_id';
      const effectiveRuleSumber = normalizeRouteSumberId(sumber_id ?? prod.sumber_id, effectiveRuleMode);
      const effectiveRulePola = pola_id !== undefined ? pola_id : prod.pola_id;
      const patternCheck = await validateActiveSnPatternRule(effectiveRuleSumber, effectiveRulePola, effectiveRuleMode);
      if (!patternCheck.valid) {
        return res.status(400).json({ success: false, message: patternCheck.message });
      }

      const updated = await CatalogService.updateAturanIdProduk(
        produkId,
        {
          nama: typeof nama === 'string' ? nama : undefined,
          sumber_id: effectiveRuleSumber,
          mode_stok: effectiveRuleMode,
          roll_length_default: roll_length_default !== undefined && roll_length_default !== null ? Number(roll_length_default) : undefined,
          prefix_id,
          pola_id: patternCheck.normalizedPola ?? pola_id,
          alasan
        },
        req.user!.id
      );

      const regenCount = Number(updated.regeneratedCount || 0);
      return res.json({
        success: true,
        message:
          regenCount > 0
            ? `Produk & aturan ID berhasil diperbarui. ${regenCount} SN aktif di gudang telah di-generate ulang.`
            : 'Produk & aturan ID berhasil diperbarui.',
        product: updated,
        regeneratedCount: regenCount
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.post(
  '/products/move',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const rawIds = Array.isArray(req.body?.produk_ids)
        ? req.body.produk_ids
        : req.body?.produk_id
          ? [req.body.produk_id]
          : [];
      const produkIds = rawIds.map((x: unknown) => parseInt(String(x), 10)).filter((n: number) => Number.isFinite(n) && n > 0);
      const targetJenisId = parseInt(String(req.body?.target_jenis_id || 0), 10);

      if (produkIds.length === 0 || !Number.isFinite(targetJenisId) || targetJenisId <= 0) {
        return res.status(400).json({ success: false, message: 'produk_ids dan target_jenis_id wajib diisi.' });
      }

      const result = await CatalogService.moveProdukToCategory(produkIds, targetJenisId, req.user!.id);
      return res.json(result);
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

router.delete(
  '/products/bulk',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
      const ids = Array.from(new Set(rawIds.map((x: unknown) => parseInt(String(x), 10)).filter((n: number) => Number.isFinite(n) && n > 0))) as number[];
      const preCheck = await CatalogService.canDeleteProdukBulk(ids);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Produk terpilih tidak dapat dihapus.' });
      }

      const targetId = `bulk:${ids.map(String).sort().join(',')}`;
      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_product',
        targetId
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_product',
          targetId
        });
      }

      const result = await CatalogService.deleteProdukBulk(ids, req.user!.id);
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
  '/products/:id',
  requireAuth,
  requireFeature('catalog_manage'),
  async (req: AuthenticatedRequest, res: express.Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const preCheck = await CatalogService.canDeleteProduk(id);
      if (!preCheck.canDelete) {
        return res.status(400).json({ success: false, message: preCheck.message || 'Produk tidak dapat dihapus.' });
      }

      const confirmationToken = (req.headers['x-confirmation-token'] as string) || req.body?.confirmation_token;
      const validation = await ConfirmationService.consumeConfirmationToken(
        confirmationToken,
        req.user!.id,
        'delete_product',
        String(id)
      );
      if (!validation.valid) {
        return res.status(403).json({
          success: false,
          message: validation.message,
          requiresConfirmation: true,
          actionType: 'delete_product',
          targetId: String(id)
        });
      }

      const result = await CatalogService.deleteProduk(id, req.user!.id);
      if (!result.success) return res.status(400).json(result);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err.message });
    }
  }
);

// ============================================================================
// LABELS (Label Batch & Cetak A4 Presisi)
// ============================================================================

router.get('/labels', requireAuth, async (req, res) => {
  try {
    const jenisId = req.query.jenis_id ? parseInt(String(req.query.jenis_id), 10) : undefined;
    const labels = await CatalogService.getLabelData({ jenis_id: jenisId });
    return res.json({ success: true, labels });
  } catch (err: any) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
