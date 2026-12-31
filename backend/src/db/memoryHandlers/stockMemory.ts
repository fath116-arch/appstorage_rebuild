/**
 * Memory Query Handler: Canonical Stock, Box & Item (v1.4.0 Produk-Only Model)
 * (box, item, stok_jumlah, cable_usage_entries)
 */

import { memoryStore } from '../memoryStore';
import { normalizeDbDateToIso } from '../../utils/timezone';
import { getDemoPartitionFilter, matchesDemoPartition, parseInsertIntoRow } from './memoryUtils';

export function handleStockMemoryQuery(cleanSql: string, upper: string, params: any[]): any {
  // BOX
  if (upper.startsWith('INSERT INTO BOX')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'box',
      params,
      {
        id: '',
        kode: '',
        keterangan: null,
        aktif: 1,
        is_demo: 0,
        dibuat_pada: new Date().toISOString()
      },
      { numericCols: ['aktif', 'is_demo'] }
    );
    if (!matchedCols) {
      row.id = params[0];
      row.kode = params[1];
      row.keterangan = params[2] || null;
    }
    memoryStore.box.set(row.id, row);
    return { affectedRows: 1 };
  }

  if (upper.startsWith('SELECT B.*') && upper.includes('FROM BOX B')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const list = Array.from(memoryStore.box.values()).filter(
      b => (b.aktif === 1 || b.aktif === true) && matchesDemoPartition(b, demoFilter)
    );
    const enriched = list.map(b => {
      const activeItemsCount = Array.from(memoryStore.item_v2.values()).filter(
        i =>
          i.box_id === b.id &&
          (i.status === 'aktif' || i.status === 'dipesan') &&
          (i.roll_status == null || ((i.roll_status === 'UTUH' || i.roll_status === 'TERBUKA') && Number(i.length_remaining ?? 0) > 0)) &&
          matchesDemoPartition(i, demoFilter)
      ).length;
      const sjCount = Array.from(memoryStore.stok_jumlah.values())
        .filter(s => s.box_id === b.id && matchesDemoPartition(s, demoFilter))
        .reduce((acc, c) => acc + (c.jumlah || 0), 0);
      return { ...b, total_item: activeItemsCount + sjCount };
    });
    enriched.sort((a, b) => a.kode.localeCompare(b.kode));
    return enriched;
  }

  if (upper.startsWith('SELECT * FROM BOX WHERE ID = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const b = memoryStore.box.get(params[0]);
    if (!b || !matchesDemoPartition(b, demoFilter)) return [];
    if (upper.includes('AKTIF = 1') && b.aktif !== 1 && b.aktif !== true) return [];
    return [{ ...b }];
  }

  if (upper.startsWith('SELECT ID, KODE FROM BOX WHERE ID = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const b = memoryStore.box.get(params[0]);
    if (!b || !matchesDemoPartition(b, demoFilter)) return [];
    if (upper.includes('AKTIF = 1') && b.aktif !== 1 && b.aktif !== true) return [];
    return [{ id: b.id, kode: b.kode }];
  }

  if (upper.startsWith('SELECT ID, KODE FROM BOX WHERE AKTIF = 1')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const list = Array.from(memoryStore.box.values()).filter(
      b => (b.aktif === 1 || b.aktif === true) && matchesDemoPartition(b, demoFilter)
    );
    if (upper.includes('ORDER BY KODE ASC')) {
      list.sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    }
    const sliced = upper.includes('LIMIT 1') ? list.slice(0, 1) : list;
    return sliced.map(b => ({ id: b.id, kode: b.kode }));
  }

  if (upper.startsWith('SELECT * FROM BOX WHERE UPPER(KODE) = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const code = String(params[0]).toUpperCase();
    const match = Array.from(memoryStore.box.values()).find(
      b => b.kode.toUpperCase() === code && matchesDemoPartition(b, demoFilter)
    );
    return match ? [{ ...match }] : [];
  }

  if (upper.startsWith('UPDATE BOX SET AKTIF = 0 WHERE ID = ?')) {
    const b = memoryStore.box.get(params[0]);
    if (b) {
      b.aktif = 0;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.includes('FROM ITEM WHERE BOX_ID = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const boxId = params[0];
    const total = Array.from(memoryStore.item_v2.values()).filter(
      i => i.box_id === boxId && (i.status === 'aktif' || i.status === 'dipesan') && matchesDemoPartition(i, demoFilter)
    ).length;
    return [{ total }];
  }

  if (upper.includes('FROM STOK_JUMLAH WHERE BOX_ID = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const boxId = params[0];
    const rows = Array.from(memoryStore.stok_jumlah.values()).filter(
      s => s.box_id === boxId && matchesDemoPartition(s, demoFilter)
    );
    const total = rows.reduce((acc, s) => acc + Number(s.jumlah || 0), 0);
    const reserved = rows.reduce((acc, s) => acc + Number(s.reserved_qty || 0), 0);
    return [{ total, reserved }];
  }

  if (upper.startsWith("SELECT ID FROM BOX WHERE KODE = 'BOX-A-01'") || upper.startsWith('SELECT ID FROM BOX WHERE KODE = "BOX-A-01"')) {
    const match = Array.from(memoryStore.box.values()).find(b => b.kode === 'BOX-A-01');
    return match ? [{ id: match.id }] : [];
  }

  // CABLE_USAGE_ENTRIES
  if (upper.startsWith('INSERT INTO CABLE_USAGE_ENTRIES')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'cable_usage_entries',
      params,
      {
        id: '',
        transaction_id: '',
        item_id: '',
        meters: 0,
        is_demo: 0,
        created_at: new Date().toISOString()
      },
      { numericCols: ['meters', 'is_demo'], dateCols: ['created_at'], normalizeDate: normalizeDbDateToIso }
    );
    const entry = matchedCols
      ? row
      : {
          id: params[0],
          transaction_id: params[1],
          item_id: params[2],
          meters: Number(params[3] || 0),
          is_demo: params[5] ? 1 : 0,
          created_at: params[4] ? (normalizeDbDateToIso(params[4]) || String(params[4])) : new Date().toISOString()
        };
    memoryStore.cable_usage_entries.push(entry);
    return { affectedRows: 1 };
  }

  if (upper.includes('FROM CABLE_USAGE_ENTRIES')) {
    const demoFilter = getDemoPartitionFilter(upper);
    if (upper.includes('WHERE CUE.ITEM_ID = ?')) {
      const itemId = String(params[0]);
      const rows = memoryStore.cable_usage_entries
        .filter(c => {
          if (c.item_id !== itemId) return false;
          const tx = memoryStore.transaksi_v2.get(c.transaction_id);
          return matchesDemoPartition(c, demoFilter) && (!tx || matchesDemoPartition(tx, demoFilter));
        })
        .map(c => {
          const tx = memoryStore.transaksi_v2.get(c.transaction_id);
          const uActor = tx ? memoryStore.users.get(tx.actor_id || tx.pelaku_id) : null;
          const uBehalf = tx?.on_behalf_of_user_id ? memoryStore.users.get(tx.on_behalf_of_user_id) : null;
          return {
            ...c,
            id_aktivitas: tx?.id_aktivitas || '',
            aksi: tx?.aksi || '',
            source: tx?.source || null,
            external_ref: tx?.external_ref || null,
            tx_status: tx?.tx_status || 'AKTIF',
            catatan: tx?.catatan || null,
            occurred_at: tx?.occurred_at || tx?.waktu || c.created_at,
            actor_nama: tx?.actor_nama || uActor?.name || tx?.pelaku_id || null,
            on_behalf_nama: uBehalf?.name || null
          };
        });
      rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return rows;
    }
    if (upper.includes('WHERE TRANSACTION_ID = ?')) {
      const txId = String(params[0]);
      return memoryStore.cable_usage_entries
        .filter(c => c.transaction_id === txId && matchesDemoPartition(c, demoFilter))
        .map(c => ({ ...c }));
    }
    if (upper.includes('WHERE EXTERNAL_REF = ?')) {
      const extRef = String(params[0] || '');
      return memoryStore.cable_usage_entries.filter(c => {
        const tx = memoryStore.transaksi_v2.get(c.transaction_id);
        return tx && tx.external_ref === extRef && (tx.tx_status || 'AKTIF') === 'AKTIF' && matchesDemoPartition(c, demoFilter) && matchesDemoPartition(tx, demoFilter);
      }).map(c => ({ ...c }));
    }
    return memoryStore.cable_usage_entries.filter(c => matchesDemoPartition(c, demoFilter)).map(c => ({ ...c }));
  }

  // ITEM (produk_id based)
  if (upper.startsWith('INSERT INTO ITEM (')) {
    const { row: it } = parseInsertIntoRow(
      cleanSql,
      'item',
      params,
      {
        id: '',
        kode_id: '',
        produk_id: 0,
        box_id: '',
        status: 'aktif',
        kondisi: 'Baik',
        catatan_kondisi: null,
        length_initial: null,
        length_remaining: null,
        roll_status: null,
        opened_at: null,
        reserved_for_request_id: null,
        reserved_for_user_id: null,
        is_demo: 0,
        dibuat_pada: new Date().toISOString()
      },
      {
        numericCols: ['produk_id', 'is_demo', 'length_initial', 'length_remaining'],
        dateCols: ['opened_at', 'dibuat_pada'],
        normalizeDate: normalizeDbDateToIso
      }
    );

    memoryStore.item_v2.set(it.id, it);
    return { affectedRows: 1 };
  }

  if (upper.startsWith('DELETE FROM ITEM WHERE ID = ?')) {
    const id = String(params[0]);
    const deleted = memoryStore.item_v2.delete(id);
    return { affectedRows: deleted ? 1 : 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET KONDISI')) {
    const target = params[2];
    const it = memoryStore.item_v2.get(target) || Array.from(memoryStore.item_v2.values()).find(i => i.id === target || i.kode_id === target);
    if (it) {
      it.kondisi = params[0];
      it.catatan_kondisi = params[1] || null;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET BOX_ID = ?, PRODUK_ID = ? WHERE ID = ?')) {
    const it = memoryStore.item_v2.get(params[2]);
    if (it) {
      if (upper.includes("AND STATUS = 'AKTIF'") && it.status !== 'aktif') {
        return { affectedRows: 0 };
      }
      it.box_id = params[0];
      it.produk_id = parseInt(String(params[1]), 10);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET BOX_ID = ? WHERE ID = ?')) {
    const it = memoryStore.item_v2.get(params[1]);
    if (it) {
      if (upper.includes("AND STATUS = 'AKTIF'") && it.status !== 'aktif') {
        return { affectedRows: 0 };
      }
      it.box_id = params[0];
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET KODE_ID = ? WHERE ID = ?')) {
    const it = memoryStore.item_v2.get(params[1]);
    if (it) {
      it.kode_id = String(params[0]);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET PRODUK_ID = ? WHERE ID = ?')) {
    const it = memoryStore.item_v2.get(params[1]);
    if (it) {
      it.produk_id = parseInt(String(params[0]), 10);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET DIBUAT_PADA = ? WHERE ID = ?')) {
    const it = memoryStore.item_v2.get(params[1]);
    if (it) {
      it.dibuat_pada = params[0] ? (normalizeDbDateToIso(params[0]) || String(params[0])) : it.dibuat_pada;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET LENGTH_REMAINING = ?, ROLL_STATUS = ?, OPENED_AT = ? WHERE ID = ?')) {
    const it = memoryStore.item_v2.get(params[3]);
    if (it) {
      it.length_remaining = Number(params[0]);
      it.roll_status = params[1];
      it.opened_at = params[2] ? (normalizeDbDateToIso(params[2]) || String(params[2])) : null;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE ITEM SET ROLL_STATUS') && upper.includes('WHERE KODE_ID = ?')) {
    const targetKode = String(params[params.length - 1] || '');
    const newRollStatus = upper.includes('ROLL_STATUS = ?') ? params[0] : '';
    let affected = 0;
    for (const it of memoryStore.item_v2.values()) {
      if (it.kode_id === targetKode) {
        it.roll_status = newRollStatus as 'UTUH' | 'TERBUKA' | 'HABIS' | null;
        affected++;
      }
    }
    return { affectedRows: affected };
  }

  if (upper.startsWith('UPDATE ITEM SET STATUS') || upper.startsWith('UPDATE ITEM SET')) {
    if (upper.includes("STATUS = 'DIPESAN'") || upper.includes('STATUS = "DIPESAN"')) {
      const it = memoryStore.item_v2.get(params[2]);
      if (it) {
        it.status = 'dipesan';
        it.reserved_for_request_id = params[0];
        it.reserved_for_user_id = params[1];
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    }
    if (upper.includes('STATUS = "KELUAR"') || upper.includes("STATUS = 'KELUAR'")) {
      const requireAktif = upper.includes("AND STATUS = 'AKTIF'");
      if (upper.includes('KONDISI = ?, CATATAN_KONDISI = ?')) {
        const it = memoryStore.item_v2.get(params[2]);
        if (it) {
          if (requireAktif && it.status !== 'aktif') return { affectedRows: 0 };
          it.status = 'keluar';
          if (params[0]) it.kondisi = params[0];
          if (params[1] !== undefined) it.catatan_kondisi = params[1] || null;
          it.reserved_for_request_id = null;
          it.reserved_for_user_id = null;
          return { affectedRows: 1 };
        }
        return { affectedRows: 0 };
      }
      if (upper.includes('KONDISI = ?')) {
        const it = memoryStore.item_v2.get(params[1]);
        if (it) {
          if (requireAktif && it.status !== 'aktif') return { affectedRows: 0 };
          it.status = 'keluar';
          if (params[0]) it.kondisi = params[0];
          it.reserved_for_request_id = null;
          it.reserved_for_user_id = null;
          return { affectedRows: 1 };
        }
        return { affectedRows: 0 };
      }
      const it = memoryStore.item_v2.get(params[0]);
      if (it) {
        if (requireAktif && it.status !== 'aktif') return { affectedRows: 0 };
        it.status = 'keluar';
        it.reserved_for_request_id = null;
        it.reserved_for_user_id = null;
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    }
    if (upper.includes('STATUS = "AKTIF", BOX_ID = ?, KONDISI = ?, CATATAN_KONDISI = ?') || upper.includes("STATUS = 'AKTIF', BOX_ID = ?, KONDISI = ?, CATATAN_KONDISI = ?")) {
      const it = memoryStore.item_v2.get(params[3]);
      if (it) {
        it.status = 'aktif';
        it.box_id = params[0];
        it.kondisi = params[1];
        it.catatan_kondisi = params[2];
        it.reserved_for_request_id = null;
        it.reserved_for_user_id = null;
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    }
    if (upper.includes('STATUS = "AKTIF", BOX_ID = ? WHERE ID = ?') || upper.includes("STATUS = 'AKTIF', BOX_ID = ? WHERE ID = ?")) {
      const it = memoryStore.item_v2.get(params[1]);
      if (it) {
        it.status = 'aktif';
        it.box_id = params[0];
        it.reserved_for_request_id = null;
        it.reserved_for_user_id = null;
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    }
    if (upper.includes('BOX_ID = ?')) {
      const it = memoryStore.item_v2.get(params[2]);
      if (it) {
        it.status = params[0];
        it.box_id = params[1];
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    }
    if (upper.includes('STATUS = ?')) {
      const it = memoryStore.item_v2.get(params[1]);
      if (it) {
        it.status = params[0];
        return { affectedRows: 1 };
      }
    }
    return { affectedRows: 0 };
  }

  if (upper.includes('FROM ITEM I') && upper.includes('LEFT JOIN PRODUK P') && upper.includes('WHERE TRIM(UPPER(I.KODE_ID)) = TRIM(UPPER(?))')) {
    const target = String(params[0] || '').trim().toUpperCase();
    const matches = Array.from(memoryStore.item_v2.values()).filter(
      i => String(i.kode_id || '').trim().toUpperCase() === target
    );
    return matches.slice(0, 3).map(i => {
      const p = memoryStore.produk.get(Number(i.produk_id));
      const b = memoryStore.box.get(i.box_id);
      return {
        kode_id: i.kode_id,
        status: i.status ?? null,
        kondisi: i.kondisi ?? null,
        is_demo: Number(i.is_demo || 0),
        roll_status: i.roll_status ?? null,
        produk_nama: p ? p.nama : null,
        produk_aktif: p ? (p.aktif === 1 || p.aktif === true ? 1 : 0) : 0,
        produk_is_demo: p ? Number(p.is_demo || 0) : 0,
        box_kode: b ? b.kode : null,
        box_is_demo: b ? Number(b.is_demo || 0) : 0
      };
    });
  }

  if (
    upper.startsWith('SELECT I.ID, I.KODE_ID, I.PRODUK_ID, P.NAMA AS NAMA_PRODUK') &&
    upper.includes('FROM ITEM I')
  ) {
    const demoFilter = getDemoPartitionFilter(upper);
    let pIdx = 0;
    const filterJenisId = upper.includes('P.JENIS_ID = ?') ? Number(params[pIdx++]) : null;
    const filterProdukId = upper.includes('I.PRODUK_ID = ?') ? Number(params[pIdx++]) : null;
    const hasSearch = upper.includes('LIKE UPPER(?)');
    const searchToken = hasSearch ? String(params[pIdx] || '').replace(/%/g, '').toUpperCase() : '';
    if (hasSearch) pIdx += 3;
    const limitVal = Number(params[pIdx] || 500);

    let list = Array.from(memoryStore.item_v2.values())
      .filter((i) => {
        if (!matchesDemoPartition(i, demoFilter)) return false;
        if (i.status !== 'aktif' && i.status !== 'dipesan') return false;
        if (!String(i.kode_id || '').trim()) return false;
        const p = memoryStore.produk.get(Number(i.produk_id));
        if (!p || !(p.aktif === 1 || p.aktif === true) || !matchesDemoPartition(p, demoFilter)) return false;
        const j = memoryStore.jenis.get(Number(p.jenis_id));
        if (!j) return false;
        if (filterJenisId && Number(p.jenis_id) !== filterJenisId) return false;
        if (filterProdukId && Number(i.produk_id) !== filterProdukId) return false;
        if (upper.includes("I.KONDISI <> 'RUSAK'") && i.kondisi === 'Rusak') return false;
        if (upper.includes("I.KONDISI = 'RUSAK'") && i.kondisi !== 'Rusak') return false;
        if (searchToken) {
          const hay = `${i.kode_id || ''} ${p.nama || ''} ${j.nama || ''}`.toUpperCase();
          if (!hay.includes(searchToken)) return false;
        }
        return true;
      })
      .map((i) => {
        const p = memoryStore.produk.get(Number(i.produk_id))!;
        const j = memoryStore.jenis.get(Number(p.jenis_id))!;
        return {
          id: String(i.id),
          kode_id: String(i.kode_id),
          produk_id: Number(i.produk_id),
          nama_produk: String(p.nama || ''),
          jenis_id: Number(p.jenis_id),
          jenis_nama: String(j.nama || ''),
          kondisi: String(i.kondisi || 'Baik'),
          status: String(i.status || 'aktif'),
          mode_stok: String(p.mode_stok || 'per_id')
        };
      });

    list.sort((a, b) => a.nama_produk.localeCompare(b.nama_produk) || a.kode_id.localeCompare(b.kode_id));
    if (Number.isFinite(limitVal) && limitVal > 0) {
      list = list.slice(0, limitVal);
    }
    return list;
  }

  if (upper.startsWith('SELECT I.*') && upper.includes('FROM ITEM I')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const enrichItem = (match: any) => {
      const b = memoryStore.box.get(match.box_id);
      const p = memoryStore.produk.get(Number(match.produk_id));
      const j = p ? memoryStore.jenis.get(p.jenis_id) : null;
      return {
        ...match,
        kode_box: b ? b.kode : '',
        box_kode: b ? b.kode : '',
        box_keterangan: b ? b.keterangan : '',
        nama_produk: p ? p.nama : '',
        produk_nama: p ? p.nama : '',
        jenis_nama: j ? j.nama : '',
        mode_stok: p ? (p.mode_stok || 'per_id') : 'per_id',
        sumber_id: p ? (p.sumber_id || 'scan_sn') : 'scan_sn',
        roll_length_default: p ? (p.roll_length_default ?? null) : null,
        kategori_barang: p ? (p.kategori_barang || 'Barang Habis Pakai') : 'Barang Habis Pakai',
        tipe_stok: p ? (p.tipe_stok || 'unit') : 'unit'
      };
    };

    if (upper.includes('WHERE I.ID = ? OR UPPER(I.KODE_ID) = UPPER(?)') || upper.includes('WHERE (I.ID = ? OR UPPER(I.KODE_ID) = UPPER(?))')) {
      const idParam = String(params[0] || '');
      const kodeParam = String(params[1] || params[0] || '').toUpperCase();
      const byId = memoryStore.item_v2.get(idParam);
      const match =
        (byId && matchesDemoPartition(byId, demoFilter) ? byId : null) ||
        Array.from(memoryStore.item_v2.values()).find(
          i => matchesDemoPartition(i, demoFilter) && (i.id === idParam || i.kode_id.toUpperCase() === kodeParam)
        );
      if (!match) return [];
      return [enrichItem(match)];
    }

    if (
      upper.includes('WHERE UPPER(I.KODE_ID) = UPPER(?)') ||
      upper.includes('WHERE TRIM(UPPER(I.KODE_ID)) = TRIM(UPPER(?))') ||
      upper.includes('WHERE I.ID = ?')
    ) {
      const target = String(params[0] || '').trim().toUpperCase();
      const match = upper.includes('WHERE I.ID = ?')
        ? memoryStore.item_v2.get(params[0])
        : Array.from(memoryStore.item_v2.values()).find(
            i => matchesDemoPartition(i, demoFilter) && String(i.kode_id || '').trim().toUpperCase() === target
          );
      if (!match || !matchesDemoPartition(match, demoFilter)) return [];
      return [enrichItem(match)];
    }

    // Search endpoint query across aktif + keluar + dipesan items for active produk
    if (upper.includes('LIKE UPPER(?)') && upper.includes('JOIN BOX B')) {
      const q = String(params[0] || '').replace(/%/g, '').toUpperCase();
      let list = Array.from(memoryStore.item_v2.values())
        .filter(i => matchesDemoPartition(i, demoFilter))
        .map(i => {
          const b = memoryStore.box.get(i.box_id);
          const p = memoryStore.produk.get(Number(i.produk_id));
          const j = p ? memoryStore.jenis.get(p.jenis_id) : null;
          return {
            ...i,
            kode_box: b ? b.kode : '',
            mode_stok: p ? (p.mode_stok || 'per_id') : 'per_id',
            nama_produk: p ? p.nama : '',
            produk_aktif:
              (p ? (p.aktif === 1 || p.aktif === true) : false) &&
              (!p || matchesDemoPartition(p, demoFilter)) &&
              (!b || matchesDemoPartition(b, demoFilter)),
            jenis_nama: j ? j.nama : '',
            kategori_barang: p ? (p.kategori_barang || 'Barang Habis Pakai') : 'Barang Habis Pakai',
            tipe_stok: p ? (p.tipe_stok || 'unit') : 'unit'
          };
        })
        .filter(row => row.produk_aktif);

      if (q.length > 0) {
        list = list.filter(row =>
          row.kode_id.toUpperCase().includes(q) ||
          row.nama_produk.toUpperCase().includes(q) ||
          row.jenis_nama.toUpperCase().includes(q) ||
          row.kode_box.toUpperCase().includes(q)
        );
      }

      list.sort((a, b) => {
        const score = (s: string) => (s === 'aktif' ? 0 : s === 'dipesan' ? 1 : 2);
        return score(a.status) - score(b.status) || a.nama_produk.localeCompare(b.nama_produk) || a.kode_id.localeCompare(b.kode_id);
      });
      return list.slice(0, 50);
    }

    if (upper.includes("WHERE I.BOX_ID = ? AND I.STATUS = 'AKTIF'")) {
      const boxId = params[0];
      const list = Array.from(memoryStore.item_v2.values()).filter(
        i => i.box_id === boxId && i.status === 'aktif' && matchesDemoPartition(i, demoFilter)
      );
      const enriched = list.map(enrichItem);
      enriched.sort((a, b) => a.nama_produk.localeCompare(b.nama_produk) || a.kode_id.localeCompare(b.kode_id));
      return enriched;
    }

    if (upper.includes("WHERE I.STATUS = 'KELUAR'") || upper.includes("WHERE STATUS = 'KELUAR'")) {
      let list = Array.from(memoryStore.item_v2.values()).filter(
        i => i.status === 'keluar' && matchesDemoPartition(i, demoFilter)
      );

      if (upper.includes('UPPER(I.KODE_ID) LIKE') || upper.includes('UPPER(P.NAMA) LIKE')) {
        const q = String(params[0]).replace(/%/g, '').toUpperCase();
        list = list.filter(i => {
          const p = memoryStore.produk.get(Number(i.produk_id));
          return i.kode_id.toUpperCase().includes(q) || (p && p.nama.toUpperCase().includes(q));
        });
      }

      const enriched = list.map(enrichItem);
      enriched.sort((a, b) => new Date(b.dibuat_pada).getTime() - new Date(a.dibuat_pada).getTime());
      return enriched;
    }

    if (upper.includes("WHERE I.PRODUK_ID = ? AND I.STATUS = 'AKTIF'") || upper.includes("WHERE PRODUK_ID = ? AND STATUS = 'AKTIF'")) {
      const prodId = parseInt(String(params[0]), 10);
      let list = Array.from(memoryStore.item_v2.values()).filter(
        i => Number(i.produk_id) === prodId && i.status === 'aktif' && matchesDemoPartition(i, demoFilter)
      );
      if (upper.includes("KONDISI != 'RUSAK'") || upper.includes("LOWER(TRIM(I.KONDISI)) != 'RUSAK'")) {
        list = list.filter(i => String(i.kondisi || '').trim().toLowerCase() !== 'rusak');
      }
      if (upper.includes('AND I.BOX_ID = ?')) {
        const targetBoxId = String(params[1] || '');
        list = list.filter(i => i.box_id === targetBoxId);
      }
      if (upper.includes('ORDER BY I.DIBUAT_PADA ASC') || upper.includes('ORDER BY I.ID ASC')) {
        list.sort((a, b) => new Date(a.dibuat_pada || 0).getTime() - new Date(b.dibuat_pada || 0).getTime() || String(a.id).localeCompare(String(b.id)));
      }
      return list.map(enrichItem);
    }

    if (upper.includes('WHERE I.PRODUK_ID = ?') || upper.includes('WHERE PRODUK_ID = ?')) {
      const prodId = parseInt(String(params[0]), 10);
      let list = Array.from(memoryStore.item_v2.values()).filter(
        i => Number(i.produk_id) === prodId && matchesDemoPartition(i, demoFilter)
      );
      if (upper.includes("STATUS IN ('AKTIF', 'DIPESAN')")) {
        list = list.filter(i => i.status === 'aktif' || i.status === 'dipesan');
      } else if (upper.includes("STATUS != 'KELUAR'")) {
        list = list.filter(i => i.status !== 'keluar');
      }
      if (upper.includes("KONDISI IN ('BARU', 'BAIK')")) {
        list = list.filter(i => i.kondisi === 'Baru' || i.kondisi === 'Baik' || !i.kondisi);
      } else if (upper.includes("KONDISI = 'TERPAKAI'")) {
        list = list.filter(i => i.kondisi === 'Terpakai');
      } else if (upper.includes("KONDISI = 'RUSAK'")) {
        list = list.filter(i => i.kondisi === 'Rusak');
      }
      const enriched = list.map(enrichItem);
      enriched.sort((a, b) => new Date(b.dibuat_pada || 0).getTime() - new Date(a.dibuat_pada || 0).getTime() || a.kode_id.localeCompare(b.kode_id));
      return enriched;
    }
  }

  if (
    (upper.includes("WHERE I.STATUS = 'AKTIF'") || upper.includes("WHERE LOWER(TRIM(I.STATUS)) = 'AKTIF'")) &&
    upper.includes('JOIN BOX B ON I.BOX_ID = B.ID') &&
    upper.includes('I.KODE_ID, I.PRODUK_ID')
  ) {
    const demoFilter = getDemoPartitionFilter(upper);
    const filterHabis = upper.includes('ROLL_STATUS');
    return Array.from(memoryStore.item_v2.values())
      .filter(i => {
        const statusNorm = String(i.status || '').trim().toLowerCase();
        const kondisiNorm = String(i.kondisi || '').trim().toLowerCase();
        if (statusNorm !== 'aktif' || kondisiNorm === 'rusak') return false;
        if (filterHabis) {
          const rs = String(i.roll_status ?? '').trim().toUpperCase();
          if (rs !== '' && !((rs === 'UTUH' || rs === 'TERBUKA') && Number(i.length_remaining ?? 0) > 0)) {
            return false;
          }
        }
        const b = memoryStore.box.get(i.box_id);
        return matchesDemoPartition(i, demoFilter) && (!b || matchesDemoPartition(b, demoFilter));
      })
      .sort((a, b) => String(a.kode_id || '').localeCompare(String(b.kode_id || '')))
      .map(i => {
        const b = memoryStore.box.get(i.box_id);
        return {
          kode_id: i.kode_id,
          produk_id: i.produk_id,
          kondisi: i.kondisi || 'Baik',
          box_kode: b ? b.kode : ''
        };
      });
  }

  if (upper.includes('SELECT B.ID AS BOX_ID, B.KODE AS BOX_KODE') && upper.includes('FROM ITEM')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const excludeHabisRolls = upper.includes("'UTUH', 'TERBUKA'");
    const prodId = parseInt(String(params[0]), 10);
    let list = Array.from(memoryStore.item_v2.values()).filter(
      i =>
        Number(i.produk_id) === prodId &&
        String(i.status || '').trim().toLowerCase() === 'aktif' &&
        matchesDemoPartition(i, demoFilter)
    );
    if ((upper.includes("KONDISI != 'RUSAK'") || upper.includes("!= 'RUSAK'")) && !excludeHabisRolls) {
      list = list.filter(i => String(i.kondisi || '').trim().toLowerCase() !== 'rusak');
    }
    if (excludeHabisRolls) {
      list = list.filter(i => {
        if (String(i.kondisi || '').trim().toLowerCase() === 'rusak') return false;
        const rs = String(i.roll_status ?? '').trim().toUpperCase();
        return rs === '' || ((rs === 'UTUH' || rs === 'TERBUKA') && Number(i.length_remaining ?? 0) > 0);
      });
    }
    const boxMap: Record<string, { box_id: string; box_kode: string; box_keterangan: string; jumlah: number; total_meter?: number }> = {};
    for (const it of list) {
      const b = memoryStore.box.get(it.box_id);
      if (b && !matchesDemoPartition(b, demoFilter)) continue;
      if (!boxMap[it.box_id]) {
        boxMap[it.box_id] = {
          box_id: it.box_id,
          box_kode: b ? b.kode : it.box_id,
          box_keterangan: b ? b.keterangan || '' : '',
          jumlah: 0,
          total_meter: 0
        };
      }
      boxMap[it.box_id].jumlah++;
      if (it.length_remaining !== null && it.length_remaining !== undefined) {
        boxMap[it.box_id].total_meter = Number(
          (Math.round((Number(boxMap[it.box_id].total_meter || 0) + Number(it.length_remaining || 0)) * 100) / 100).toFixed(2)
        );
      }
    }
    return Object.values(boxMap).map(row => {
      if (!row.total_meter) delete row.total_meter;
      return row;
    });
  }

  if ((upper.includes('SUM(LENGTH_REMAINING)') || upper.includes('AS TOTAL_METER')) && upper.includes('FROM ITEM')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const prodId = parseInt(String(params[0]), 10);
    const rolls = Array.from(memoryStore.item_v2.values()).filter(
      i => Number(i.produk_id) === prodId && i.status === 'aktif' && matchesDemoPartition(i, demoFilter)
    );
    let totalMeter = 0;
    let rollUtuh = 0;
    let rollTerbuka = 0;
    let rollHabis = 0;
    let rollRusak = 0;
    let rollTerpakai = 0;
    let rollBaruNormal = 0;
    let baru = 0;
    let baik = 0;
    let perluPerbaikan = 0;
    for (const r of rolls) {
      const k = r.kondisi || 'Baik';
      const rem = Number(r.length_remaining ?? 0);
      if (k === 'Rusak') {
        rollRusak++;
        continue;
      }
      if (r.roll_status === 'HABIS' || rem <= 0) {
        rollHabis++;
      } else {
        if (r.roll_status === 'TERBUKA') rollTerbuka++;
        else rollUtuh++;
        totalMeter += rem;
        if (k === 'Baru') {
          baru++;
          rollBaruNormal++;
        } else if (k === 'Terpakai') {
          rollTerpakai++;
        } else if (k === 'Perlu Perbaikan') {
          perluPerbaikan++;
        } else {
          baik++;
          rollBaruNormal++;
        }
      }
    }
    return [{
      total_meter: Number((Math.round(totalMeter * 100) / 100).toFixed(2)),
      roll_utuh: rollUtuh,
      roll_terbuka: rollTerbuka,
      roll_habis: rollHabis,
      roll_rusak: rollRusak,
      roll_terpakai: rollTerpakai,
      roll_baru_normal: rollBaruNormal,
      baru,
      baik,
      perlu_perbaikan: perluPerbaikan
    }];
  }

  if (upper.includes('FROM ITEM') && (upper.includes('COUNT(') || upper.includes('COUNT ('))) {
    const demoFilter = getDemoPartitionFilter(upper);
    const prodId = parseInt(String(params[0]), 10);
    if (upper.includes("STATUS IN ('AKTIF', 'DIPESAN')") || upper.includes('STATUS IN ("AKTIF", "DIPESAN")')) {
      const excludeHabis = upper.includes("ROLL_STATUS != 'HABIS'");
      const total = Array.from(memoryStore.item_v2.values()).filter(
        i =>
          Number(i.produk_id) === prodId &&
          (i.status === 'aktif' || i.status === 'dipesan') &&
          (!excludeHabis || i.roll_status !== 'HABIS') &&
          matchesDemoPartition(i, demoFilter)
      ).length;
      return [{ total, count: total }];
    }
    if (upper.includes("WHERE PRODUK_ID = ? AND STATUS = 'DIPESAN'") || upper.includes('WHERE PRODUK_ID = ? AND STATUS = "DIPESAN"')) {
      const reservedCount = Array.from(memoryStore.item_v2.values()).filter(
        i => Number(i.produk_id) === prodId && i.status === 'dipesan' && matchesDemoPartition(i, demoFilter)
      ).length;
      return [{ total: reservedCount, count: reservedCount }];
    }
    const items = Array.from(memoryStore.item_v2.values()).filter(
      i => Number(i.produk_id) === prodId && i.status === 'aktif' && matchesDemoPartition(i, demoFilter)
    );
    const total = items.length;
    let rusak = 0;
    let terpakai = 0;
    let baru = 0;
    let baik = 0;
    let perlu_perbaikan = 0;
    for (const it of items) {
      const k = it.kondisi || 'Baik';
      if (k === 'Rusak') rusak++;
      else if (k === 'Terpakai') terpakai++;
      else if (k === 'Baru') baru++;
      else if (k === 'Perlu Perbaikan') perlu_perbaikan++;
      else baik++;
    }
    const count = upper.includes("KONDISI != 'RUSAK'")
      ? items.filter(i => (i.kondisi || 'Baik') !== 'Rusak').length
      : total;
    return [{ total, rusak, terpakai, baru, baik, perlu_perbaikan, baru_normal: baru + baik, dipesan: 0, count }];
  }

  if (upper.startsWith('SELECT') && upper.includes('FROM ITEM')) {
    const demoFilter = getDemoPartitionFilter(upper);
    if (params.length > 0 && upper.includes('WHERE UPPER(KODE_ID) = UPPER(?)')) {
      const targetKode = String(params[0] || '').trim().toUpperCase();
      const it = Array.from(memoryStore.item_v2.values()).find(
        i => String(i.kode_id || '').trim().toUpperCase() === targetKode && matchesDemoPartition(i, demoFilter)
      );
      return it ? [{ ...it }] : [];
    }
    if (
      params.length > 0 &&
      (upper.includes('WHERE ID = ?') ||
        upper.includes('WHERE ID = ? OR KODE_ID = ?') ||
        upper.includes('WHERE (ID = ? OR KODE_ID = ?)'))
    ) {
      const target = String(params[0]).toLowerCase();
      const target2 = params[1] ? String(params[1]).toLowerCase() : target;
      const byId = memoryStore.item_v2.get(params[0]);
      const it =
        (byId && matchesDemoPartition(byId, demoFilter) ? byId : null) ||
        Array.from(memoryStore.item_v2.values()).find(i =>
          matchesDemoPartition(i, demoFilter) &&
          (i.id.toLowerCase() === target ||
            i.kode_id.toLowerCase() === target ||
            i.id.toLowerCase() === target2 ||
            i.kode_id.toLowerCase() === target2)
        );
      return it ? [{ ...it }] : [];
    }
    if (upper.includes("WHERE PRODUK_ID = ? AND STATUS = 'AKTIF'")) {
      const prodId = parseInt(String(params[0]), 10);
      const list = Array.from(memoryStore.item_v2.values()).filter(
        i => Number(i.produk_id) === prodId && i.status === 'aktif' && matchesDemoPartition(i, demoFilter)
      );
      if (upper.includes('ORDER BY ID ASC')) {
        list.sort((a, b) => String(a.id).localeCompare(String(b.id)));
      }
      return list.map(i => ({ ...i }));
    }
    return Array.from(memoryStore.item_v2.values()).filter(i => matchesDemoPartition(i, demoFilter));
  }

  // STOK_JUMLAH (produk_id based)
  if (upper.startsWith('DELETE FROM STOK_JUMLAH WHERE PRODUK_ID = ? AND BOX_ID = ?')) {
    const key = `${params[0]}_${params[1]}`;
    const sj = memoryStore.stok_jumlah.get(key);
    if (!sj) return { affectedRows: 0 };
    if (upper.includes('AND JUMLAH <= ?') && Number(sj.jumlah || 0) > Number(params[2])) {
      return { affectedRows: 0 };
    }
    if (upper.includes('AND JUMLAH = ?') && Number(sj.jumlah || 0) !== Number(params[2])) {
      return { affectedRows: 0 };
    }
    if (upper.includes('COALESCE(RESERVED_QTY, 0) = 0') && Number(sj.reserved_qty || 0) !== 0) {
      return { affectedRows: 0 };
    }
    const deleted = memoryStore.stok_jumlah.delete(key);
    return { affectedRows: deleted ? 1 : 0 };
  }

  if (upper.startsWith('DELETE FROM STOK_JUMLAH WHERE PRODUK_ID = ?')) {
    const targetProdId = parseInt(String(params[0]), 10);
    let count = 0;
    for (const [k, sj] of memoryStore.stok_jumlah.entries()) {
      if (Number(sj.produk_id) === targetProdId) {
        memoryStore.stok_jumlah.delete(k);
        count++;
      }
    }
    return { affectedRows: count };
  }

  if (upper.startsWith('SELECT') && upper.includes('FROM STOK_JUMLAH') && (upper.includes('WHERE PRODUK_ID = ? AND BOX_ID = ?') || upper.includes('WHERE SJ.PRODUK_ID = ? AND SJ.BOX_ID = ?'))) {
    const demoFilter = getDemoPartitionFilter(upper);
    const key = `${params[0]}_${params[1]}`;
    const sj = memoryStore.stok_jumlah.get(key);
    if (!sj || !matchesDemoPartition(sj, demoFilter)) return [];
    const b = memoryStore.box.get(sj.box_id);
    const p = memoryStore.produk.get(Number(sj.produk_id));
    return [{
      ...sj,
      reserved_qty: sj.reserved_qty || 0,
      kode_box: b ? b.kode : '',
      nama_produk: p ? p.nama : ''
    }];
  }

  if (upper.startsWith('UPDATE STOK_JUMLAH SET RESERVED_QTY')) {
    const key = `${params[1]}_${params[2]}`;
    const sj = memoryStore.stok_jumlah.get(key);
    if (sj) {
      if (upper.includes('+ ?')) {
        sj.reserved_qty = (sj.reserved_qty || 0) + Number(params[0]);
      } else if (upper.includes('- ?')) {
        sj.reserved_qty = Math.max(0, (sj.reserved_qty || 0) - Number(params[0]));
      }
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE STOK_JUMLAH SET JUMLAH = JUMLAH - ?')) {
    const key = `${params[1]}_${params[2]}`;
    const sj = memoryStore.stok_jumlah.get(key);
    if (sj) {
      const dec = Number(params[0]);
      if (upper.includes('>= ?')) {
        const required = Number(params[3] ?? dec);
        const available = Number(sj.jumlah || 0) - Number(sj.reserved_qty || 0);
        if (available < required || Number(sj.jumlah || 0) - dec < 0) {
          return { affectedRows: 0 };
        }
      }
      sj.jumlah = Math.max(0, sj.jumlah - dec);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE STOK_JUMLAH SET JUMLAH = JUMLAH + ?')) {
    const key = `${params[1]}_${params[2]}`;
    const sj = memoryStore.stok_jumlah.get(key);
    if (sj) {
      sj.jumlah += Number(params[0]);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE STOK_JUMLAH SET JUMLAH = ?')) {
    const key = `${params[1]}_${params[2]}`;
    const sj = memoryStore.stok_jumlah.get(key);
    if (sj) {
      sj.jumlah = Number(params[0]);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('INSERT INTO STOK_JUMLAH')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'stok_jumlah',
      params,
      {
        produk_id: 0,
        box_id: '',
        jumlah: 0,
        reserved_qty: 0,
        is_demo: 0
      },
      { numericCols: ['produk_id', 'jumlah', 'reserved_qty', 'is_demo'] }
    );
    const prodId = matchedCols ? Number(row.produk_id) : parseInt(String(params[0]), 10);
    const boxId = matchedCols ? String(row.box_id) : String(params[1]);
    const qty = matchedCols ? Number(row.jumlah || 0) : Number(params[2] || 0);
    const key = `${prodId}_${boxId}`;
    const existing = memoryStore.stok_jumlah.get(key);
    if (existing && upper.includes('ON DUPLICATE KEY UPDATE')) {
      existing.jumlah = Number(existing.jumlah || 0) + qty;
    } else {
      memoryStore.stok_jumlah.set(key, {
        produk_id: prodId,
        box_id: boxId,
        jumlah: qty,
        reserved_qty: matchedCols ? Number(row.reserved_qty || 0) : 0,
        is_demo: matchedCols ? Number(row.is_demo || 0) : 0
      });
    }
    return { affectedRows: 1 };
  }

  if (upper.includes('FROM STOK_JUMLAH') && (upper.includes('SUM(') || upper.includes('COALESCE(SUM'))) {
    const demoFilter = getDemoPartitionFilter(upper);
    const prodId = parseInt(String(params[0]), 10);
    const rows = Array.from(memoryStore.stok_jumlah.values()).filter(
      s => Number(s.produk_id) === prodId && matchesDemoPartition(s, demoFilter)
    );
    const total = upper.includes('GREATEST(')
      ? rows.reduce((acc, c) => acc + Math.max(0, (c.jumlah || 0) - (c.reserved_qty || 0)), 0)
      : rows.reduce((acc, c) => acc + Number(c.jumlah || 0), 0);
    const reserved = rows.reduce((acc, c) => acc + (c.reserved_qty || 0), 0);
    return [{ total, reserved }];
  }

  if (upper.includes('FROM STOK_JUMLAH') && (upper.includes('WHERE PRODUK_ID = ?') || upper.includes('WHERE SJ.PRODUK_ID = ?')) && upper.includes('JUMLAH > 0')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const prodId = parseInt(String(params[0]), 10);
    const list = Array.from(memoryStore.stok_jumlah.values()).filter(
      s => Number(s.produk_id) === prodId && s.jumlah > 0 && matchesDemoPartition(s, demoFilter)
    );
    return list
      .filter(s => {
        const b = memoryStore.box.get(s.box_id);
        return !b || matchesDemoPartition(b, demoFilter);
      })
      .map(s => {
        const b = memoryStore.box.get(s.box_id);
        return {
          ...s,
          reserved_qty: s.reserved_qty || 0,
          box_kode: b ? b.kode : '',
          box_keterangan: b ? b.keterangan : ''
        };
      });
  }

  if (upper.includes('FROM STOK_JUMLAH') && upper.includes('WHERE JUMLAH > 0')) {
    const demoFilter = getDemoPartitionFilter(upper);
    return Array.from(memoryStore.stok_jumlah.values())
      .filter(s => Number(s.jumlah || 0) > 0 && matchesDemoPartition(s, demoFilter))
      .map(s => ({ ...s, reserved_qty: s.reserved_qty || 0 }));
  }

  if (upper.startsWith('SELECT SJ.*') && upper.includes('FROM STOK_JUMLAH SJ')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const boxId = params[0];
    const list = Array.from(memoryStore.stok_jumlah.values()).filter(
      s => s.box_id === boxId && s.jumlah > 0 && matchesDemoPartition(s, demoFilter)
    );
    const enriched = list.map(s => {
      const p = memoryStore.produk.get(Number(s.produk_id));
      const j = p ? memoryStore.jenis.get(p.jenis_id) : null;
      return {
        ...s,
        reserved_qty: s.reserved_qty || 0,
        nama_produk: p ? p.nama : '',
        jenis_nama: j ? j.nama : '',
        tipe_stok: p ? (p.tipe_stok || 'pcs') : 'pcs'
      };
    });
    enriched.sort((a, b) => a.nama_produk.localeCompare(b.nama_produk));
    return enriched;
  }

  return undefined;
}
