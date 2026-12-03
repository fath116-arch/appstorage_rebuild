import { catalogApi, Jenis, Produk } from '../../services/catalogApi';
import { stockApi } from '../../services/stockApi';
import { DeleteConfirmTarget } from '../common/ConfirmDeleteModal';

interface DeleteRefreshHooks {
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  refreshAll: () => Promise<void>;
}

export function buildDeleteProductTarget(
  prod: Produk,
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  const activeStock = Number(prod.stok_tersedia ?? prod.total_stok ?? 0);
  const reservedStock = Number(prod.stok_dipesan ?? 0);
  const damagedStock = Number(prod.stok_rusak ?? 0);
  const hasStock = activeStock > 0 || reservedStock > 0 || damagedStock > 0;
  return {
    actionType: 'delete_product',
    targetId: String(prod.id),
    targetName: prod.nama,
    entityLabel: 'Produk',
    blockerMessage: hasStock
      ? `Produk "${prod.nama}" masih memiliki stok tersimpan (Tersedia: ${activeStock}, Dipesan: ${reservedStock}, Rusak: ${damagedStock}).`
      : null,
    onConfirm: async (token) => {
      const res = await catalogApi.deleteProduk(prod.id, token);
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteProductsBulkTarget(
  chosenProducts: Produk[],
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  const blocked = chosenProducts.filter(
    (p) =>
      Number(p.stok_tersedia ?? p.total_stok ?? 0) > 0 ||
      Number(p.stok_dipesan ?? 0) > 0 ||
      Number(p.stok_rusak ?? 0) > 0
  );
  const sortedIds = chosenProducts.map((p) => String(p.id)).sort();
  return {
    actionType: 'delete_product',
    targetId: `bulk:${sortedIds.join(',')}`,
    targetName: `${chosenProducts.length} Produk`,
    entityLabel: 'Produk',
    itemCount: chosenProducts.length,
    itemLabels: chosenProducts.map((p) => p.nama),
    blockerMessage: blocked.length > 0
      ? `Produk berikut masih memiliki stok aktif/dipesan/rusak: ${blocked.map((b) => b.nama).join(', ')}.`
      : null,
    onConfirm: async (token) => {
      const res = await catalogApi.deleteProdukBulk(chosenProducts.map((p) => p.id), token);
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteBoxTarget(
  box: any,
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  const totalItem = Number(box.total_item || 0);
  return {
    actionType: 'delete_box',
    targetId: String(box.id),
    targetName: box.kode,
    entityLabel: 'Storage Box',
    blockerMessage: totalItem > 0
      ? `Storage Box "${box.kode}" masih menampung ${totalItem} item/unit aktif.`
      : null,
    onConfirm: async (token) => {
      const res = await stockApi.deleteBox(box.id, token);
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteBoxesBulkTarget(
  chosenBoxes: any[],
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  const blocked = chosenBoxes.filter((b) => Number(b.total_item || 0) > 0);
  const sortedIds = chosenBoxes.map((b) => String(b.id)).sort();
  return {
    actionType: 'delete_box',
    targetId: `bulk:${sortedIds.join(',')}`,
    targetName: `${chosenBoxes.length} Storage Box`,
    entityLabel: 'Storage Box',
    itemCount: chosenBoxes.length,
    itemLabels: chosenBoxes.map((b) => `${b.kode}${b.keterangan ? ` (${b.keterangan})` : ''}`),
    blockerMessage: blocked.length > 0
      ? `Storage Box berikut masih menampung barang aktif: ${blocked.map((b) => `${b.kode} (${b.total_item} item)`).join(', ')}.`
      : null,
    onConfirm: async (token) => {
      const res = await stockApi.deleteBoxBulk(chosenBoxes.map((b) => b.id), token);
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteEmptyCategoryTarget(
  cat: Jenis,
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  return {
    actionType: 'delete_kind',
    targetId: String(cat.id),
    targetName: cat.nama,
    entityLabel: 'Kategori',
    blockerMessage: null,
    onConfirm: async (token) => {
      const res = await catalogApi.deleteJenisWithOptions(cat.id, token, { mode: 'block' });
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteCategoryMoveTarget(
  category: Jenis,
  activeProducts: Produk[],
  targetCat: Jenis,
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  return {
    actionType: 'delete_kind',
    targetId: String(category.id),
    targetName: `${category.nama} (Pindah ${activeProducts.length} produk ke ${targetCat.nama})`,
    entityLabel: 'Kategori',
    itemCount: activeProducts.length,
    itemLabels: activeProducts.map((p) => `${p.nama} -> ${targetCat.nama}`),
    blockerMessage: null,
    onConfirm: async (token) => {
      const res = await catalogApi.deleteJenisWithOptions(category.id, token, {
        mode: 'move_products',
        target_jenis_id: targetCat.id
      });
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteCategoryCascadeTarget(
  category: Jenis,
  activeProducts: Produk[],
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  const withStock = activeProducts.filter(
    (p) =>
      Number(p.stok_tersedia ?? p.total_stok ?? 0) > 0 ||
      Number(p.stok_dipesan ?? 0) > 0 ||
      Number(p.stok_rusak ?? 0) > 0
  );
  return {
    actionType: 'delete_kind',
    targetId: String(category.id),
    targetName: `${category.nama} + ${activeProducts.length} Produk`,
    entityLabel: 'Kategori & Seluruh Produknya',
    itemCount: activeProducts.length,
    itemLabels: activeProducts.map((p) => p.nama),
    blockerMessage: withStock.length > 0
      ? `Produk berikut di dalam kategori "${category.nama}" masih memiliki stok aktif/dipesan/rusak sehingga tidak dapat dihapus sekaligus: ${withStock.map((p) => p.nama).join(', ')}.`
      : null,
    onConfirm: async (token) => {
      const res = await catalogApi.deleteJenisWithOptions(category.id, token, { mode: 'cascade' });
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteCategoriesBulkTarget(
  chosenCats: Jenis[],
  products: Produk[],
  hooks: DeleteRefreshHooks & { onAfterDelete: () => void }
): DeleteConfirmTarget {
  const blocked = chosenCats.filter((c) => products.some((p) => p.jenis_id === c.id) || Number(c.total_produk || 0) > 0);
  const sortedIds = chosenCats.map((c) => String(c.id)).sort();
  return {
    actionType: 'delete_kind',
    targetId: `bulk:${sortedIds.join(',')}`,
    targetName: `${chosenCats.length} Kategori`,
    entityLabel: 'Kategori',
    itemCount: chosenCats.length,
    itemLabels: chosenCats.map((c) => c.nama),
    blockerMessage: blocked.length > 0
      ? `Kategori berikut masih memiliki produk aktif (hapus satuan untuk opsi pindah/cascade): ${blocked.map((c) => c.nama).join(', ')}.`
      : null,
    onConfirm: async (token) => {
      const res = await catalogApi.deleteJenisBulk(chosenCats.map((c) => c.id), token);
      hooks.showToast(res.message, 'success');
      hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteItemTarget(
  it: any,
  hooks: DeleteRefreshHooks & { onAfterDelete: () => Promise<void> }
): DeleteConfirmTarget {
  return {
    actionType: 'delete_item',
    targetId: String(it.id),
    targetName: it.kode_id,
    entityLabel: 'Item Fisik',
    blockerMessage: it.status !== 'aktif'
      ? `Item "${it.kode_id}" berstatus "${it.status}" sehingga tidak dapat dihapus.`
      : null,
    onConfirm: async (token) => {
      const res = await stockApi.deleteItem(it.id, token);
      hooks.showToast(res.message, 'success');
      await hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}

export function buildDeleteItemsBulkTarget(
  chosenItems: any[],
  hooks: DeleteRefreshHooks & { onAfterDelete: () => Promise<void> }
): DeleteConfirmTarget {
  const blocked = chosenItems.filter((it) => it.status !== 'aktif');
  const sortedIds = chosenItems.map((it) => String(it.id)).sort();
  return {
    actionType: 'delete_item',
    targetId: `bulk:${sortedIds.join(',')}`,
    targetName: `${chosenItems.length} Item Fisik`,
    entityLabel: 'Item Fisik',
    itemCount: chosenItems.length,
    itemLabels: chosenItems.map((it) => `${it.kode_id} (${it.box_kode})`),
    blockerMessage: blocked.length > 0
      ? `Item berikut tidak berstatus aktif: ${blocked.map((it) => `${it.kode_id} (${it.status})`).join(', ')}.`
      : null,
    onConfirm: async (token) => {
      const res = await stockApi.deleteItemsBulk(chosenItems.map((it) => it.id), token);
      hooks.showToast(res.message, 'success');
      await hooks.onAfterDelete();
      await hooks.refreshAll();
    }
  };
}
