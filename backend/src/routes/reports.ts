/**
 * Weekly Reports, Clock Debug & Data Export Router (v1.4.0 Produk-Only + Strict WIB Boundaries + CWE-1236)
 * FieldOps IT — Single Unified Source of Truth
 */

import express from 'express';
import { AuthenticatedRequest, requireAuth, requireFeature } from '../middleware/authMiddleware';
import { CatalogService } from '../services/catalogService';
import { ActivityLogService } from '../services/activityLogService';
import { SettingService } from '../services/settingService';
import { sanitizeFormulaInput } from '../utils/security';
import {
  APP_TIMEZONE,
  formatWibDateTime,
  getWibDateKey,
  getWibDaysRange,
  getWibWeekRange,
  nowUtcIso
} from '../utils/timezone';

const router = express.Router();

export interface ReportSignerConfig {
  roleLabel: string;
  name: string;
  title: string;
  useCurrentUser: boolean;
}

export interface ReportApprovalConfig {
  companyName: string;
  divisionName: string;
  companyAddress: string;
  signers: [ReportSignerConfig, ReportSignerConfig, ReportSignerConfig];
}

export const DEFAULT_REPORT_APPROVAL_CONFIG: ReportApprovalConfig = {
  companyName: 'PT. SOLUSI INFORMATIKA LAPANGAN',
  divisionName: 'Divisi Operasional & Manajemen Infrastruktur IT Lapangan',
  companyAddress: 'Gedung Pusat Operasi IT · Jl. Sudirman Kav. 45, Jakarta Pusat · Telp: (021) 555-0199 · info@fieldops.id',
  signers: [
    {
      roleLabel: 'Dibuat Oleh (Admin Logistik)',
      name: 'Admin Logistik IT',
      title: 'Admin Inventori & Logistik IT',
      useCurrentUser: true
    },
    {
      roleLabel: 'Diverifikasi (Teknisi Lapangan)',
      name: 'Lead Field Technician',
      title: 'Lead Field Technician',
      useCurrentUser: false
    },
    {
      roleLabel: 'Disetujui Oleh (Supervisor IT)',
      name: 'Supervisor IT Infrastructure',
      title: 'Supervisor IT Infrastructure',
      useCurrentUser: false
    }
  ]
};

function sanitizeApprovalConfig(raw: any): ReportApprovalConfig {
  const companyName = String(raw?.companyName || '').trim() || DEFAULT_REPORT_APPROVAL_CONFIG.companyName;
  const divisionName = String(raw?.divisionName || '').trim() || DEFAULT_REPORT_APPROVAL_CONFIG.divisionName;
  const companyAddress = String(raw?.companyAddress || '').trim() || DEFAULT_REPORT_APPROVAL_CONFIG.companyAddress;
  const rawSigners = Array.isArray(raw?.signers) ? raw.signers : [];

  const normalizedSigners = DEFAULT_REPORT_APPROVAL_CONFIG.signers.map((def, idx) => {
    const s = rawSigners[idx] || {};
    return {
      roleLabel: String(s.roleLabel || '').trim() || def.roleLabel,
      name: String(s.name || '').trim() || def.name,
      title: String(s.title || '').trim() || def.title,
      useCurrentUser: s.useCurrentUser !== undefined ? Boolean(s.useCurrentUser) : def.useCurrentUser
    };
  }) as [ReportSignerConfig, ReportSignerConfig, ReportSignerConfig];

  return {
    companyName,
    divisionName,
    companyAddress,
    signers: normalizedSigners
  };
}

/**
 * GET /api/reports/approval-config
 */
router.get('/approval-config', requireAuth, async (_req, res) => {
  try {
    const raw = await SettingService.getJSON<any>('REPORT_APPROVAL_CONFIG');
    const config = sanitizeApprovalConfig(raw && Object.keys(raw).length > 0 ? raw : DEFAULT_REPORT_APPROVAL_CONFIG);
    return res.json({ success: true, config });
  } catch (err: any) {
    return res.json({ success: true, config: DEFAULT_REPORT_APPROVAL_CONFIG, fallback: err?.message });
  }
});

/**
 * PUT /api/reports/approval-config
 */
router.put(
  '/approval-config',
  requireAuth,
  requireFeature('reports_config'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const sanitized = sanitizeApprovalConfig(req.body);
      await SettingService.set(
        'REPORT_APPROVAL_CONFIG',
        JSON.stringify(sanitized),
        'Konfigurasi Kop Surat dan Penandatangan Lembar Pengesahan Laporan Stok'
      );

      await ActivityLogService.recordActivity({
        aksi: 'ubah_pengaturan',
        pelaku_id: req.user!.id,
        catatan: `Memperbarui konfigurasi Kop & Lembar Pengesahan laporan (${sanitized.companyName})`
      });

      return res.json({
        success: true,
        message: 'Konfigurasi Kop & Lembar Pengesahan laporan berhasil disimpan.',
        config: sanitized
      });
    } catch (err: any) {
      return res.status(400).json({ success: false, message: err.message });
    }
  }
);

/**
 * GET /api/reports/debug-clock
 */
router.get('/debug-clock', requireAuth, (_req, res) => {
  const now = new Date();
  res.json({
    success: true,
    timezone: APP_TIMEZONE,
    processTzEnv: process.env.TZ || '(unset)',
    serverUtcIso: nowUtcIso(),
    serverWibFormatted: formatWibDateTime(now),
    serverWibDateKey: getWibDateKey(now),
    weekRangeWib: getWibWeekRange(0, now)
  });
});

/**
 * GET /api/reports/weekly
 */
router.get('/weekly', requireAuth, requireFeature('reports_view'), async (req, res) => {
  try {
    const rawWeek = String(req.query.week || 'current');
    const weekMode = rawWeek === 'previous' || rawWeek === 'all' ? rawWeek : 'current';
    const rawDateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const rawDateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
    const rawLabel = typeof req.query.label === 'string' ? req.query.label : '';
    const hasCustomRange = rawDateFrom.length > 0 || rawDateTo.length > 0;

    const now = new Date();
    const weekOffset = weekMode === 'previous' ? -1 : 0;
    const defaultWeekRange = getWibWeekRange(weekOffset, now);

    let effectiveMode: string = weekMode;
    let startUtcIso: string | undefined = weekMode === 'all' ? undefined : defaultWeekRange.startUtcIso;
    let endUtcIso: string | undefined = weekMode === 'all' ? undefined : defaultWeekRange.endUtcIso;
    let startDateWib = defaultWeekRange.startDateWib;
    let endDateWib = defaultWeekRange.endDateWib;
    let periodLabel = weekMode === 'all' ? 'Seluruh Riwayat Waktu (WIB)' : defaultWeekRange.label;

    if (hasCustomRange) {
      if (!rawDateFrom || !rawDateTo) {
        return res.status(400).json({
          success: false,
          message: 'Rentang tanggal laporan harus menyertakan tanggal awal dan tanggal akhir.'
        });
      }
      const fromMs = Date.parse(rawDateFrom);
      const toMs = Date.parse(rawDateTo);
      if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs) {
        return res.status(400).json({
          success: false,
          message: 'Format atau urutan rentang tanggal laporan tidak valid.'
        });
      }
      const fromDate = new Date(fromMs);
      const toDate = new Date(toMs);
      effectiveMode = 'custom';
      startUtcIso = fromDate.toISOString();
      endUtcIso = toDate.toISOString();
      startDateWib = getWibDateKey(fromDate);
      endDateWib = getWibDateKey(toDate);
      const sanitizedLabel = rawLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);
      periodLabel = sanitizedLabel || `${startDateWib} – ${endDateWib}`;
    }

    const REPORT_TX_LIMIT = 1000;
    const [products, transactions] = await Promise.all([
      CatalogService.listProdukWithFullDetails(),
      ActivityLogService.getTransactionsFeed({
        dateFrom: startUtcIso,
        dateTo: endUtcIso,
        limit: REPORT_TX_LIMIT
      })
    ]);

    let totalInQty = 0;
    let totalOutQty = 0;
    let totalInMeters = 0;
    let totalOutMeters = 0;
    let totalInTxCount = 0;
    let totalOutTxCount = 0;

    const movingStats = new Map<string, { itemId: string; name: string; sku: string; outQty: number; inQty: number }>();

    for (const tx of transactions) {
      const isMeterTx = tx.item_unit === 'meter';
      const isRollTx = tx.item_unit === 'roll';
      if (tx.type === 'IN') {
        if (!isMeterTx) totalInQty += Number(tx.quantity || 0);
        if (tx.meter_total) totalInMeters += Number(tx.meter_total || 0);
        totalInTxCount += 1;
      } else if (tx.type === 'OUT') {
        if (isMeterTx) {
          totalOutMeters += Number(tx.meter_total ?? tx.quantity ?? 0);
        } else {
          totalOutQty += Number(tx.quantity || 0);
          if (tx.meter_total) totalOutMeters += Number(tx.meter_total || 0);
        }
        totalOutTxCount += 1;
      }

      if (tx.type === 'IN' || tx.type === 'OUT') {
        for (const d of tx.details) {
          const key = d.produk_id ? `prod-${d.produk_id}` : d.nama_snapshot;
          const existing = movingStats.get(key) || {
            itemId: key,
            name: d.nama_snapshot,
            sku: d.kode_id || (d.produk_id ? `PROD-${d.produk_id}` : tx.id_aktivitas),
            outQty: 0,
            inQty: 0
          };
          const q = isRollTx ? 1 : Number(d.jumlah || 1);
          if (tx.type === 'OUT') existing.outQty += q;
          if (tx.type === 'IN') existing.inQty += q;
          movingStats.set(key, existing);
        }
      }
    }

    const topMoving = Array.from(movingStats.values())
      .sort((a, b) => (b.outQty + b.inQty) - (a.outQty + a.inQty))
      .slice(0, 8);

    let normalCount = 0;
    let lowCount = 0;
    let outCount = 0;
    let totalAvailableUnits = 0;
    let totalReservedUnits = 0;
    let totalDamagedUnits = 0;

    for (const p of products) {
      totalAvailableUnits += Number(p.stok_tersedia || 0);
      totalReservedUnits += Number(p.stok_dipesan || 0);
      totalDamagedUnits += Number(p.stok_rusak || 0);
      if (p.status_stok === 'habis') outCount++;
      else if (p.status_stok === 'menipis') lowCount++;
      else normalCount++;
    }

    const daysRange = getWibDaysRange(30, now);
    const all30DayTxs = await ActivityLogService.getTransactionsFeed({
      dateFrom: daysRange.startUtcIso,
      dateTo: daysRange.endUtcIso,
      limit: 1000
    });
    const dailyMap = new Map<string, { dateWib: string; inQty: number; outQty: number; inMeters: number; outMeters: number }>();
    for (const key of daysRange.dayKeys) {
      dailyMap.set(key, { dateWib: key, inQty: 0, outQty: 0, inMeters: 0, outMeters: 0 });
    }
    for (const tx of all30DayTxs) {
      const key = getWibDateKey(tx.occurred_at || tx.waktu);
      const bucket = dailyMap.get(key);
      if (bucket) {
        const isMeterTx = tx.item_unit === 'meter';
        if (tx.type === 'IN') {
          if (!isMeterTx) bucket.inQty += Number(tx.quantity || 0);
          if (tx.meter_total) bucket.inMeters += Number(tx.meter_total || 0);
        } else if (tx.type === 'OUT') {
          if (isMeterTx) {
            bucket.outMeters += Number(tx.meter_total ?? tx.quantity ?? 0);
          } else {
            bucket.outQty += Number(tx.quantity || 0);
            if (tx.meter_total) bucket.outMeters += Number(tx.meter_total || 0);
          }
        }
      }
    }

    res.json({
      success: true,
      reportPeriod: {
        mode: effectiveMode,
        startDate: startUtcIso ?? '',
        endDate: endUtcIso ?? '',
        startDateWib: effectiveMode === 'all' ? '' : startDateWib,
        endDateWib: effectiveMode === 'all' ? '' : endDateWib,
        label: periodLabel,
        timezone: APP_TIMEZONE,
        isCapped: transactions.length >= REPORT_TX_LIMIT
      },
      summary: {
        totalInQty,
        totalOutQty,
        totalInMeters: Number(totalInMeters.toFixed(2)),
        totalOutMeters: Number(totalOutMeters.toFixed(2)),
        totalInTxCount,
        totalOutTxCount,
        activeProductsCount: products.length,
        totalAvailableUnits,
        totalReservedUnits,
        totalDamagedUnits,
        heldByTechniciansCount: 0,
        stockStatusBreakdown: {
          normal: normalCount,
          lowStock: lowCount,
          outOfStock: outCount
        }
      },
      topMovingItems: topMoving,
      dailyTrendWib: Array.from(dailyMap.values()),
      transactions
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * GET /api/reports/export/csv
 * Ekspor CSV Katalog Tunggal Tersanitasi Penuh (CWE-1236 Prevention)
 */
router.get('/export/csv', requireAuth, requireFeature('reports_export'), async (_req, res) => {
  try {
    const products = await CatalogService.listProdukWithFullDetails();

    const headers = [
      'Jenis',
      'Nama Produk',
      'Kategori Barang',
      'Kategori Perputaran',
      'Mode Stok',
      'Aturan ID',
      'Jumlah Total',
      'Baru / Normal',
      'Rusak',
      'Dipesan',
      'Satuan',
      'Status Stok',
      'Sebaran Box'
    ];

    const rows: Array<Array<string | number>> = [];
    for (const p of products) {
      const boxesText = (p.sebaran_box || []).map(b => `${b.box_kode}:${b.jumlah}`).join('; ') || '-';
      const unitLabel = p.mode_stok === 'roll_meter' ? 'roll' : (p.tipe_stok || 'unit');
      rows.push([
        sanitizeFormulaInput(p.jenis_nama || ''),
        sanitizeFormulaInput(p.nama),
        sanitizeFormulaInput(p.kategori_barang || 'Barang Habis Pakai'),
        sanitizeFormulaInput(p.kategori),
        sanitizeFormulaInput((p.mode_stok || 'per_id').toUpperCase()),
        sanitizeFormulaInput((p.sumber_id || 'scan_sn').toUpperCase()),
        p.stok_total ?? p.total_stok ?? 0,
        p.stok_baru_normal ?? 0,
        p.stok_rusak ?? 0,
        p.stok_dipesan ?? 0,
        sanitizeFormulaInput(unitLabel),
        sanitizeFormulaInput((p.status_stok || 'aman').toUpperCase()),
        sanitizeFormulaInput(boxesText)
      ]);
    }

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=fieldops-inventory-${getWibDateKey(new Date())}.csv`);
    res.send(csvContent);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

export default router;
