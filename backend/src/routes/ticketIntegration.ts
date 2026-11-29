/**
 * Ticket Integration Router (Auto-Deduct Stock Webhook API, Stock Lookup, API Keys CRUD & Persistent Audit Logs)
 * FieldOps IT — Single Unified Model
 */

import express from 'express';
import crypto from 'crypto';
import { DbTxConnection, executeQuery, runTransaction } from '../db/database';
import { AuthenticatedRequest, requireAuth, requireFeature } from '../middleware/authMiddleware';
import { ActivityLogService } from '../services/activityLogService';
import { CatalogService } from '../services/catalogService';
import { StockService } from '../services/stockService';
import { getErrorMessage } from '../utils/errorUtils';

interface ApiKeyRecord {
  id: string;
  name: string;
  api_key_hash: string;
  system_name: string;
  allowed_actions?: string | string[] | null;
  is_active: boolean | number;
  created_at?: string;
  last_used_at?: string | null;
}

export type TicketIntegrationEventType =
  | 'CONSUME_SUCCESS'
  | 'CONSUME_FAILED'
  | 'STOCK_READ'
  | 'API_KEY_CREATED'
  | 'API_KEY_TOGGLED'
  | 'API_KEY_DELETED'
  | 'AUTH_FAILED';

export type TicketIntegrationSource = 'WEBHOOK' | 'SIMULATOR' | 'ADMIN_UI';

interface RecordTicketLogInput {
  eventType: TicketIntegrationEventType;
  source: TicketIntegrationSource;
  httpStatus: number;
  ticketId?: string | null;
  ticketTitle?: string | null;
  systemName?: string | null;
  technicianName?: string | null;
  apiKeyId?: string | null;
  apiKeyName?: string | null;
  actorName?: string | null;
  activityId?: string | null;
  items?: Array<{ sku?: string; name?: string; quantity: number; remainingQty?: number; unit?: string }> | null;
  message: string;
}

const VALID_ALLOWED_ACTIONS = new Set(['tickets.consume', 'inventory.read']);

const router = express.Router();

function parseAllowedActions(raw: string | string[] | null | undefined): string[] {
  if (Array.isArray(raw)) {
    return raw.map(v => String(v));
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(v => String(v));
    } catch {
      return ['tickets.consume', 'inventory.read'];
    }
  }
  return ['tickets.consume', 'inventory.read'];
}

async function recordTicketIntegrationLog(input: RecordTicketLogInput): Promise<void> {
  try {
    const id = `tlog-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const itemsJson = input.items ? JSON.stringify(input.items) : null;
    await executeQuery(
      `INSERT INTO ticket_integration_logs
        (id, event_type, source, http_status, ticket_id, ticket_title, system_name, technician_name, api_key_id, api_key_name, actor_name, activity_id, items_json, message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.eventType,
        input.source,
        input.httpStatus,
        input.ticketId ? String(input.ticketId).slice(0, 128) : null,
        input.ticketTitle ? String(input.ticketTitle).slice(0, 255) : null,
        input.systemName ? String(input.systemName).slice(0, 128) : null,
        input.technicianName ? String(input.technicianName).slice(0, 128) : null,
        input.apiKeyId ? String(input.apiKeyId).slice(0, 64) : null,
        input.apiKeyName ? String(input.apiKeyName).slice(0, 128) : null,
        input.actorName ? String(input.actorName).slice(0, 128) : null,
        input.activityId ? String(input.activityId).slice(0, 64) : null,
        itemsJson,
        String(input.message || '').slice(0, 1000)
      ]
    );
  } catch {
    // Non-blocking audit logging: jangan gagalkan operasi utama jika tabel log sedang bermasalah
  }
}

async function authenticateApiKey(
  req: express.Request,
  requiredAction?: 'tickets.consume' | 'inventory.read'
): Promise<{
  valid: boolean;
  statusCode?: number;
  keyRecord?: ApiKeyRecord;
  error?: string;
}> {
  const apiKeyHeader = req.headers['x-api-key'] || req.headers['x-app-api-key'];
  const authHeader = req.headers['authorization'];
  const bearerKey = typeof authHeader === 'string' && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const rawKey = String((Array.isArray(apiKeyHeader) ? apiKeyHeader[0] : apiKeyHeader) || bearerKey || '').trim();

  if (!rawKey) {
    return {
      valid: false,
      statusCode: 401,
      error: 'API Key wajib disertakan pada header X-API-Key atau Authorization: Bearer <token>.'
    };
  }

  const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

  const rows = await executeQuery<ApiKeyRecord>(
    'SELECT * FROM api_keys WHERE api_key_hash = ?',
    [keyHash]
  );

  let matched: ApiKeyRecord | undefined = rows[0];

  if (!matched) {
    const allRows = await executeQuery<ApiKeyRecord>('SELECT * FROM api_keys');
    matched = allRows.find(
      k => k.api_key_hash === keyHash || (!/^[a-f0-9]{64}$/i.test(k.api_key_hash) && k.api_key_hash === rawKey)
    );
  }

  if (!matched) {
    return {
      valid: false,
      statusCode: 401,
      error: 'API Key tidak valid atau telah dicabut.'
    };
  }

  if (!matched.is_active) {
    return {
      valid: false,
      statusCode: 401,
      keyRecord: matched,
      error: 'API Key sedang dinonaktifkan.'
    };
  }

  if (requiredAction) {
    const allowed = parseAllowedActions(matched.allowed_actions);
    if (!allowed.includes(requiredAction)) {
      return {
        valid: false,
        statusCode: 403,
        keyRecord: matched,
        error: `API Key tidak memiliki izin "${requiredAction}".`
      };
    }
  }

  return { valid: true, keyRecord: matched };
}

async function getStockInTx(conn: DbTxConnection, tipeId: number): Promise<number> {
  const sjRows = (await conn.query(
    'SELECT COALESCE(SUM(GREATEST(0, jumlah - COALESCE(reserved_qty, 0))), 0) as total FROM stok_jumlah WHERE tipe_id = ?',
    [tipeId]
  )) as Array<{ total?: number | string }>;
  const itemRows = (await conn.query(
    `SELECT COUNT(*) as total FROM item WHERE tipe_id = ? AND status = 'aktif' AND (kondisi IS NULL OR kondisi != 'Rusak')`,
    [tipeId]
  )) as Array<{ total?: number | string }>;
  return Number(sjRows?.[0]?.total || 0) + Number(itemRows?.[0]?.total || 0);
}

interface ConsumeInput {
  ticketId: string;
  ticketTitle: string;
  systemName?: string;
  technicianName?: string;
  items: Array<{ sku?: string; kode_id?: string; quantity?: number | string }>;
}

async function executeTicketConsumption(
  input: ConsumeInput,
  ctx: {
    source: 'WEBHOOK' | 'SIMULATOR';
    keyRecord?: ApiKeyRecord;
    actorUser?: { id: string; name: string };
  }
) {
  const cleanTicketId = String(input.ticketId || '').trim();
  const cleanTicketTitle = String(input.ticketTitle || '').trim();
  const cleanSystemName = String(
    input.systemName || ctx.keyRecord?.system_name || (ctx.source === 'SIMULATOR' ? 'Simulator Integrasi' : 'Sistem Tiket')
  ).trim();
  const cleanTechnician = String(input.technicianName || ctx.actorUser?.name || 'Teknisi Lapangan Tiket').trim();

  if (!cleanTicketId || !cleanTicketTitle || !Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Payload tidak lengkap. Wajib menyertakan ticketId, ticketTitle, dan array items [{ sku, quantity }].');
  }

  return await runTransaction(async (conn) => {
    const processed: Array<{
      sku: string;
      name: string;
      deductedQty: number;
      remainingQty: number;
      unit: string;
      status: string;
    }> = [];
    const lowStockAlerts: string[] = [];
    const activityIds: string[] = [];

    for (const reqIt of input.items) {
      const sku = String(reqIt?.sku || reqIt?.kode_id || '').trim();
      const qty = parseInt(String(reqIt?.quantity ?? 1), 10);

      if (!sku || !Number.isFinite(qty) || qty <= 0) {
        throw new Error(`Item ${JSON.stringify(reqIt)} tidak valid. SKU/Kode dan kuantitas (> 0) wajib diisi.`);
      }

      // 1. Cek jika cocok langsung ke kode_id item fisik
      const itemDup = await StockService.checkDuplicateKodeId(sku);
      if (itemDup.exists && itemDup.item) {
        if (qty !== 1) {
          throw new Error(`SKU "${sku}" adalah Serial Number unit tunggal. Kuantitas wajib bernilai 1.`);
        }
        if (itemDup.item.status !== 'aktif' || itemDup.item.kondisi === 'Rusak') {
          throw new Error(`Item "${sku}" tidak tersedia (${itemDup.item.status} / ${itemDup.item.kondisi || 'Baik'}).`);
        }

        await conn.query("UPDATE item SET status = 'keluar' WHERE id = ?", [itemDup.item.id]);
        const remaining = await getStockInTx(conn, itemDup.item.tipe_id);

        const actorId = ctx.actorUser?.id || 'api-system';
        const recordedByNama = ctx.source === 'SIMULATOR'
          ? `${ctx.actorUser?.name || 'Admin'} (Simulator)`
          : (cleanSystemName || ctx.keyRecord?.name || 'Sistem Tiket');

        const act = await ActivityLogService.recordActivity({
          aksi: 'barang_keluar',
          pelaku_id: actorId,
          actor_id: actorId,
          actor_nama: cleanTechnician,
          recorded_by_id: actorId,
          recorded_by_nama: recordedByNama,
          tipe_mutasi: 'KELUAR',
          reference_type: 'EXTERNAL_TICKET',
          reference_number: cleanTicketId,
          recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
          box_asal: itemDup.item.kode_box,
          qty_total: 1,
          catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
          details: [
            {
              tipe_id: itemDup.item.tipe_id,
              item_id: itemDup.item.id,
              kode_id: itemDup.item.kode_id,
              nama_snapshot: `${itemDup.item.nama_produk} - ${itemDup.item.nama_tipe}`,
              jumlah: 1,
              status_sebelum: 'aktif',
              status_sesudah: 'keluar'
            }
          ]
        }, conn);

        if (act?.idAktivitas) activityIds.push(act.idAktivitas);

        processed.push({
          sku: itemDup.item.kode_id,
          name: `${itemDup.item.nama_produk} - ${itemDup.item.nama_tipe}`,
          deductedQty: 1,
          remainingQty: remaining,
          unit: itemDup.item.tipe_stok || 'unit',
          status: remaining === 0 ? 'OUT_OF_STOCK' : remaining <= 3 ? 'LOW_STOCK' : 'NORMAL'
        });
        if (remaining <= 3) lowStockAlerts.push(`${itemDup.item.nama_produk} - ${itemDup.item.nama_tipe}`);
        continue;
      }

      // 2. Cocokkan ke tipe berdasarkan prefix_id, nama_tipe, TIPE-<id>, atau nama produk
      const tipeRows = (await conn.query(
        `SELECT t.id, t.nama_tipe, t.prefix_id, p.nama as produk_nama, p.tipe_stok
         FROM tipe t
         JOIN produk p ON t.produk_id = p.id
         WHERE t.aktif = 1 AND p.aktif = 1
           AND (UPPER(t.prefix_id) = UPPER(?) OR UPPER(t.nama_tipe) = UPPER(?) OR CONCAT('TIPE-', t.id) = UPPER(?) OR UPPER(p.nama) = UPPER(?))
         LIMIT 1`,
        [sku, sku, sku, sku]
      )) as Array<{ id: number; nama_tipe: string; prefix_id?: string | null; produk_nama?: string; tipe_stok?: string }>;

      const matchedTipe = tipeRows[0];
      if (!matchedTipe) {
        throw new Error(`SKU / Tipe "${sku}" tidak ditemukan di master katalog.`);
      }

      const totalAvail = await getStockInTx(conn, matchedTipe.id);
      if (totalAvail < qty) {
        throw new Error(`Stok "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" (${sku}) tidak mencukupi! Tersedia: ${totalAvail}, Diminta: ${qty}.`);
      }

      const tipeItems = await StockService.getItemsByTipe(matchedTipe.id, { excludeRusak: true });
      const activeBoxRows = tipeItems.stokJumlah.filter(sj => Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0)) > 0);

      if (activeBoxRows.length > 0) {
        let remainingToDeduct = qty;
        for (const sj of activeBoxRows) {
          if (remainingToDeduct <= 0) break;
          const availBox = Math.max(0, Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0));
          if (availBox <= 0) continue;
          const take = Math.min(availBox, remainingToDeduct);
          await conn.query(
            'UPDATE stok_jumlah SET jumlah = jumlah - ? WHERE tipe_id = ? AND box_id = ?',
            [take, matchedTipe.id, sj.box_id]
          );
          remainingToDeduct -= take;
        }
        if (remainingToDeduct > 0) {
          throw new Error(`Stok bebas di box untuk "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" tidak mencukupi.`);
        }
      } else {
        const eligibleItems = tipeItems.items.filter(it => it.status === 'aktif' && it.kondisi !== 'Rusak');
        if (eligibleItems.length < qty) {
          throw new Error(`Item fisik tersedia untuk "${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}" tidak mencukupi (${eligibleItems.length} < ${qty}).`);
        }
        const toPick = eligibleItems.slice(0, qty);
        for (const it of toPick) {
          await conn.query("UPDATE item SET status = 'keluar' WHERE id = ?", [it.id]);
        }
      }

      const nextStock = await getStockInTx(conn, matchedTipe.id);
      const actorId = ctx.actorUser?.id || 'api-system';
      const recordedByNama = ctx.source === 'SIMULATOR'
        ? `${ctx.actorUser?.name || 'Admin'} (Simulator)`
        : (cleanSystemName || ctx.keyRecord?.name || 'Sistem Tiket');

      const act = await ActivityLogService.recordActivity({
        aksi: 'barang_keluar',
        pelaku_id: actorId,
        actor_id: actorId,
        actor_nama: cleanTechnician,
        recorded_by_id: actorId,
        recorded_by_nama: recordedByNama,
        tipe_mutasi: 'KELUAR',
        reference_type: 'EXTERNAL_TICKET',
        reference_number: cleanTicketId,
        recipient_destination: `${cleanTechnician} (${cleanSystemName})`,
        qty_total: qty,
        catatan: `${cleanSystemName}: ${cleanTicketTitle}`,
        details: [
          {
            tipe_id: matchedTipe.id,
            item_id: null,
            kode_id: matchedTipe.prefix_id || `TIPE-${matchedTipe.id}`,
            nama_snapshot: `${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}`,
            jumlah: qty,
            status_sebelum: 'aktif',
            status_sesudah: 'keluar'
          }
        ]
      }, conn);

      if (act?.idAktivitas) activityIds.push(act.idAktivitas);

      processed.push({
        sku,
        name: `${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}`,
        deductedQty: qty,
        remainingQty: nextStock,
        unit: matchedTipe.tipe_stok || 'unit',
        status: nextStock === 0 ? 'OUT_OF_STOCK' : nextStock <= 3 ? 'LOW_STOCK' : 'NORMAL'
      });

      if (nextStock <= 3) {
        lowStockAlerts.push(`${matchedTipe.produk_nama} - ${matchedTipe.nama_tipe}`);
      }
    }

    if (ctx.keyRecord?.id) {
      await conn.query('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [ctx.keyRecord.id]);
    }

    return {
      success: true,
      message: `Pemotongan stok otomatis untuk tiket "${cleanTicketId}" berhasil diproses.`,
      ticketId: cleanTicketId,
      ticketTitle: cleanTicketTitle,
      systemName: cleanSystemName,
      technicianName: cleanTechnician,
      source: ctx.source,
      activityIds,
      processedItems: processed,
      lowStockAlerts
    };
  });
}

/**
 * GET /api/tickets/stock
 * Endpoint eksternal terautentikasi API Key untuk mengecek daftar SKU & sisa stok katalog
 */
router.get('/stock', async (req: express.Request, res: express.Response) => {
  try {
    const authRes = await authenticateApiKey(req, 'inventory.read');
    if (!authRes.valid) {
      const status = authRes.statusCode || 401;
      await recordTicketIntegrationLog({
        eventType: 'AUTH_FAILED',
        source: 'WEBHOOK',
        httpStatus: status,
        systemName: authRes.keyRecord?.system_name || null,
        apiKeyId: authRes.keyRecord?.id || null,
        apiKeyName: authRes.keyRecord?.name || null,
        message: `GET /api/tickets/stock ditolak: ${authRes.error || 'Otentikasi gagal'}`
      });
      return res.status(status).json({ success: false, message: authRes.error });
    }

    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
    const skuFilter = req.query.sku ? String(req.query.sku).trim().toUpperCase() : '';
    const limitRaw = req.query.limit ? parseInt(String(req.query.limit), 10) : 50;
    const offsetRaw = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const limit = Number.isFinite(limitRaw) ? Math.min(200, Math.max(1, limitRaw)) : 50;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const prods = await CatalogService.listProdukWithFullDetails();
    const allVariants: Array<{
      sku: string;
      tipeId: number;
      produkId: number;
      produkNama: string;
      namaTipe: string;
      kategoriNama: string;
      kategoriBarang: string;
      unit: string;
      modeStok: string;
      prefixId: string | null;
      stokTersedia: number;
      stokDipesan: number;
      stokRusak: number;
      statusStok: string;
      sebaranBox: Array<{ boxKode: string; jumlah: number }>;
    }> = [];

    for (const p of prods) {
      for (const t of p.tipes || []) {
        const sku = (t.prefix_id && t.prefix_id.trim()) ? t.prefix_id.trim() : `TIPE-${t.id}`;
        const row = {
          sku,
          tipeId: t.id,
          produkId: p.id,
          produkNama: p.nama,
          namaTipe: t.nama_tipe,
          kategoriNama: p.jenis_nama || p.kategori_nama || '-',
          kategoriBarang: p.kategori_barang || 'Barang Habis Pakai',
          unit: p.tipe_stok || 'unit',
          modeStok: t.mode_stok,
          prefixId: t.prefix_id || null,
          stokTersedia: Number(t.stok_tersedia || 0),
          stokDipesan: Number(t.stok_dipesan || 0),
          stokRusak: Number(t.stok_rusak || 0),
          statusStok: t.status_stok || 'aman',
          sebaranBox: (t.sebaran_box || []).map(sb => ({
            boxKode: sb.box_kode,
            jumlah: Number(sb.jumlah || 0)
          }))
        };

        if (skuFilter) {
          const matchesSku =
            row.sku.toUpperCase() === skuFilter ||
            `TIPE-${t.id}` === skuFilter ||
            (t.prefix_id && t.prefix_id.trim().toUpperCase() === skuFilter) ||
            t.nama_tipe.trim().toUpperCase() === skuFilter;
          if (!matchesSku) continue;
        }

        if (search) {
          const hay = [
            row.sku,
            `TIPE-${t.id}`,
            row.produkNama,
            row.namaTipe,
            row.kategoriNama,
            row.prefixId || ''
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(search)) continue;
        }

        allVariants.push(row);
      }
    }

    const total = allVariants.length;
    const items = allVariants.slice(offset, offset + limit);

    if (authRes.keyRecord?.id) {
      await executeQuery('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [authRes.keyRecord.id]);
    }

    await recordTicketIntegrationLog({
      eventType: 'STOCK_READ',
      source: 'WEBHOOK',
      httpStatus: 200,
      systemName: authRes.keyRecord?.system_name || null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      message: `Query stok katalog (${items.length} dari ${total} varian${skuFilter ? `, filter SKU: ${skuFilter}` : search ? `, pencarian: "${search}"` : ''})`
    });

    return res.json({
      success: true,
      total,
      limit,
      offset,
      items
    });
  } catch (err: unknown) {
    return res.status(500).json({
      success: false,
      message: getErrorMessage(err, 'Gagal membaca stok katalog.')
    });
  }
});

/**
 * POST /api/tickets/consume
 * Webhook resmi auto-deduct data barang oleh sistem tiket eksternal (Jira, GLPI, Zendesk, Custom Web)
 */
router.post('/consume', async (req: express.Request, res: express.Response) => {
  const { ticketId, ticketTitle, systemName, technicianName, items: requestedItems } = req.body || {};

  const authRes = await authenticateApiKey(req, 'tickets.consume');
  if (!authRes.valid) {
    const status = authRes.statusCode || 401;
    await recordTicketIntegrationLog({
      eventType: 'AUTH_FAILED',
      source: 'WEBHOOK',
      httpStatus: status,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      message: `POST /api/tickets/consume ditolak: ${authRes.error || 'Otentikasi gagal'}`
    });
    return res.status(status).json({ success: false, message: authRes.error });
  }

  try {
    const result = await executeTicketConsumption(
      { ticketId, ticketTitle, systemName, technicianName, items: requestedItems },
      { source: 'WEBHOOK', keyRecord: authRes.keyRecord }
    );

    await recordTicketIntegrationLog({
      eventType: 'CONSUME_SUCCESS',
      source: 'WEBHOOK',
      httpStatus: 200,
      ticketId: result.ticketId,
      ticketTitle: result.ticketTitle,
      systemName: result.systemName,
      technicianName: result.technicianName,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      activityId: result.activityIds[0] || null,
      items: result.processedItems.map(p => ({
        sku: p.sku,
        name: p.name,
        quantity: p.deductedQty,
        remainingQty: p.remainingQty,
        unit: p.unit
      })),
      message: result.message
    });

    return res.status(200).json(result);
  } catch (err: unknown) {
    const errMsg = getErrorMessage(err, 'Gagal memproses pemotongan stok tiket.');
    await recordTicketIntegrationLog({
      eventType: 'CONSUME_FAILED',
      source: 'WEBHOOK',
      httpStatus: 400,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : authRes.keyRecord?.system_name || null,
      technicianName: technicianName ? String(technicianName) : null,
      apiKeyId: authRes.keyRecord?.id || null,
      apiKeyName: authRes.keyRecord?.name || null,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity || 1)
          }))
        : null,
      message: errMsg
    });
    return res.status(400).json({
      success: false,
      message: errMsg
    });
  }
});

/**
 * POST /api/tickets/simulate
 * Endpoint simulator resmi di dalam UI Hub Integrasi Tiket (memanggil engine pemotongan tiket yang sama)
 */
router.post('/simulate', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res: express.Response) => {
  const { ticketId, ticketTitle, systemName, technicianName, items: requestedItems } = req.body || {};
  try {
    const result = await executeTicketConsumption(
      { ticketId, ticketTitle, systemName, technicianName, items: requestedItems },
      {
        source: 'SIMULATOR',
        actorUser: { id: req.user!.id, name: req.user!.name }
      }
    );

    await recordTicketIntegrationLog({
      eventType: 'CONSUME_SUCCESS',
      source: 'SIMULATOR',
      httpStatus: 200,
      ticketId: result.ticketId,
      ticketTitle: result.ticketTitle,
      systemName: result.systemName,
      technicianName: result.technicianName,
      actorName: req.user!.name,
      activityId: result.activityIds[0] || null,
      items: result.processedItems.map(p => ({
        sku: p.sku,
        name: p.name,
        quantity: p.deductedQty,
        remainingQty: p.remainingQty,
        unit: p.unit
      })),
      message: result.message
    });

    return res.status(200).json(result);
  } catch (err: unknown) {
    const errMsg = getErrorMessage(err, 'Simulasi pemotongan stok tiket gagal.');
    await recordTicketIntegrationLog({
      eventType: 'CONSUME_FAILED',
      source: 'SIMULATOR',
      httpStatus: 400,
      ticketId: ticketId ? String(ticketId) : null,
      ticketTitle: ticketTitle ? String(ticketTitle) : null,
      systemName: systemName ? String(systemName) : 'Simulator Integrasi',
      technicianName: technicianName ? String(technicianName) : req.user!.name,
      actorName: req.user!.name,
      items: Array.isArray(requestedItems)
        ? requestedItems.map((it: any) => ({
            sku: String(it?.sku || it?.kode_id || ''),
            name: String(it?.sku || it?.kode_id || ''),
            quantity: Number(it?.quantity || 1)
          }))
        : null,
      message: errMsg
    });
    return res.status(400).json({
      success: false,
      message: errMsg
    });
  }
});

// GET /api/tickets/keys
router.get('/keys', requireAuth, requireFeature('integration_tickets'), async (_req, res) => {
  try {
    const keys = await executeQuery<Omit<ApiKeyRecord, 'api_key_hash'>>(
      'SELECT id, name, system_name, allowed_actions, is_active, created_at, last_used_at FROM api_keys ORDER BY created_at DESC'
    );
    const normalized = keys.map(k => ({
      id: k.id,
      name: k.name,
      system_name: k.system_name,
      allowed_actions: parseAllowedActions(k.allowed_actions),
      is_active: Boolean(k.is_active),
      created_at: k.created_at,
      last_used_at: k.last_used_at || null
    }));
    res.json({ success: true, keys: normalized });
  } catch (err: unknown) {
    res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// POST /api/tickets/keys
router.post('/keys', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const { name, systemName, allowedActions } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanSystem = String(systemName || '').trim();
    if (!cleanName || !cleanSystem) {
      return res.status(400).json({ success: false, message: 'Nama dan Nama Sistem wajib diisi.' });
    }

    let sanitizedActions = ['tickets.consume', 'inventory.read'];
    if (Array.isArray(allowedActions) && allowedActions.length > 0) {
      const filtered = allowedActions.map(String).filter(a => VALID_ALLOWED_ACTIONS.has(a));
      if (filtered.length === 0) {
        return res.status(400).json({ success: false, message: 'Minimal pilih 1 izin aksi API Key yang valid.' });
      }
      sanitizedActions = Array.from(new Set(filtered));
    }

    const rawKey = `fops_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const keyId = `key-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    await executeQuery(
      `INSERT INTO api_keys (id, name, api_key_hash, system_name, allowed_actions, is_active)
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      [keyId, cleanName, keyHash, cleanSystem, JSON.stringify(sanitizedActions)]
    );

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_CREATED',
      source: 'ADMIN_UI',
      httpStatus: 201,
      systemName: cleanSystem,
      apiKeyId: keyId,
      apiKeyName: cleanName,
      actorName: req.user!.name,
      message: `API Key baru "${cleanName}" (${cleanSystem}) dibuat oleh ${req.user!.name}.`
    });

    res.status(201).json({
      success: true,
      message: 'API Key berhasil digenerate. Harap simpan key ini sekarang, karena tidak akan ditampilkan kembali.',
      apiKey: rawKey,
      keyId,
      name: cleanName,
      systemName: cleanSystem,
      allowedActions: sanitizedActions
    });
  } catch (err: unknown) {
    res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// PATCH /api/tickets/keys/:id (Toggle / set is_active secara permanen)
router.patch('/keys/:id', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const keyId = String(req.params.id || '').trim();
    const existingRows = await executeQuery<ApiKeyRecord>('SELECT * FROM api_keys WHERE id = ?', [keyId]);
    if (!existingRows || existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'API Key tidak ditemukan.' });
    }
    const existing = existingRows[0];
    const requested = req.body?.isActive ?? req.body?.is_active;
    const nextActive = requested !== undefined ? Boolean(requested) : !Boolean(existing.is_active);

    await executeQuery('UPDATE api_keys SET is_active = ? WHERE id = ?', [nextActive ? 1 : 0, keyId]);

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_TOGGLED',
      source: 'ADMIN_UI',
      httpStatus: 200,
      systemName: existing.system_name,
      apiKeyId: existing.id,
      apiKeyName: existing.name,
      actorName: req.user!.name,
      message: `Status API Key "${existing.name}" diubah menjadi ${nextActive ? 'AKTIF' : 'NONAKTIF'} oleh ${req.user!.name}.`
    });

    return res.json({
      success: true,
      message: `API Key "${existing.name}" berhasil ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
      key: {
        id: existing.id,
        name: existing.name,
        system_name: existing.system_name,
        is_active: nextActive,
        allowed_actions: parseAllowedActions(existing.allowed_actions),
        created_at: existing.created_at,
        last_used_at: existing.last_used_at || null
      }
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// DELETE /api/tickets/keys/:id (Hapus API Key secara permanen)
router.delete('/keys/:id', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res) => {
  try {
    const keyId = String(req.params.id || '').trim();
    const existingRows = await executeQuery<ApiKeyRecord>('SELECT * FROM api_keys WHERE id = ?', [keyId]);
    if (!existingRows || existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'API Key tidak ditemukan.' });
    }
    const existing = existingRows[0];

    await executeQuery('DELETE FROM api_keys WHERE id = ?', [keyId]);

    await recordTicketIntegrationLog({
      eventType: 'API_KEY_DELETED',
      source: 'ADMIN_UI',
      httpStatus: 200,
      systemName: existing.system_name,
      apiKeyId: existing.id,
      apiKeyName: existing.name,
      actorName: req.user!.name,
      message: `API Key "${existing.name}" (${existing.system_name}) dihapus permanen oleh ${req.user!.name}.`
    });

    return res.json({
      success: true,
      message: `API Key "${existing.name}" berhasil dihapus.`
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

// GET /api/tickets/logs (Log Aktivitas Persisten di dalam fitur Integrasi Tiket)
router.get('/logs', requireAuth, requireFeature('integration_tickets'), async (req: AuthenticatedRequest, res: express.Response) => {
  try {
    const source = req.query.source ? String(req.query.source).trim().toUpperCase() : '';
    const eventType = req.query.eventType ? String(req.query.eventType).trim().toUpperCase() : '';
    const status = req.query.status ? String(req.query.status).trim().toLowerCase() : '';
    const search = req.query.search ? String(req.query.search).trim() : '';
    const limitRaw = req.query.limit ? parseInt(String(req.query.limit), 10) : 100;
    const offsetRaw = req.query.offset ? parseInt(String(req.query.offset), 10) : 0;
    const limit = Number.isFinite(limitRaw) ? Math.min(500, Math.max(1, limitRaw)) : 100;
    const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (source && source !== 'ALL') {
      conditions.push('source = ?');
      params.push(source);
    }
    if (eventType && eventType !== 'ALL') {
      conditions.push('event_type = ?');
      params.push(eventType);
    }
    if (status === 'success') {
      conditions.push('http_status < 400');
    } else if (status === 'failed') {
      conditions.push('http_status >= 400');
    }
    if (search) {
      const like = `%${search}%`;
      conditions.push(
        '(ticket_id LIKE ? OR ticket_title LIKE ? OR system_name LIKE ? OR technician_name LIKE ? OR api_key_name LIKE ? OR actor_name LIKE ? OR activity_id LIKE ? OR message LIKE ? OR items_json LIKE ?)'
      );
      for (let i = 0; i < 9; i++) params.push(like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRows = await executeQuery<{ total: number | string }>(
      `SELECT COUNT(*) AS total FROM ticket_integration_logs ${whereClause}`,
      params
    );
    const total = Number(countRows?.[0]?.total || 0);

    const rows = await executeQuery<any>(
      `SELECT * FROM ticket_integration_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const logs = rows.map(row => {
      let items: Array<{ sku?: string; name?: string; quantity: number; remainingQty?: number; unit?: string }> = [];
      if (row.items_json) {
        try {
          const parsed = JSON.parse(row.items_json);
          if (Array.isArray(parsed)) items = parsed;
        } catch {
          items = [];
        }
      }
      return {
        id: row.id,
        eventType: row.event_type,
        source: row.source,
        httpStatus: Number(row.http_status || 200),
        ticketId: row.ticket_id || null,
        ticketTitle: row.ticket_title || null,
        systemName: row.system_name || null,
        technicianName: row.technician_name || null,
        apiKeyId: row.api_key_id || null,
        apiKeyName: row.api_key_name || null,
        actorName: row.actor_name || null,
        activityId: row.activity_id || null,
        items,
        message: row.message || '',
        createdAt: row.created_at
      };
    });

    return res.json({
      success: true,
      total,
      limit,
      offset,
      logs
    });
  } catch (err: unknown) {
    return res.status(500).json({ success: false, message: getErrorMessage(err) });
  }
});

export default router;
