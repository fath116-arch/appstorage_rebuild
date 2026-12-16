/**
 * Shared helpers for in-memory SQL adapter handlers
 * Supports exclusive Demo Sandbox partitioning (is_demo = 1 vs is_demo = 0)
 */

export type DemoPartitionFilter = 'ALL' | 'DEMO_ONLY' | 'REAL_ONLY';

export function getDemoPartitionFilter(upper: string): DemoPartitionFilter {
  if (upper.includes('IS_DEMO, 0) = 1') || upper.includes('IS_DEMO = 1')) {
    return 'DEMO_ONLY';
  }
  if (upper.includes('IS_DEMO, 0) = 0') || upper.includes('IS_DEMO = 0')) {
    return 'REAL_ONLY';
  }
  return 'ALL';
}

export function matchesDemoPartition(row: any, filter: DemoPartitionFilter): boolean {
  if (filter === 'ALL') return true;
  const isDemo = Number(row?.is_demo || 0) === 1;
  return filter === 'DEMO_ONLY' ? isDemo : !isDemo;
}

export function hasNoDemoFilter(upper: string): boolean {
  return getDemoPartitionFilter(upper) === 'REAL_ONLY';
}

export function isNotDemoRow(row: any): boolean {
  return Number(row?.is_demo || 0) === 0;
}

function splitTopLevelSqlArgs(inner: string): string[] {
  const args: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let parenDepth = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    const next = i + 1 < inner.length ? inner[i + 1] : '';

    if (inSingle) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i++;
      } else if (ch === "'" && next === "'") {
        current += next;
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }

    if (inDouble) {
      current += ch;
      if (ch === '\\' && next) {
        current += next;
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      current += ch;
    } else if (ch === '"') {
      inDouble = true;
      current += ch;
    } else if (ch === '(') {
      parenDepth++;
      current += ch;
    } else if (ch === ')') {
      if (parenDepth > 0) parenDepth--;
      current += ch;
    } else if (ch === ',' && parenDepth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (current.trim().length > 0 || args.length > 0) {
    args.push(current.trim());
  }
  return args;
}

export function parseInsertIntoRow(
  cleanSql: string,
  tableName: string,
  params: any[],
  defaults: Record<string, any> = {},
  options?: {
    numericCols?: string[];
    booleanCols?: string[];
    dateCols?: string[];
    normalizeDate?: (val: any) => string | null | undefined;
  }
): { row: Record<string, any>; matchedCols: boolean } {
  const row: Record<string, any> = { ...defaults };
  const numericSet = new Set((options?.numericCols || ['is_demo']).map(c => c.toLowerCase()));
  const boolSet = new Set((options?.booleanCols || []).map(c => c.toLowerCase()));
  const dateSet = new Set((options?.dateCols || []).map(c => c.toLowerCase()));

  const colRegex = new RegExp(`INSERT\\s+(?:IGNORE\\s+)?INTO\\s+${tableName}\\s*\\(([^)]+)\\)`, 'i');
  const colMatch = cleanSql.match(colRegex);
  const upperSql = cleanSql.toUpperCase();
  const valuesIdx = upperSql.indexOf('VALUES');
  const valuesPart = valuesIdx >= 0 ? cleanSql.slice(valuesIdx) : '';
  const openParen = valuesPart.indexOf('(');
  const closeParen = valuesPart.lastIndexOf(')');
  const valuesInner = openParen >= 0 && closeParen > openParen ? valuesPart.slice(openParen + 1, closeParen) : '';

  if (!colMatch || !valuesInner) {
    return { row, matchedCols: false };
  }

  const cols = colMatch[1].split(',').map(c => c.trim().replace(/^`|`$/g, '').toLowerCase());
  const valTokens = splitTopLevelSqlArgs(valuesInner);
  let pIdx = 0;

  cols.forEach((col, i) => {
    const tok = valTokens[i];
    if (tok === undefined) return;
    const tokUpper = tok.toUpperCase();

    if (tok === '?') {
      const raw = params[pIdx++];
      if (boolSet.has(col)) {
        row[col] = raw === true || raw === 1 || raw === '1';
      } else if (numericSet.has(col)) {
        row[col] = raw !== null && raw !== undefined ? Number(raw) : (defaults[col] ?? null);
      } else if (dateSet.has(col)) {
        row[col] = raw ? ((options?.normalizeDate ? options.normalizeDate(raw) : null) || String(raw)) : null;
      } else {
        row[col] = raw ?? null;
      }
    } else if (tokUpper === 'NULL') {
      row[col] = null;
    } else if (tokUpper === 'TRUE' || tokUpper === 'FALSE') {
      const boolVal = tokUpper === 'TRUE';
      row[col] = numericSet.has(col) ? (boolVal ? 1 : 0) : boolVal;
    } else if (tokUpper === 'NOW()' || tokUpper === 'CURRENT_TIMESTAMP' || tokUpper === 'CURRENT_TIMESTAMP()') {
      row[col] = new Date().toISOString();
    } else {
      const stripped = tok.replace(/^['"]|['"]$/g, '');
      if (boolSet.has(col)) {
        row[col] = stripped === '1' || stripped.toUpperCase() === 'TRUE';
      } else if (numericSet.has(col)) {
        const n = Number(stripped);
        row[col] = Number.isFinite(n) ? n : (defaults[col] ?? 0);
      } else {
        row[col] = stripped;
      }
    }
  });

  return { row, matchedCols: true };
}

