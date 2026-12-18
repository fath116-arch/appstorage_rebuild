/**
 * PostgreSQL Compatibility & SQL Translation Layer
 * Menerjemahkan placeholder, DML, dan DDL MariaDB ke dialek PostgreSQL secara deterministik.
 */

const TABLE_CONFLICT_KEYS: Record<string, string> = {
  users: 'id',
  jenis: 'id',
  atribut: 'id',
  atribut_opsi: 'id',
  produk: 'id',
  box: 'id',
  item: 'id',
  stok_jumlah: 'produk_id, box_id',
  transaksi: 'id',
  transaksi_detail: 'id',
  cable_usage_entries: 'id',
  checklists: 'id',
  sampah_hapus: 'id',
  pengaturan: 'kunci',
  wa_thresholds: 'id',
  wa_alert_status: 'id',
  wa_config: 'id',
  sesi: 'id',
  api_keys: 'id',
  ticket_consumptions: 'ticket_id',
  ticket_idempotency: 'id',
  ticket_integration_logs: 'id',
  audit_logs: 'id',
  items: 'id',
  transactions: 'id',
  _schema_migrations: 'name'
};

const UPSERT_SQL_KEYWORDS = new Set([
  'EXCLUDED',
  'COALESCE',
  'NULLIF',
  'GREATEST',
  'LEAST',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
  'AND',
  'OR',
  'NOT',
  'IS',
  'NULL',
  'TRUE',
  'FALSE',
  'CURRENT_TIMESTAMP',
  'CURRENT_DATE',
  'CURRENT_TIME',
  'DEFAULT',
  'VALUES',
  'CAST',
  'AS',
  'INTEGER',
  'BIGINT',
  'TEXT',
  'VARCHAR',
  'BOOLEAN',
  'NUMERIC',
  'DECIMAL',
  'TIMESTAMP'
]);

function splitTopLevelAssignments(fragment: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inSingle = false;

  for (let i = 0; i < fragment.length; i++) {
    const ch = fragment[i];
    const prev = i > 0 ? fragment[i - 1] : '';

    if (ch === "'" && prev !== '\\') {
      inSingle = !inSingle;
      current += ch;
      continue;
    }

    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = '';
        continue;
      }
    }

    current += ch;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function qualifyBareColumnsInRhs(expr: string, tableName: string): string {
  if (!tableName) return expr;

  let out = '';
  let inSingle = false;
  let inDouble = false;
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    const prev = i > 0 ? expr[i - 1] : '';

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      out += ch;
      i++;
      continue;
    }

    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      out += ch;
      i++;
      continue;
    }

    if (!inSingle && !inDouble && /[a-zA-Z_]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[a-zA-Z0-9_]/.test(expr[end])) {
        end++;
      }
      const ident = expr.slice(i, end);
      const upperIdent = ident.toUpperCase();
      const charBefore = i > 0 ? expr[i - 1] : '';
      let lookahead = end;
      while (lookahead < expr.length && /\s/.test(expr[lookahead])) {
        lookahead++;
      }
      const charAfter = lookahead < expr.length ? expr[lookahead] : '';
      const rawNextChar = end < expr.length ? expr[end] : '';

      const isAlreadyQualified = charBefore === '.' || rawNextChar === '.';
      const isFunctionCall = charAfter === '(';
      const isKeyword = UPSERT_SQL_KEYWORDS.has(upperIdent);

      if (!isAlreadyQualified && !isFunctionCall && !isKeyword) {
        out += `${tableName}.${ident}`;
      } else {
        out += ident;
      }
      i = end;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

function extractInsertedColumns(beforeDup: string): Set<string> {
  const cols = new Set<string>();
  const colMatch = stripLeadingSqlComments(beforeDup).match(/^\s*INSERT\s+(?:IGNORE\s+)?INTO\s+[a-zA-Z0-9_]+\s*\(([^)]+)\)/i);
  if (!colMatch) return cols;
  for (const rawCol of colMatch[1].split(',')) {
    const clean = rawCol.trim().toLowerCase();
    if (clean) cols.add(clean);
  }
  return cols;
}

function resolveUpsertConflictTarget(tableName: string, insertedCols: Set<string>): string {
  if (tableName === 'produk') {
    if (!insertedCols.has('id') && insertedCols.has('jenis_id') && insertedCols.has('nama')) {
      return 'jenis_id, nama';
    }
    return 'id';
  }
  if (tableName === 'jenis') {
    return insertedCols.size > 0 && !insertedCols.has('id') && insertedCols.has('nama') ? 'nama' : 'id';
  }
  if (tableName === 'box') {
    return insertedCols.size > 0 && !insertedCols.has('id') && insertedCols.has('kode') ? 'kode' : 'id';
  }
  if (tableName === 'item') {
    return insertedCols.size > 0 && !insertedCols.has('id') && insertedCols.has('kode_id') ? 'kode_id' : 'id';
  }
  if (tableName === 'users') {
    if (insertedCols.size > 0 && !insertedCols.has('id')) {
      if (insertedCols.has('username')) return 'username';
      if (insertedCols.has('email')) return 'email';
    }
    return 'id';
  }
  return TABLE_CONFLICT_KEYS[tableName] || 'id';
}

/**
 * Menghapus backtick MariaDB di luar string literal.
 * Identifier skema proyek menggunakan huruf kecil standar sehingga aman tanpa tanda kutip.
 */
function stripBackticksOutsideStrings(sql: string): string {
  let out = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const prev = i > 0 ? sql[i - 1] : '';

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      out += ch;
    } else if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      out += ch;
    } else if (ch === '`' && !inSingle && !inDouble) {
      // Lewati backtick di luar string literal
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Mengonversi placeholder `?` (MariaDB) menjadi `$1, $2, ...` (PostgreSQL)
 * tanpa menyentuh tanda `?` di dalam string literal atau komentar SQL.
 */
export function convertPlaceholdersToPg(sql: string): string {
  let out = '';
  let paramIndex = 1;
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = i + 1 < sql.length ? sql[i + 1] : '';
    const prev = i > 0 ? sql[i - 1] : '';

    if (inLineComment) {
      out += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      out += ch;
      if (ch === '*' && next === '/') {
        out += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        out += ch;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        out += ch;
        continue;
      }
    }

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      out += ch;
      continue;
    }

    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      out += ch;
      continue;
    }

    if (ch === '?' && !inSingle && !inDouble) {
      out += `$${paramIndex++}`;
    } else {
      out += ch;
    }
  }

  return out;
}

/**
 * Mengonversi `INSERT INTO table ... ON DUPLICATE KEY UPDATE ...` ke `ON CONFLICT (...) DO UPDATE SET ...`
 * sekaligus mengkualifikasi kolom target di ekspresi RHS untuk mencegah ambiguitas dengan `EXCLUDED`.
 */
function translateUpsertToPg(sql: string): string {
  const dupMatch = sql.match(/\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i);
  if (!dupMatch || dupMatch.index === undefined) {
    return sql;
  }

  const beforeDup = sql.slice(0, dupMatch.index).trimEnd();
  const afterDup = sql.slice(dupMatch.index + dupMatch[0].length).trim();

  const beforeDupNoComments = stripLeadingSqlComments(beforeDup);
  const tableMatch = beforeDupNoComments.match(/^\s*INSERT\s+(?:IGNORE\s+)?INTO\s+([a-zA-Z0-9_]+)/i);
  const tableName = tableMatch ? tableMatch[1].toLowerCase() : '';
  const insertedCols = extractInsertedColumns(beforeDupNoComments);
  const conflictTarget = resolveUpsertConflictTarget(tableName, insertedCols);

  const assignments = splitTopLevelAssignments(afterDup).map((assign) => {
    const eqIdx = assign.indexOf('=');
    if (eqIdx === -1) {
      return assign;
    }
    const lhs = assign.slice(0, eqIdx).trim();
    const rawRhs = assign.slice(eqIdx + 1).trim();
    const rhsWithExcluded = rawRhs.replace(/\bVALUES\s*\(\s*([a-zA-Z0-9_]+)\s*\)/gi, 'EXCLUDED.$1');
    const qualifiedRhs = qualifyBareColumnsInRhs(rhsWithExcluded, tableName);
    return `${lhs} = ${qualifiedRhs}`;
  });

  return `${beforeDup} ON CONFLICT (${conflictTarget}) DO UPDATE SET ${assignments.join(', ')}`;
}

/**
 * Mengonversi `INSERT IGNORE INTO ...` menjadi `INSERT INTO ... ON CONFLICT DO NOTHING`
 */
function translateInsertIgnoreToPg(sql: string): string {
  if (!/^\s*INSERT\s+IGNORE\s+INTO\b/i.test(stripLeadingSqlComments(sql))) {
    return sql;
  }
  const withoutIgnore = sql.replace(/\bINSERT\s+IGNORE\s+INTO\b/i, 'INSERT INTO');
  if (/\bON\s+CONFLICT\b/i.test(withoutIgnore)) {
    return withoutIgnore;
  }
  return `${withoutIgnore} ON CONFLICT DO NOTHING`;
}

/**
 * Menghapus komentar SQL di awal string untuk deteksi jenis query secara akurat.
 */
function stripLeadingSqlComments(sql: string): string {
  let s = sql.trimStart();
  while (s.length > 0) {
    if (s.startsWith('--')) {
      const nl = s.indexOf('\n');
      s = nl === -1 ? '' : s.slice(nl + 1).trimStart();
    } else if (s.startsWith('/*')) {
      const end = s.indexOf('*/');
      s = end === -1 ? '' : s.slice(end + 2).trimStart();
    } else {
      break;
    }
  }
  return s;
}

/**
 * Mengecek apakah query merupakan DML tulis (`INSERT`, `UPDATE`, `DELETE`)
 */
export function isWriteDmlQuery(sql: string): boolean {
  const upper = stripLeadingSqlComments(sql).toUpperCase();
  return upper.startsWith('INSERT') || upper.startsWith('UPDATE') || upper.startsWith('DELETE');
}

function findMatchingParen(sql: string, openIdx: number): number {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = openIdx; i < sql.length; i++) {
    const ch = sql[i];
    const prev = i > 0 ? sql[i - 1] : '';

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
  }
  return -1;
}

function rewriteFunctionCall(
  sql: string,
  funcName: string,
  transformArgs: (innerArgsText: string) => string
): string {
  const regex = new RegExp(`\\b${funcName}\\s*\\(`, 'i');
  let current = sql;
  let safety = 0;

  while (safety++ < 64) {
    let matchIdx = -1;
    let openParenIdx = -1;
    let inSingle = false;
    let inDouble = false;

    for (let i = 0; i < current.length; i++) {
      const ch = current[i];
      const prev = i > 0 ? current[i - 1] : '';
      if (ch === "'" && !inDouble && prev !== '\\') {
        inSingle = !inSingle;
        continue;
      }
      if (ch === '"' && !inSingle && prev !== '\\') {
        inDouble = !inDouble;
        continue;
      }
      if (!inSingle && !inDouble) {
        const slice = current.slice(i);
        const m = slice.match(regex);
        if (m && m.index === 0) {
          const charBefore = i > 0 ? current[i - 1] : '';
          if (!/[a-zA-Z0-9_.]/.test(charBefore)) {
            matchIdx = i;
            openParenIdx = i + m[0].length - 1;
            break;
          }
        }
      }
    }

    if (matchIdx === -1 || openParenIdx === -1) break;
    const closeParenIdx = findMatchingParen(current, openParenIdx);
    if (closeParenIdx === -1) break;

    const inner = current.slice(openParenIdx + 1, closeParenIdx);
    const rewritten = transformArgs(inner);
    current = `${current.slice(0, matchIdx)}${rewritten}${current.slice(closeParenIdx + 1)}`;
  }

  return current;
}

function translateMysqlFunctionsToPg(sql: string): string {
  let out = sql;
  out = out.replace(/\bIFNULL\s*\(/gi, 'COALESCE(');
  out = out.replace(/\bUTC_TIMESTAMP\s*\(\s*\)/gi, 'CURRENT_TIMESTAMP');
  out = out.replace(/\bNOW\s*\(\s*\)/gi, 'CURRENT_TIMESTAMP');

  // GROUP_CONCAT(expr [ORDER BY ord] [SEPARATOR sep]) -> STRING_AGG(CAST(expr AS TEXT), sep [ORDER BY ord])
  out = rewriteFunctionCall(out, 'GROUP_CONCAT', (inner) => {
    const trimmed = inner.trim();
    const sepMatch = trimmed.match(/\s+SEPARATOR\s+('(?:[^'\\]|\\.)*')\s*$/i);
    const sepLiteral = sepMatch ? sepMatch[1] : "','";
    const beforeSep = sepMatch ? trimmed.slice(0, sepMatch.index).trim() : trimmed;
    const orderMatch = beforeSep.match(/\s+ORDER\s+BY\s+([\s\S]+)$/i);
    const exprPart = orderMatch ? beforeSep.slice(0, orderMatch.index).trim() : beforeSep;
    const orderClause = orderMatch ? ` ORDER BY ${orderMatch[1].trim()}` : '';
    return `STRING_AGG(CAST(${exprPart} AS TEXT), ${sepLiteral}${orderClause})`;
  });

  // SUBSTRING_INDEX(str, delim, 1) -> SPLIT_PART(str, delim, 1)
  out = rewriteFunctionCall(out, 'SUBSTRING_INDEX', (inner) => {
    const args = splitTopLevelCommas(inner);
    if (args.length === 3 && args[2].trim() === '1') {
      return `SPLIT_PART(${args[0]}, ${args[1]}, 1)`;
    }
    return `SPLIT_PART(${args.join(', ')})`;
  });

  // JSON_ARRAY(...) -> json_build_array(...)::text
  out = rewriteFunctionCall(out, 'JSON_ARRAY', (inner) => {
    const trimmed = inner.trim();
    if (!trimmed) return "'[]'";
    return `json_build_array(${trimmed})::text`;
  });

  // JSON_QUOTE(val) -> to_json(CAST(val AS TEXT))::text
  out = rewriteFunctionCall(out, 'JSON_QUOTE', (inner) => {
    return `to_json(CAST(${inner.trim()} AS TEXT))::text`;
  });

  // JSON_VALID(val) -> cek pola awal JSON object/array secara deterministik di PostgreSQL
  out = rewriteFunctionCall(out, 'JSON_VALID', (inner) => {
    return `(TRIM(COALESCE(CAST(${inner.trim()} AS TEXT), '')) ~ '^[\\{\\[]')`;
  });

  // IF(cond, t, f) -> (CASE WHEN cond THEN t ELSE f END)
  out = rewriteFunctionCall(out, 'IF', (inner) => {
    const args = splitTopLevelCommas(inner);
    if (args.length === 3) {
      return `(CASE WHEN ${args[0]} THEN ${args[1]} ELSE ${args[2]} END)`;
    }
    return `COALESCE(${inner})`;
  });

  return out;
}

function findTopLevelKeyword(sql: string, keywordRegex: RegExp, startFrom = 0): { index: number; matchText: string } | null {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = startFrom; i < sql.length; i++) {
    const ch = sql[i];
    const prev = i > 0 ? sql[i - 1] : '';

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0) {
        const prevChar = i > 0 ? sql[i - 1] : ' ';
        if (/[a-zA-Z0-9_.]/.test(prevChar)) continue;
        const m = sql.slice(i).match(keywordRegex);
        if (m && m.index === 0) {
          return { index: i, matchText: m[0] };
        }
      }
    }
  }
  return null;
}

/**
 * Mengonversi sintaks MariaDB `UPDATE t alias JOIN src ON cond SET alias.col = val [WHERE filter]`
 * menjadi sintaks PostgreSQL `UPDATE t alias SET col = val FROM src WHERE (cond) [AND (filter)]`.
 */
function translateUpdateJoinToPg(sql: string): string {
  const noComments = stripLeadingSqlComments(sql);
  if (!/^\s*UPDATE\b/i.test(noComments)) {
    return sql;
  }

  const updateMatch = noComments.match(/^\s*UPDATE\s+([a-zA-Z0-9_]+)(?:\s+(?:AS\s+)?([a-zA-Z0-9_]+))?/i);
  if (!updateMatch) return sql;

  const targetTable = updateMatch[1];
  const targetAlias = updateMatch[2] && !/^(?:INNER|LEFT|RIGHT|JOIN|SET)$/i.test(updateMatch[2]) ? updateMatch[2] : '';

  const joinHit = findTopLevelKeyword(noComments, /^(?:INNER\s+)?JOIN\b/i, updateMatch[0].length);
  const setHit = findTopLevelKeyword(noComments, /^SET\b/i, updateMatch[0].length);
  if (!joinHit || !setHit || joinHit.index > setHit.index) {
    return sql;
  }

  const joinSegment = noComments.slice(joinHit.index + joinHit.matchText.length, setHit.index).trim();
  const onHit = findTopLevelKeyword(joinSegment, /^ON\b/i, 0);
  if (!onHit) {
    return sql;
  }

  const fromSource = joinSegment.slice(0, onHit.index).trim();
  const onCond = joinSegment.slice(onHit.index + onHit.matchText.length).trim();

  const afterSet = noComments.slice(setHit.index + setHit.matchText.length);
  const whereHit = findTopLevelKeyword(afterSet, /^WHERE\b/i, 0);
  const rawSetClause = (whereHit ? afterSet.slice(0, whereHit.index) : afterSet).trim();
  const rawWhereClause = whereHit ? afterSet.slice(whereHit.index + whereHit.matchText.length).trim() : '';

  const targetPrefixes = [targetTable, targetAlias].filter(Boolean);
  const cleanedAssignments = splitTopLevelAssignments(rawSetClause).map((assign) => {
    const eqIdx = assign.indexOf('=');
    if (eqIdx === -1) return assign;
    let lhs = assign.slice(0, eqIdx).trim();
    const rhs = assign.slice(eqIdx + 1).trim();
    for (const prefix of targetPrefixes) {
      const prefixRe = new RegExp(`^${prefix}\\.`, 'i');
      if (prefixRe.test(lhs)) {
        lhs = lhs.replace(prefixRe, '');
        break;
      }
    }
    return `${lhs} = ${rhs}`;
  });

  const targetHeader = targetAlias ? `${targetTable} ${targetAlias}` : targetTable;
  const combinedWhere = rawWhereClause ? `(${onCond}) AND (${rawWhereClause})` : onCond;
  return `UPDATE ${targetHeader} SET ${cleanedAssignments.join(', ')} FROM ${fromSource} WHERE ${combinedWhere}`;
}

/**
 * Menerjemahkan query SQL runtime MariaDB ke PostgreSQL (termasuk placeholder `$1, $2, ...`).
 */
export function translateRuntimeSqlToPg(sql: string): string {
  let out = stripBackticksOutsideStrings(sql).trim();
  if (out.endsWith(';')) {
    out = out.slice(0, -1).trimEnd();
  }

  out = translateMysqlFunctionsToPg(out);
  out = translateUpdateJoinToPg(out);
  out = translateInsertIgnoreToPg(out);
  out = translateUpsertToPg(out);

  if (/^\s*INSERT\s+INTO\b/i.test(stripLeadingSqlComments(out)) && !/\bRETURNING\b/i.test(out)) {
    out = `${out} RETURNING *`;
  }

  return convertPlaceholdersToPg(out);
}

/**
 * Menerjemahkan definisi tipe kolom MariaDB ke PostgreSQL.
 */
function mapColumnTypesToPg(fragment: string): string {
  let out = fragment;
  out = out.replace(/\bBIGINT\s*\(\s*\d+\s*\)\s*(?:UNSIGNED\s+)?(?:NOT\s+NULL\s+)?AUTO_INCREMENT\s+PRIMARY\s+KEY/gi, 'BIGSERIAL PRIMARY KEY');
  out = out.replace(/\bINT(?:EGER)?\s*(?:\(\s*\d+\s*\))?\s*(?:UNSIGNED\s+)?(?:NOT\s+NULL\s+)?AUTO_INCREMENT\s+PRIMARY\s+KEY/gi, 'SERIAL PRIMARY KEY');
  out = out.replace(/\bBIGINT\s*(?:\(\s*\d+\s*\))?\s*(?:UNSIGNED\s+)?AUTO_INCREMENT/gi, 'BIGSERIAL');
  out = out.replace(/\bINT(?:EGER)?\s*(?:\(\s*\d+\s*\))?\s*(?:UNSIGNED\s+)?AUTO_INCREMENT/gi, 'SERIAL');
  out = out.replace(/\bTINYINT\s*\(\s*1\s*\)/gi, 'SMALLINT');
  out = out.replace(/\bTINYINT\s*(?:\(\s*\d+\s*\))?/gi, 'SMALLINT');
  out = out.replace(/\bBIGINT\s*\(\s*\d+\s*\)/gi, 'BIGINT');
  out = out.replace(/\bINT\s*\(\s*\d+\s*\)/gi, 'INTEGER');
  out = out.replace(/\bUNSIGNED\b/gi, '');
  out = out.replace(/\bDATETIME(?:\s*\(\s*\d+\s*\))?/gi, 'TIMESTAMP');
  out = out.replace(/\bTIMESTAMP(?:\s*\(\s*\d+\s*\))?/gi, 'TIMESTAMP');
  out = out.replace(/\b(?:LONGTEXT|MEDIUMTEXT|TINYTEXT)\b/gi, 'TEXT');
  out = out.replace(/\bDOUBLE\b/gi, 'DOUBLE PRECISION');
  out = out.replace(/\bENUM\s*\([^)]+\)/gi, 'VARCHAR(64)');
  out = out.replace(/\bON\s+UPDATE\s+CURRENT_TIMESTAMP(?:\s*\(\s*\d*\s*\))?/gi, '');
  out = out.replace(/\bCOMMENT\s+'[^']*'/gi, '');
  return out;
}

/**
 * Memecah isi `CREATE TABLE (...)` berdasarkan koma level-atas (di luar tanda kurung dan kutipan).
 */
function splitTopLevelCommas(body: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inSingle = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    const prev = i > 0 ? body[i - 1] : '';

    if (ch === "'" && prev !== '\\') {
      inSingle = !inSingle;
      current += ch;
      continue;
    }

    if (!inSingle) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = '';
        continue;
      }
    }

    current += ch;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

/**
 * Menghapus komentar `-- ...` di luar string literal agar koma di dalam komentar
 * tidak memecah definisi kolom `CREATE TABLE`.
 */
function stripLineCommentsOutsideStrings(sql: string): string {
  let out = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = i + 1 < sql.length ? sql[i + 1] : '';
    const prev = i > 0 ? sql[i - 1] : '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        out += ch;
      }
      continue;
    }

    if (ch === "'" && !inDouble && prev !== '\\') {
      inSingle = !inSingle;
      out += ch;
      continue;
    }

    if (ch === '"' && !inSingle && prev !== '\\') {
      inDouble = !inDouble;
      out += ch;
      continue;
    }

    if (!inSingle && !inDouble && ch === '-' && next === '-') {
      inLineComment = true;
      i++;
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Menerjemahkan satu statement DDL/migrasi MariaDB ke satu atau lebih statement PostgreSQL.
 */
export function translateMigrationStatementToPg(rawStatement: string): string[] {
  let stmt = stripBackticksOutsideStrings(rawStatement);
  stmt = stripLineCommentsOutsideStrings(stmt).trim();
  if (!stmt) return [];

  // RENAME TABLE old_name TO new_name
  const renameMatch = stmt.match(/^RENAME\s+TABLE\s+([a-zA-Z0-9_]+)\s+TO\s+([a-zA-Z0-9_]+)/i);
  if (renameMatch) {
    const outStmts = [`ALTER TABLE ${renameMatch[1]} RENAME TO ${renameMatch[2]}`];
    if (renameMatch[2].toLowerCase() === 'stok_jumlah') {
      outStmts.push('CREATE INDEX IF NOT EXISTS idx_stok_jumlah_is_demo ON stok_jumlah (is_demo)');
    }
    return outStmts;
  }

  // CREATE TABLE
  const createTableMatch = stmt.match(
    /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)\s*\(([\s\S]*)\)\s*(?:ENGINE\s*=[\s\S]*)?$/i
  );
  if (createTableMatch) {
    const tableName = createTableMatch[1];
    const body = createTableMatch[2];
    const items = splitTopLevelCommas(body);
    const pgColumnsAndConstraints: string[] = [];
    const postIndexes: string[] = [];

    for (const item of items) {
      const trimmed = item.trim();
      const uniqueKeyMatch = trimmed.match(/^UNIQUE\s+(?:KEY|INDEX)\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)/i);
      if (uniqueKeyMatch) {
        pgColumnsAndConstraints.push(`CONSTRAINT ${uniqueKeyMatch[1]} UNIQUE (${uniqueKeyMatch[2]})`);
        continue;
      }

      const plainKeyMatch = trimmed.match(/^(?:KEY|INDEX)\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)/i);
      if (plainKeyMatch) {
        postIndexes.push(`CREATE INDEX IF NOT EXISTS ${plainKeyMatch[1]} ON ${tableName} (${plainKeyMatch[2]})`);
        continue;
      }

      pgColumnsAndConstraints.push(mapColumnTypesToPg(trimmed));
    }

    const createSql = `CREATE TABLE IF NOT EXISTS ${tableName} (\n  ${pgColumnsAndConstraints.join(',\n  ')}\n)`;
    return [createSql, ...postIndexes];
  }

  // CREATE [UNIQUE] INDEX
  if (/^CREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(stmt)) {
    const withIfNotExists = stmt.replace(
      /^CREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS\b)/i,
      (_, uniq: string | undefined) => `CREATE ${uniq || ''}INDEX IF NOT EXISTS `
    );
    return [withIfNotExists];
  }

  // DROP INDEX idx ON table -> DROP INDEX IF EXISTS idx
  const dropIdxMatch = stmt.match(/^DROP\s+INDEX\s+(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_]+)\s+ON\s+[a-zA-Z0-9_]+/i);
  if (dropIdxMatch) {
    return [`DROP INDEX IF EXISTS ${dropIdxMatch[1]}`];
  }

  // ALTER TABLE
  if (/^ALTER\s+TABLE\b/i.test(stmt)) {
    const tableMatch = stmt.match(/^ALTER\s+TABLE\s+([a-zA-Z0-9_]+)\s+([\s\S]+)$/i);
    if (tableMatch) {
      const tableName = tableMatch[1];
      let clause = tableMatch[2].trim();

      const addIdxMatch = clause.match(/^ADD\s+(UNIQUE\s+)?(?:INDEX|KEY)\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)/i);
      if (addIdxMatch) {
        const uniq = addIdxMatch[1] ? 'UNIQUE ' : '';
        return [`CREATE ${uniq}INDEX IF NOT EXISTS ${addIdxMatch[2]} ON ${tableName} (${addIdxMatch[3]})`];
      }

      const dropFkMatch = clause.match(/^DROP\s+FOREIGN\s+KEY\s+(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_]+)/i);
      if (dropFkMatch) {
        return [`ALTER TABLE ${tableName} DROP CONSTRAINT IF EXISTS ${dropFkMatch[1]}`];
      }

      const dropIdxAlterMatch = clause.match(/^DROP\s+(?:INDEX|KEY)\s+(?:IF\s+EXISTS\s+)?([a-zA-Z0-9_]+)/i);
      if (dropIdxAlterMatch) {
        return [`DROP INDEX IF EXISTS ${dropIdxAlterMatch[1]}`];
      }

      // Hapus klausa posisi kolom MariaDB (AFTER col / FIRST)
      clause = clause.replace(/\s+AFTER\s+[a-zA-Z0-9_]+/gi, '');
      clause = clause.replace(/\s+FIRST\b/gi, '');

      // MODIFY COLUMN col TYPE ... -> ALTER COLUMN col TYPE TYPE (+ NOT NULL / DROP NOT NULL / DEFAULT)
      const modifyMatch = clause.match(/^MODIFY\s+(?:COLUMN\s+)?([a-zA-Z0-9_]+)\s+([\s\S]+)$/i);
      if (modifyMatch) {
        const colName = modifyMatch[1];
        const colDef = mapColumnTypesToPg(modifyMatch[2]).trim();
        const typeOnly = colDef.split(/\s+(?:NOT\s+NULL|NULL|DEFAULT|PRIMARY|UNIQUE|CHECK|REFERENCES)\b/i)[0].trim();
        const stmts: string[] = [`ALTER TABLE ${tableName} ALTER COLUMN ${colName} TYPE ${typeOnly}`];

        if (/\bNOT\s+NULL\b/i.test(colDef)) {
          stmts.push(`ALTER TABLE ${tableName} ALTER COLUMN ${colName} SET NOT NULL`);
        } else if (/(?:^|\s)NULL\b/i.test(colDef)) {
          stmts.push(`ALTER TABLE ${tableName} ALTER COLUMN ${colName} DROP NOT NULL`);
        }

        const defaultMatch = colDef.match(/\bDEFAULT\s+('(?:[^'\\]|\\.)*'|[^\s,]+)/i);
        if (defaultMatch) {
          stmts.push(`ALTER TABLE ${tableName} ALTER COLUMN ${colName} SET DEFAULT ${defaultMatch[1]}`);
        }

        return stmts;
      }

      return [`ALTER TABLE ${tableName} ${mapColumnTypesToPg(clause)}`];
    }
  }

  // DML di file migrasi (INSERT IGNORE, INSERT ... ON DUPLICATE KEY UPDATE, UPDATE JOIN, DELETE)
  const compatStmt = stmt.replace(/\bMAX\s*\(\s*wt\.is_watchlist\s*\)/gi, 'BOOL_OR(wt.is_watchlist)');
  return [translateRuntimeSqlToPg(compatStmt)];
}
