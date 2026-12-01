import { executeQuery } from '../../db/database';
import { CatalogService } from '../../services/catalogService';
import { demoModeSqlPredicate, isDemoModeEnabled } from '../../utils/demoMode';

export interface TicketStockQueryParams {
  search: string;
  skuFilter: string;
  includeSn: boolean;
  snLimit: number;
  limit: number;
  offset: number;
}

export async function queryTicketStockVariants(params: TicketStockQueryParams) {
  const showDemo = await isDemoModeEnabled();
  const { search, skuFilter, includeSn, snLimit, limit, offset } = params;
  const searchTokens = search
    .split(/[\s/,|-]+/)
    .map(tok => tok.trim())
    .filter(Boolean);

  const snByTipe = new Map<number, Array<{ kodeId: string; boxKode: string; kondisi: string }>>();
  if (includeSn || Boolean(search) || Boolean(skuFilter)) {
    const snRows = await executeQuery<{
      kode_id: string;
      tipe_id: number;
      kondisi?: string | null;
      box_kode: string;
    }>(
      `SELECT i.kode_id, i.tipe_id, i.kondisi, b.kode AS box_kode
       FROM item i
       JOIN box b ON i.box_id = b.id
       WHERE i.status = 'aktif' AND (i.kondisi IS NULL OR i.kondisi != 'Rusak')${demoModeSqlPredicate('i', showDemo)}${demoModeSqlPredicate('b', showDemo)}
       ORDER BY i.kode_id ASC`
    );
    for (const sn of snRows) {
      const tId = Number(sn.tipe_id);
      const arr = snByTipe.get(tId) || [];
      arr.push({
        kodeId: sn.kode_id,
        boxKode: sn.box_kode || '',
        kondisi: sn.kondisi || 'Baik'
      });
      snByTipe.set(tId, arr);
    }
  }

  const prods = await CatalogService.listProdukWithFullDetails();
  const allVariants: Array<{
    sku: string;
    tipeId: number;
    produkId: number;
    name: string;
    produkNama: string;
    namaTipe: string;
    kategoriNama: string;
    kategoriBarang: string;
    unit: string;
    tracking: 'serial' | 'quantity';
    modeStok: string;
    prefixId: string | null;
    available: number;
    reserved: number;
    damaged: number;
    stockStatus: string;
    boxes: Array<{ boxKode: string; available: number; jumlah: number }>;
    availableSerialNumbers?: Array<{ kodeId: string; boxKode: string; kondisi: string }>;
    availableSerialNumbersTotal?: number;
  }> = [];

  for (const p of prods) {
    for (const t of p.tipes || []) {
      const sku = (t.prefix_id && t.prefix_id.trim()) ? t.prefix_id.trim() : `TIPE-${t.id}`;
      const allSnForTipe = snByTipe.get(t.id) || [];
      const available = Number(t.stok_tersedia || 0);
      const tracking: 'serial' | 'quantity' = t.mode_stok === 'jumlah' ? 'quantity' : 'serial';
      const boxes = (t.sebaran_box || []).map(sb => ({
        boxKode: sb.box_kode,
        available: Number(sb.jumlah || 0),
        jumlah: Number(sb.jumlah || 0)
      }));

      const row = {
        sku,
        tipeId: t.id,
        produkId: p.id,
        name: `${p.nama} - ${t.nama_tipe}`,
        produkNama: p.nama,
        namaTipe: t.nama_tipe,
        kategoriNama: p.jenis_nama || p.kategori_nama || '-',
        kategoriBarang: p.kategori_barang || 'Barang Habis Pakai',
        unit: p.tipe_stok || 'unit',
        tracking,
        modeStok: t.mode_stok,
        prefixId: t.prefix_id || null,
        available,
        reserved: Number(t.stok_dipesan || 0),
        damaged: Number(t.stok_rusak || 0),
        stockStatus: t.status_stok || (available === 0 ? 'habis' : 'aman'),
        boxes,
        ...(includeSn
          ? {
              availableSerialNumbers: allSnForTipe.slice(0, snLimit),
              availableSerialNumbersTotal: allSnForTipe.length
            }
          : {})
      };

      if (skuFilter) {
        const matchesSku =
          row.sku.toUpperCase() === skuFilter ||
          `TIPE-${t.id}` === skuFilter ||
          (t.prefix_id && t.prefix_id.trim().toUpperCase() === skuFilter) ||
          t.nama_tipe.trim().toUpperCase() === skuFilter ||
          allSnForTipe.some(s => s.kodeId.toUpperCase() === skuFilter);
        if (!matchesSku) continue;
      }

      if (search) {
        const hay = [
          row.sku,
          `TIPE-${t.id}`,
          row.name,
          row.produkNama,
          row.namaTipe,
          row.kategoriNama,
          row.prefixId || '',
          p.catatan || '',
          t.catatan || '',
          ...boxes.map(b => b.boxKode),
          ...allSnForTipe.map(s => `${s.kodeId} ${s.boxKode}`)
        ]
          .join(' ')
          .toLowerCase();

        const matchesSearch =
          hay.includes(search) ||
          (searchTokens.length > 0 && searchTokens.every(tok => hay.includes(tok)));
        if (!matchesSearch) continue;
      }

      allVariants.push(row);
    }
  }

  return {
    total: allVariants.length,
    items: allVariants.slice(offset, offset + limit)
  };
}
