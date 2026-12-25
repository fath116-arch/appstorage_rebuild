/**
 * Memory Query Handler: Catalog v2 Tables (v1.4.0 Produk-Only Model)
 * (jenis, atribut, atribut_opsi, produk)
 */

import { memoryStore } from '../memoryStore';
import { getDemoPartitionFilter, matchesDemoPartition, parseInsertIntoRow } from './memoryUtils';

function nextNumericId(map: Map<number, any>): number {
  let maxId = 0;
  for (const key of map.keys()) {
    const n = Number(key);
    if (Number.isFinite(n) && n > maxId) maxId = n;
  }
  return maxId + 1;
}

export function handleCatalogMemoryQuery(cleanSql: string, upper: string, params: any[]): any {
  // JENIS
  if (upper.startsWith('INSERT INTO JENIS')) {
    const nextId = nextNumericId(memoryStore.jenis);
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'jenis',
      params,
      {
        id: nextId,
        nama: '',
        sumber_id_bawaan: 'manual',
        prefix_id_bawaan: null,
        aktif: 1,
        is_demo: 0,
        dibuat_pada: new Date().toISOString()
      },
      { numericCols: ['aktif', 'is_demo'] }
    );
    if (!matchedCols) {
      row.nama = params[0];
      row.sumber_id_bawaan = params[1] || 'manual';
      row.prefix_id_bawaan = params[2] || null;
    }
    row.sumber_id_bawaan = row.sumber_id_bawaan || 'manual';
    memoryStore.jenis.set(nextId, row);
    return { insertId: nextId, id: nextId, affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE JENIS SET NAMA =')) {
    const id = parseInt(String(params[3]), 10);
    const j = memoryStore.jenis.get(id);
    if (j) {
      j.nama = params[0];
      j.sumber_id_bawaan = params[1] || 'manual';
      j.prefix_id_bawaan = params[2] || null;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE JENIS SET SUMBER_ID_BAWAAN = ? WHERE ID = ?')) {
    const id = parseInt(String(params[1]), 10);
    const j = memoryStore.jenis.get(id);
    if (j) {
      j.sumber_id_bawaan = String(params[0] || 'otomatis');
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE JENIS SET AKTIF = 0 WHERE ID = ?')) {
    const id = parseInt(String(params[0]), 10);
    const j = memoryStore.jenis.get(id);
    if (j) {
      j.aktif = 0;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('SELECT J.*') && upper.includes('FROM JENIS J')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const list = Array.from(memoryStore.jenis.values())
      .filter(j => (j.aktif === 1 || j.aktif === true) && matchesDemoPartition(j, demoFilter))
      .map(j => {
        const prodCount = Array.from(memoryStore.produk.values()).filter(
          p => p.jenis_id === j.id && (p.aktif === 1 || p.aktif === true) && matchesDemoPartition(p, demoFilter)
        ).length;
        return { ...j, total_produk: prodCount };
      });
    list.sort((a, b) => a.nama.localeCompare(b.nama));
    return list;
  }

  if (upper.startsWith('SELECT * FROM JENIS WHERE ID = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const id = parseInt(String(params[0]), 10);
    const j = memoryStore.jenis.get(id);
    if (!j || !matchesDemoPartition(j, demoFilter)) return [];
    if (upper.includes('AKTIF = 1') && j.aktif !== 1 && j.aktif !== true) return [];
    return [{ ...j }];
  }

  if (upper.includes('FROM JENIS') && upper.includes('LOWER(NAMA) = LOWER(?)')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const targetName = String(params[0] || '').toLowerCase().trim();
    const excludeId = upper.includes('ID != ?') ? parseInt(String(params[1]), 10) : null;
    const onlyActive = upper.includes('AKTIF = 1');
    const match = Array.from(memoryStore.jenis.values()).find(j => {
      if (!matchesDemoPartition(j, demoFilter)) return false;
      if (j.nama.toLowerCase().trim() !== targetName) return false;
      if (excludeId !== null && j.id === excludeId) return false;
      if (onlyActive && j.aktif !== 1 && j.aktif !== true) return false;
      return true;
    });
    return match ? [{ id: match.id, nama: match.nama, aktif: match.aktif ?? 1, is_demo: match.is_demo ?? 0 }] : [];
  }

  if (upper.startsWith('SELECT ID, NAMA FROM JENIS WHERE AKTIF = 1')) {
    const demoFilter = getDemoPartitionFilter(upper);
    return Array.from(memoryStore.jenis.values())
      .filter(j => (j.aktif === 1 || j.aktif === true) && matchesDemoPartition(j, demoFilter))
      .map(j => ({ id: j.id, nama: j.nama }));
  }

  if (upper.startsWith('SELECT ID, SUMBER_ID_BAWAAN FROM JENIS WHERE AKTIF = 1')) {
    return Array.from(memoryStore.jenis.values())
      .filter(j => j.aktif === 1 || j.aktif === true)
      .map(j => ({ id: j.id, sumber_id_bawaan: j.sumber_id_bawaan || 'otomatis' }));
  }

  // ATRIBUT & ATRIBUT_OPSI
  if (upper.startsWith('INSERT INTO ATRIBUT (')) {
    const nextId = nextNumericId(memoryStore.atribut);
    const a = {
      id: nextId,
      jenis_id: parseInt(String(params[0]), 10),
      kode: params[1],
      nama: params[2],
      tipe_isian: params[3],
      satuan: params[4] || null,
      wajib: params[5] === 1 || params[5] === true ? 1 : 0,
      urutan: params[6] || 0,
      masuk_nama: params[7] === 1 || params[7] === true ? 1 : 0,
      dibuat_pada: new Date().toISOString()
    };
    memoryStore.atribut.set(nextId, a);
    return { insertId: nextId, id: nextId, affectedRows: 1 };
  }

  if (upper.startsWith('SELECT * FROM ATRIBUT WHERE ID = ?')) {
    const id = parseInt(String(params[0]), 10);
    const a = memoryStore.atribut.get(id);
    return a ? [{ ...a }] : [];
  }

  if (upper.includes('FROM ATRIBUT WHERE JENIS_ID = ? AND LOWER(KODE) = LOWER(?) AND ID != ?')) {
    const jenisId = parseInt(String(params[0]), 10);
    const kode = String(params[1] || '').toLowerCase().trim();
    const excludeId = parseInt(String(params[2]), 10);
    const match = Array.from(memoryStore.atribut.values()).find(
      a => a.jenis_id === jenisId && String(a.kode).toLowerCase().trim() === kode && a.id !== excludeId
    );
    return match ? [{ id: match.id }] : [];
  }

  if (upper.startsWith('UPDATE ATRIBUT SET')) {
    const id = parseInt(String(params[params.length - 1]), 10);
    const a = memoryStore.atribut.get(id);
    if (a) {
      a.kode = params[0];
      a.nama = params[1];
      a.tipe_isian = params[2];
      a.satuan = params[3] || null;
      a.wajib = params[4] === 1 || params[4] === true ? 1 : 0;
      a.urutan = params[5] ?? a.urutan ?? 0;
      a.masuk_nama = params[6] === 1 || params[6] === true ? 1 : 0;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('DELETE FROM ATRIBUT WHERE ID = ?')) {
    const id = parseInt(String(params[0]), 10);
    const deleted = memoryStore.atribut.delete(id);
    return { affectedRows: deleted ? 1 : 0 };
  }

  if (upper.startsWith('SELECT * FROM ATRIBUT WHERE JENIS_ID = ?')) {
    const jenisId = parseInt(String(params[0]), 10);
    const list = Array.from(memoryStore.atribut.values()).filter(a => a.jenis_id === jenisId);
    list.sort((a, b) => a.urutan - b.urutan || a.id - b.id);
    return list.map(item => ({ ...item }));
  }

  if (upper.startsWith('INSERT INTO ATRIBUT_OPSI')) {
    const nextId = nextNumericId(memoryStore.atribut_opsi);
    const ao = {
      id: nextId,
      atribut_id: parseInt(String(params[0]), 10),
      nilai: params[1],
      urutan: params[2] || 0
    };
    memoryStore.atribut_opsi.set(nextId, ao);
    return { insertId: nextId, id: nextId, affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE ATRIBUT_OPSI SET NILAI = ?')) {
    const nilai = String(params[0]);
    const urutan = Number(params[1] || 0);
    const opsiId = parseInt(String(params[2]), 10);
    const atributId = parseInt(String(params[3]), 10);
    const ao = memoryStore.atribut_opsi.get(opsiId);
    if (ao && ao.atribut_id === atributId) {
      ao.nilai = nilai;
      ao.urutan = urutan;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('DELETE FROM ATRIBUT_OPSI WHERE ID = ?')) {
    const opsiId = parseInt(String(params[0]), 10);
    const deleted = memoryStore.atribut_opsi.delete(opsiId);
    return { affectedRows: deleted ? 1 : 0 };
  }

  if (upper.startsWith('DELETE FROM ATRIBUT_OPSI WHERE ATRIBUT_ID = ?')) {
    const atributId = parseInt(String(params[0]), 10);
    let count = 0;
    for (const [k, v] of memoryStore.atribut_opsi.entries()) {
      if (v.atribut_id === atributId) {
        memoryStore.atribut_opsi.delete(k);
        count++;
      }
    }
    return { affectedRows: count };
  }

  if (upper.startsWith('SELECT * FROM ATRIBUT_OPSI WHERE ATRIBUT_ID = ?')) {
    const atributId = parseInt(String(params[0]), 10);
    if (upper.includes('LOWER(NILAI) = LOWER(?)')) {
      const target = String(params[1]).toLowerCase();
      const match = Array.from(memoryStore.atribut_opsi.values())
        .filter(o => o.atribut_id === atributId && o.nilai.toLowerCase() === target);
      return match.map(m => ({ ...m }));
    }
    const list = Array.from(memoryStore.atribut_opsi.values()).filter(o => o.atribut_id === atributId);
    list.sort((a, b) => a.urutan - b.urutan || a.id - b.id);
    return list.map(item => ({ ...item }));
  }

  // PRODUK (v1.4.0 includes sumber_id, mode_stok, prefix_id, pola_id, roll_length_default, id_dikunci)
  if (upper.startsWith('INSERT INTO PRODUK (')) {
    const nextId = nextNumericId(memoryStore.produk);
    const { row: p, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'produk',
      params,
      {
        id: nextId,
        jenis_id: 1,
        nama: '',
        kategori: 'fast_moving',
        kategori_barang: 'Barang Habis Pakai',
        tipe_stok: 'unit',
        catatan: null,
        sumber_id: 'scan_sn',
        mode_stok: 'per_id',
        prefix_id: null,
        pola_id: null,
        roll_length_default: null,
        id_dikunci: 0,
        aktif: 1,
        is_demo: 0,
        dibuat_oleh: null,
        dibuat_pada: new Date().toISOString()
      },
      { numericCols: ['jenis_id', 'aktif', 'id_dikunci', 'is_demo', 'roll_length_default'] }
    );

    if (!matchedCols) {
      p.jenis_id = parseInt(String(params[0]), 10);
      p.nama = params[1];
      p.kategori = params[2] || 'fast_moving';
      p.kategori_barang = params[3] || 'Barang Habis Pakai';
      p.tipe_stok = params[4] || 'unit';
      p.catatan = params[5] || null;
      p.dibuat_oleh = params[6] || null;
    }

    if (!p.mode_stok) p.mode_stok = 'per_id';
    if (!p.sumber_id) p.sumber_id = p.mode_stok === 'jumlah' ? 'tanpa_id' : 'scan_sn';
    memoryStore.produk.set(nextId, p);
    return { insertId: nextId, id: nextId, affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE PRODUK SET JENIS_ID = ? WHERE ID = ?')) {
    const targetJenisId = parseInt(String(params[0]), 10);
    const id = parseInt(String(params[1]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.jenis_id = targetJenisId;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper === 'UPDATE PRODUK SET NAMA = ? WHERE ID = ?') {
    const id = parseInt(String(params[1]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.nama = params[0];
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper === 'UPDATE PRODUK SET SUMBER_ID = ? WHERE ID = ?') {
    const id = parseInt(String(params[1]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.sumber_id = params[0];
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper === 'UPDATE PRODUK SET SUMBER_ID = ?, MODE_STOK = ?, POLA_ID = ? WHERE ID = ?') {
    const id = parseInt(String(params[3]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.sumber_id = params[0];
      p.mode_stok = params[1];
      p.pola_id = params[2] || null;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE PRODUK SET SUMBER_ID =')) {
    const id = parseInt(String(params[params.length - 1]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.sumber_id = params[0];
      p.mode_stok = params[1];
      p.prefix_id = params[2] || null;
      p.pola_id = params[3] || null;
      if (upper.includes('ROLL_LENGTH_DEFAULT') && params.length >= 6) {
        p.roll_length_default = params[4] !== null && params[4] !== undefined ? Number(params[4]) : null;
      }
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE PRODUK SET MODE_STOK = ?')) {
    const id = parseInt(String(params[params.length - 1]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.mode_stok = params[0];
      if (upper.includes('ROLL_LENGTH_DEFAULT')) {
        p.roll_length_default = params[1] !== null && params[1] !== undefined ? Number(params[1]) : null;
      }
      if (upper.includes('ID_DIKUNCI = 1')) {
        p.id_dikunci = 1;
      }
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE PRODUK SET ID_DIKUNCI = 1')) {
    const id = parseInt(String(params[0]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.id_dikunci = 1;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE PRODUK SET NAMA =')) {
    const id = parseInt(String(params[params.length - 1]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.nama = params[0];
      p.kategori = params[1];
      if (upper.includes('SUMBER_ID = ?')) {
        p.kategori_barang = params[2] || 'Barang Habis Pakai';
        p.tipe_stok = params[3] || 'unit';
        p.catatan = params[4] || null;
        p.sumber_id = params[5] || p.sumber_id || 'scan_sn';
        p.mode_stok = params[6] || p.mode_stok || 'per_id';
        p.prefix_id = params[7] ?? null;
        p.pola_id = params[8] ?? null;
        if (upper.includes('ROLL_LENGTH_DEFAULT') && params.length >= 11) {
          p.roll_length_default = params[9] !== null && params[9] !== undefined ? Number(params[9]) : null;
        }
      } else if (params.length >= 6) {
        p.kategori_barang = params[2] || 'Barang Habis Pakai';
        p.tipe_stok = params[3] || 'unit';
        p.catatan = params[4] || null;
      } else {
        p.catatan = params[2] || null;
      }
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE PRODUK SET AKTIF = 0 WHERE ID = ?')) {
    const id = parseInt(String(params[0]), 10);
    const p = memoryStore.produk.get(id);
    if (p) {
      p.aktif = 0;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.includes('FROM PRODUK P') && upper.includes('WHERE P.ID = ?')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const id = parseInt(String(params[0]), 10);
    const p = memoryStore.produk.get(id);
    if (!p || !matchesDemoPartition(p, demoFilter)) return [];
    const j = memoryStore.jenis.get(p.jenis_id);
    return [{
      ...p,
      jenis_nama: j ? j.nama : '',
      kategori_barang: p.kategori_barang || 'Barang Habis Pakai',
      tipe_stok: p.tipe_stok || 'unit',
      sumber_id: p.sumber_id || 'scan_sn',
      mode_stok: p.mode_stok || 'per_id',
      prefix_id: p.prefix_id || null,
      pola_id: p.pola_id || null,
      roll_length_default: p.roll_length_default ?? null,
      id_dikunci: Number(p.id_dikunci || 0)
    }];
  }

  if (upper.includes('FROM PRODUK WHERE JENIS_ID = ? AND AKTIF = 1')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const jenisId = parseInt(String(params[0]), 10);
    const prods = Array.from(memoryStore.produk.values())
      .filter(p => p.jenis_id === jenisId && (p.aktif === 1 || p.aktif === true) && matchesDemoPartition(p, demoFilter));
    return prods.map(p => ({ id: p.id, nama: p.nama }));
  }

  if (upper.includes('SELECT DISTINCT TIPE_STOK FROM PRODUK')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const set = new Set<string>();
    for (const p of memoryStore.produk.values()) {
      if (p.tipe_stok && matchesDemoPartition(p, demoFilter)) set.add(p.tipe_stok.toLowerCase().trim());
    }
    return Array.from(set).map(tipe_stok => ({ tipe_stok }));
  }

  if (upper.includes('FROM PRODUK P') && (upper.includes("P.MODE_STOK = 'ROLL_METER'") || upper.includes('P.MODE_STOK = "ROLL_METER"'))) {
    const demoFilter = getDemoPartitionFilter(upper);
    const list = Array.from(memoryStore.produk.values())
      .filter(p => (p.aktif === 1 || p.aktif === true) && p.mode_stok === 'roll_meter' && matchesDemoPartition(p, demoFilter))
      .map(p => {
        const jenis = memoryStore.jenis.get(p.jenis_id);
        if (jenis && !matchesDemoPartition(jenis, demoFilter)) return null;
        return {
          ...p,
          produk_id: p.id,
          produk_nama: p.nama,
          tipe_stok: p.tipe_stok || 'meter',
          jenis_nama: jenis ? jenis.nama : ''
        };
      })
      .filter(Boolean) as any[];
    list.sort((a, b) => a.nama.localeCompare(b.nama));
    return list;
  }

  if (upper.includes('FROM PRODUK P') && upper.includes("CONCAT('PROD-', P.ID)")) {
    const q = String(params[0] || '').trim().toUpperCase();
    if (!q) return [];
    const demoFilter = getDemoPartitionFilter(upper);
    const activeProds = Array.from(memoryStore.produk.values())
      .filter(p => (p.aktif === 1 || p.aktif === true) && matchesDemoPartition(p, demoFilter));

    const matchProd =
      activeProds.find(p => (p.prefix_id || '').trim().toUpperCase() === q) ||
      activeProds.find(p => `PROD-${p.id}` === q) ||
      activeProds.find(p => String(p.id) === q) ||
      activeProds.find(p => (p.nama || '').trim().toUpperCase() === q);

    if (!matchProd) return [];
    return [{
      id: matchProd.id,
      nama: matchProd.nama,
      produk_nama: matchProd.nama,
      prefix_id: matchProd.prefix_id || null,
      mode_stok: matchProd.mode_stok || 'per_id',
      sumber_id: matchProd.sumber_id || 'scan_sn',
      roll_length_default: matchProd.roll_length_default ?? null,
      is_demo: matchProd.is_demo || 0,
      tipe_stok: matchProd.tipe_stok || 'unit'
    }];
  }

  if (upper.startsWith('SELECT P.*') && upper.includes('FROM PRODUK P')) {
    const demoFilter = getDemoPartitionFilter(upper);
    let list = Array.from(memoryStore.produk.values()).filter(p => {
      if (p.aktif !== 1 && p.aktif !== true) return false;
      if (!matchesDemoPartition(p, demoFilter)) return false;
      const jenis = memoryStore.jenis.get(p.jenis_id);
      if (jenis && !matchesDemoPartition(jenis, demoFilter)) return false;
      return true;
    });

    let paramIdx = 0;
    if (upper.includes('AND P.JENIS_ID = ?')) {
      const jId = parseInt(String(params[paramIdx++]), 10);
      list = list.filter(p => p.jenis_id === jId);
    }
    if (upper.includes('AND P.KATEGORI = ?')) {
      const kat = String(params[paramIdx++]);
      list = list.filter(p => p.kategori === kat);
    }
    if (upper.includes('P.KATEGORI_BARANG = ?')) {
      const katBarang = String(params[paramIdx++]);
      paramIdx++; // skip duplicate bound param
      list = list.filter(p => (p.kategori_barang || 'Barang Habis Pakai') === katBarang);
    }
    if (upper.includes('AND (LOWER(P.NAMA) LIKE ? OR LOWER(J.NAMA) LIKE ?)') || upper.includes('AND (LOWER(P.NAMA) LIKE ? OR LOWER(J.NAMA) LIKE ? OR LOWER(COALESCE(P.PREFIX_ID')) {
      const query = String(params[paramIdx]).replace(/%/g, '').toLowerCase();
      list = list.filter(p => {
        const j = memoryStore.jenis.get(p.jenis_id);
        const jName = j ? j.nama.toLowerCase() : '';
        const prefix = (p.prefix_id || '').toLowerCase();
        return p.nama.toLowerCase().includes(query) || jName.includes(query) || prefix.includes(query);
      });
    }

    const mapped = list.map(p => {
      const j = memoryStore.jenis.get(p.jenis_id);
      return {
        ...p,
        jenis_nama: j ? j.nama : '',
        kategori_barang: p.kategori_barang || 'Barang Habis Pakai',
        tipe_stok: p.tipe_stok || 'unit',
        sumber_id: p.sumber_id || 'scan_sn',
        mode_stok: p.mode_stok || 'per_id',
        prefix_id: p.prefix_id || null,
        pola_id: p.pola_id || null,
        roll_length_default: p.roll_length_default ?? null,
        id_dikunci: Number(p.id_dikunci || 0)
      };
    });
    mapped.sort((a, b) => a.nama.localeCompare(b.nama));
    return mapped;
  }

  if (upper.includes('FROM PRODUK') && upper.includes('LOWER(NAMA) = LOWER(?)')) {
    const demoFilter = getDemoPartitionFilter(upper);
    if (upper.includes('WHERE JENIS_ID = ? AND LOWER(NAMA) = LOWER(?)')) {
      const jId = parseInt(String(params[0]), 10);
      const targetName = String(params[1] || '').toLowerCase().trim();
      const excludeId = upper.includes('ID != ?') ? parseInt(String(params[2]), 10) : null;
      const filterActive = upper.includes('AKTIF = 1') ? 1 : upper.includes('AKTIF = 0') ? 0 : null;
      const matches = Array.from(memoryStore.produk.values()).filter(p => {
        if (!matchesDemoPartition(p, demoFilter)) return false;
        if (p.jenis_id !== jId) return false;
        if (p.nama.toLowerCase().trim() !== targetName) return false;
        if (excludeId !== null && p.id === excludeId) return false;
        if (filterActive === 1 && p.aktif !== 1 && p.aktif !== true) return false;
        if (filterActive === 0 && (p.aktif === 1 || p.aktif === true)) return false;
        return true;
      });
      return matches.map(m => ({ id: m.id, nama: m.nama }));
    }
    const targetName = String(params[0] || '').toLowerCase().trim();
    const jId = params[1] ? parseInt(String(params[1]), 10) : null;
    const match = Array.from(memoryStore.produk.values()).find(p => {
      if (!matchesDemoPartition(p, demoFilter)) return false;
      const nameMatch = p.nama.toLowerCase().trim() === targetName || (p.prefix_id || '').toLowerCase().trim() === targetName;
      return jId ? (nameMatch && p.jenis_id === jId) : nameMatch;
    });
    return match ? [{ id: match.id, nama: match.nama }] : [];
  }

  if (
    upper.startsWith('SELECT ID, JENIS_ID, NAMA FROM PRODUK WHERE AKTIF = 1') ||
    (upper.startsWith('SELECT ID, NAMA') && upper.includes('FROM PRODUK WHERE AKTIF = 1')) ||
    upper.startsWith('SELECT ID, JENIS_ID, NAMA, PREFIX_ID, MODE_STOK, SUMBER_ID, ROLL_LENGTH_DEFAULT FROM PRODUK WHERE AKTIF = 1')
  ) {
    const demoFilter = getDemoPartitionFilter(upper);
    return Array.from(memoryStore.produk.values())
      .filter(p => (p.aktif === 1 || p.aktif === true) && matchesDemoPartition(p, demoFilter))
      .map(p => ({
        id: p.id,
        jenis_id: p.jenis_id,
        nama: p.nama,
        kategori_barang: p.kategori_barang || 'Barang Habis Pakai',
        tipe_stok: p.tipe_stok || 'unit',
        sumber_id: p.sumber_id || 'scan_sn',
        mode_stok: p.mode_stok || 'per_id',
        prefix_id: p.prefix_id || null,
        pola_id: p.pola_id || null,
        roll_length_default: p.roll_length_default ?? null,
        id_dikunci: Number(p.id_dikunci || 0),
        is_demo: Number(p.is_demo || 0)
      }));
  }

  return undefined;
}
