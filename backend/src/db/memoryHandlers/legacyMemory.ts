/**
 * Memory Query Handler: Operational Auxiliary & Migration Read Fallbacks
 * (api_keys, checklists, whatsapp_config, whatsapp_logs, plus startup consolidation readbacks)
 */

import crypto from 'crypto';
import { memoryStore } from '../memoryStore';
import { getDemoPartitionFilter, matchesDemoPartition, parseInsertIntoRow } from './memoryUtils';

function safeSha256HexEquals(stored: unknown, targetHex: string): boolean {
  const a = String(stored || '').trim().toLowerCase();
  const b = String(targetHex || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function handleLegacyMemoryQuery(cleanSql: string, upper: string, params: any[]): any {
  // Startup read fallback for DataConsolidationService (legacy snapshot check)
  if (upper.startsWith('SELECT') && upper.includes('FROM ITEMS')) {
    return Array.from(memoryStore.items.values()).filter(it => !it.is_deleted);
  }

  // Startup read fallback for DataConsolidationService (legacy transactions check)
  if (upper.startsWith('SELECT') && upper.includes('FROM TRANSACTIONS')) {
    const list = Array.from(memoryStore.transactions.values());
    list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return list;
  }

  // SELECT api_keys
  if (upper.startsWith('SELECT') && upper.includes('FROM API_KEYS')) {
    const demoFilter = getDemoPartitionFilter(upper);
    if (upper.includes('WHERE API_KEY_HASH = ?')) {
      const requireActive = upper.includes('IS_ACTIVE = TRUE') || upper.includes('IS_ACTIVE = 1');
      const targetHash = String(params[0] || '');
      const match = Array.from(memoryStore.api_keys.values()).find(
        k => safeSha256HexEquals(k.api_key_hash, targetHash) && (!requireActive || Boolean(k.is_active)) && matchesDemoPartition(k, demoFilter)
      );
      return match ? [{ ...match }] : [];
    }
    if (upper.includes('WHERE ID = ?')) {
      const match = memoryStore.api_keys.get(params[0]);
      if (!match || !matchesDemoPartition(match, demoFilter)) return [];
      return [{ ...match }];
    }
    const selectAll = upper.startsWith('SELECT *');
    const list = Array.from(memoryStore.api_keys.values())
      .filter(k => matchesDemoPartition(k, demoFilter))
      .map(k => {
        if (selectAll) return { ...k };
        const { api_key_hash: _omitted, ...safe } = k;
        return safe;
      });
    list.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    return list;
  }

  // UPDATE api_keys
  if (upper.startsWith('UPDATE API_KEYS SET LAST_USED_AT = CURRENT_TIMESTAMP WHERE ID = ?')) {
    const row = memoryStore.api_keys.get(params[0]);
    if (row) {
      row.last_used_at = new Date().toISOString();
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE API_KEYS SET IS_ACTIVE = ? WHERE ID = ?')) {
    const isActiveVal = Boolean(params[0]);
    const row = memoryStore.api_keys.get(params[1]);
    if (row) {
      row.is_active = isActiveVal;
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('UPDATE API_KEYS SET IS_ACTIVE = ?, EXPIRES_AT = ?, RATE_LIMIT_PER_MIN = ? WHERE ID = ?')) {
    const row = memoryStore.api_keys.get(params[3]);
    if (row) {
      row.is_active = Boolean(params[0]);
      row.expires_at = params[1] || null;
      row.rate_limit_per_min = Number(params[2] || 60);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  // DELETE api_keys
  if (upper.startsWith('DELETE FROM API_KEYS WHERE ID = ?')) {
    const deleted = memoryStore.api_keys.delete(params[0]);
    return { affectedRows: deleted ? 1 : 0 };
  }

  // TICKET_CONSUMPTIONS (v1.3.0.1 / v1.3.0.2 atomic idempotency table)
  if (upper.startsWith('SELECT') && upper.includes('FROM TICKET_CONSUMPTIONS')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const ticketId = String(params[0] || '').trim().toUpperCase();
    const found = memoryStore.ticket_consumptions.get(ticketId);
    if (!found || !matchesDemoPartition(found, demoFilter)) return [];
    return [{ ...found }];
  }

  if (upper.startsWith('INSERT') && upper.includes('INTO TICKET_CONSUMPTIONS')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'ticket_consumptions',
      params,
      {
        ticket_id: '',
        source: 'WEBHOOK',
        system_name: null,
        technician_name: null,
        activity_ids_json: null,
        response_json: null,
        is_demo: 0,
        created_at: new Date().toISOString()
      },
      { numericCols: ['is_demo'] }
    );
    const ticketId = String((matchedCols ? row.ticket_id : params[0]) || '').trim();
    const key = ticketId.toUpperCase();
    const isIgnore = upper.startsWith('INSERT IGNORE');
    if (memoryStore.ticket_consumptions.has(key)) {
      if (isIgnore) {
        return { affectedRows: 0 };
      }
      const dupErr = new Error(`Duplicate entry '${ticketId}' for key 'PRIMARY'`) as Error & {
        code?: string;
        errno?: number;
      };
      dupErr.code = 'ER_DUP_ENTRY';
      dupErr.errno = 1062;
      throw dupErr;
    }
    memoryStore.ticket_consumptions.set(
      key,
      matchedCols
        ? { ...row, ticket_id: ticketId }
        : {
            ticket_id: ticketId,
            source: params[1] || 'WEBHOOK',
            system_name: params[2] || null,
            technician_name: params[3] || null,
            activity_ids_json: params[4] || null,
            response_json: params[5],
            is_demo: 0,
            created_at: new Date().toISOString()
          }
    );
    return { affectedRows: 1 };
  }

  // TICKET_IDEMPOTENCY
  if (upper.startsWith('SELECT') && upper.includes('FROM TICKET_IDEMPOTENCY')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const actionType = String(params[0] || '').toUpperCase();
    const ticketId = String(params[1] || '').trim().toUpperCase();
    const key = `${actionType}::${ticketId}`;
    const found = memoryStore.ticket_idempotency.get(key);
    if (!found || !matchesDemoPartition(found, demoFilter)) return [];
    return [{ ...found }];
  }

  if (upper.startsWith('INSERT INTO TICKET_IDEMPOTENCY')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'ticket_idempotency',
      params,
      {
        id: '',
        action_type: '',
        ticket_id: '',
        system_name: null,
        api_key_id: null,
        activity_ids_json: null,
        response_json: null,
        is_demo: 0,
        created_at: new Date().toISOString()
      },
      { numericCols: ['is_demo'] }
    );
    const actionType = String((matchedCols ? row.action_type : params[1]) || '').toUpperCase();
    const ticketId = String((matchedCols ? row.ticket_id : params[2]) || '').trim();
    const key = `${actionType}::${ticketId.toUpperCase()}`;
    if (!memoryStore.ticket_idempotency.has(key)) {
      memoryStore.ticket_idempotency.set(
        key,
        matchedCols
          ? { ...row, action_type: actionType, ticket_id: ticketId }
          : {
              id: params[0],
              action_type: actionType,
              ticket_id: ticketId,
              system_name: params[3] || null,
              api_key_id: params[4] || null,
              activity_ids_json: params[5] || null,
              response_json: params[6],
              is_demo: 0,
              created_at: new Date().toISOString()
            }
      );
    }
    return { affectedRows: 1 };
  }

  // TICKET_INTEGRATION_LOGS
  if (upper.startsWith('INSERT INTO TICKET_INTEGRATION_LOGS')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'ticket_integration_logs',
      params,
      {
        id: '',
        event_type: '',
        source: 'WEBHOOK',
        http_status: 200,
        ticket_id: null,
        ticket_title: null,
        system_name: null,
        technician_name: null,
        api_key_id: null,
        api_key_name: null,
        actor_name: null,
        activity_id: null,
        items_json: null,
        message: '',
        is_demo: 0,
        request_id: null,
        level: 'INFO',
        method: null,
        path: null,
        query_json: null,
        client_info: null,
        duration_ms: null,
        data_source: 'memory',
        empty_reason: null,
        debug_json: null,
        error_stack: null,
        created_at: new Date().toISOString()
      },
      { numericCols: ['http_status', 'is_demo', 'duration_ms'] }
    );
    const entry = matchedCols
      ? row
      : {
          id: params[0],
          event_type: params[1],
          source: params[2] || 'WEBHOOK',
          http_status: Number(params[3] || 200),
          ticket_id: params[4] || null,
          ticket_title: params[5] || null,
          system_name: params[6] || null,
          technician_name: params[7] || null,
          api_key_id: params[8] || null,
          api_key_name: params[9] || null,
          actor_name: params[10] || null,
          activity_id: params[11] || null,
          items_json: params[12] || null,
          message: params[13] || '',
          is_demo: params.length >= 15 ? (params[14] ? 1 : 0) : 0,
          request_id: params[15] || null,
          level: params[16] || 'INFO',
          method: params[17] || null,
          path: params[18] || null,
          query_json: params[19] || null,
          client_info: params[20] || null,
          duration_ms: params[21] !== undefined && params[21] !== null ? Number(params[21]) : null,
          data_source: params[22] || 'memory',
          empty_reason: params[23] || null,
          debug_json: params[24] || null,
          error_stack: params[25] || null,
          created_at: new Date().toISOString()
        };
    memoryStore.ticket_integration_logs.unshift(entry);
    if (memoryStore.ticket_integration_logs.length > 10000) {
      memoryStore.ticket_integration_logs.length = 10000;
    }
    return { affectedRows: 1 };
  }

  if (upper.startsWith('DELETE FROM TICKET_INTEGRATION_LOGS')) {
    if (upper.includes('CREATED_AT < ?')) {
      const cutoffMs = new Date(String(params[0] || '')).getTime();
      if (Number.isFinite(cutoffMs)) {
        const before = memoryStore.ticket_integration_logs.length;
        memoryStore.ticket_integration_logs = memoryStore.ticket_integration_logs.filter(
          l => new Date(l.created_at).getTime() >= cutoffMs
        );
        return { affectedRows: before - memoryStore.ticket_integration_logs.length };
      }
    }
    return { affectedRows: 0 };
  }

  if (upper.startsWith('SELECT') && upper.includes('FROM TICKET_INTEGRATION_LOGS')) {
    const demoFilter = getDemoPartitionFilter(upper);
    let list = memoryStore.ticket_integration_logs.filter(l => matchesDemoPartition(l, demoFilter));
    let pIdx = 0;

    if (upper.includes('SOURCE = ?')) {
      const targetSource = String(params[pIdx++] || '');
      list = list.filter(l => l.source === targetSource);
    }
    if (upper.includes('EVENT_TYPE = ?')) {
      const targetEvent = String(params[pIdx++] || '');
      list = list.filter(l => l.event_type === targetEvent);
    }
    if (upper.includes("COALESCE(LEVEL, 'INFO') = ?") || upper.includes('LEVEL = ?')) {
      const targetLevel = String(params[pIdx++] || '').toUpperCase();
      list = list.filter(l => String(l.level || 'INFO').toUpperCase() === targetLevel);
    }
    if (upper.includes("LOWER(COALESCE(PATH, '')) LIKE ?")) {
      const targetPath = String(params[pIdx++] || '').replace(/%/g, '').toLowerCase();
      if (targetPath) {
        list = list.filter(l => String(l.path || '').toLowerCase().includes(targetPath));
      }
    }
    if (upper.includes("LOWER(COALESCE(REQUEST_ID, '')) LIKE ?")) {
      const targetReq = String(params[pIdx++] || '').replace(/%/g, '').toLowerCase();
      if (targetReq) {
        list = list.filter(l => String(l.request_id || '').toLowerCase().includes(targetReq));
      }
    }
    if (upper.includes('CREATED_AT >= ?')) {
      const fromMs = new Date(String(params[pIdx++] || '')).getTime();
      if (Number.isFinite(fromMs)) {
        list = list.filter(l => new Date(l.created_at).getTime() >= fromMs);
      }
    }
    if (upper.includes('CREATED_AT <= ?')) {
      const toMs = new Date(String(params[pIdx++] || '')).getTime();
      if (Number.isFinite(toMs)) {
        list = list.filter(l => new Date(l.created_at).getTime() <= toMs);
      }
    }
    if (upper.includes('HTTP_STATUS < 400')) {
      list = list.filter(l => Number(l.http_status) < 400);
    } else if (upper.includes('HTTP_STATUS >= 400')) {
      list = list.filter(l => Number(l.http_status) >= 400);
    }
    if (upper.includes('LOWER(COALESCE(TICKET_ID,')) {
      const rawLike = String(params[pIdx] || '').replace(/%/g, '').toLowerCase();
      const searchLikeMatches = upper.slice(upper.indexOf('LOWER(COALESCE(TICKET_ID,')).match(/LIKE \?/g);
      pIdx += searchLikeMatches ? searchLikeMatches.length : 1;
      if (rawLike) {
        list = list.filter(l =>
          [
            l.ticket_id,
            l.ticket_title,
            l.system_name,
            l.technician_name,
            l.api_key_name,
            l.actor_name,
            l.activity_id,
            l.message,
            l.items_json,
            l.request_id,
            l.path,
            l.empty_reason
          ]
            .filter(Boolean)
            .some(v => String(v).toLowerCase().includes(rawLike))
        );
      }
    }

    list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    if (upper.includes('COUNT(*) AS TOTAL')) {
      return [{ total: list.length }];
    }

    if (upper.includes('LIMIT ? OFFSET ?')) {
      const limit = Number(params[pIdx++] || 50);
      const offset = Number(params[pIdx++] || 0);
      return list.slice(offset, offset + limit).map(l => ({ ...l }));
    }

    return list.map(l => ({ ...l }));
  }

  // SELECT checklists
  if (upper.startsWith('SELECT') && upper.includes('FROM CHECKLISTS')) {
    const demoFilter = getDemoPartitionFilter(upper);
    if (upper.includes('WHERE ID = ?')) {
      const match = memoryStore.checklists.get(params[0]);
      if (!match || !matchesDemoPartition(match, demoFilter)) return [];
      if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'") && match.inspection_type !== 'BAG_TEMPLATE') {
        return [];
      }
      return [{ ...match }];
    }
    let list = Array.from(memoryStore.checklists.values()).filter(c => matchesDemoPartition(c, demoFilter));
    if (upper.includes("INSPECTION_TYPE != 'BAG_TEMPLATE'")) {
      list = list.filter(c => c.inspection_type !== 'BAG_TEMPLATE');
    } else if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'")) {
      list = list.filter(c => c.inspection_type === 'BAG_TEMPLATE');
    }
    list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return list.map(c => ({ ...c }));
  }

  // SELECT whatsapp_config
  if (upper.startsWith('SELECT') && upper.includes('FROM WHATSAPP_CONFIG')) {
    const cfg = memoryStore.whatsapp_config.get('1') || {
      id: 1,
      gateway_type: 'fonnte',
      api_url: 'https://api.fonnte.com/send',
      api_token: '',
      target_phones: '',
      auto_alert_enabled: true
    };
    return [cfg];
  }

  // SELECT whatsapp_logs
  if (upper.startsWith('SELECT') && upper.includes('FROM WHATSAPP_LOGS')) {
    return Array.from(memoryStore.whatsapp_logs.values()).reverse();
  }

  // Legacy mutation branches removed (all mutations now flow through canonical tables)

  if (upper.startsWith('INSERT INTO API_KEYS')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'api_keys',
      params,
      {
        id: '',
        name: '',
        api_key_hash: '',
        system_name: '',
        allowed_actions: '[]',
        expires_at: null,
        rate_limit_per_min: 60,
        is_active: true,
        is_demo: 0,
        created_at: new Date().toISOString(),
        last_used_at: null
      },
      { numericCols: ['rate_limit_per_min', 'is_demo'], booleanCols: ['is_active'] }
    );
    if (matchedCols) {
      row.allowed_actions = typeof row.allowed_actions === 'string' ? JSON.parse(row.allowed_actions) : row.allowed_actions;
      memoryStore.api_keys.set(row.id, row);
    } else {
      const hasExtended = upper.includes('EXPIRES_AT');
      memoryStore.api_keys.set(params[0], {
        id: params[0],
        name: params[1],
        api_key_hash: params[2],
        system_name: params[3],
        allowed_actions: typeof params[4] === 'string' ? JSON.parse(params[4]) : params[4],
        expires_at: hasExtended ? (params[5] || null) : null,
        rate_limit_per_min: hasExtended ? Number(params[6] || 60) : 60,
        is_active: true,
        is_demo: 0,
        created_at: new Date().toISOString(),
        last_used_at: null
      });
    }
    return { affectedRows: 1 };
  }

  if (upper.startsWith('INSERT INTO CHECKLISTS')) {
    const { row, matchedCols } = parseInsertIntoRow(
      cleanSql,
      'checklists',
      params,
      {
        id: '',
        technician_id: '',
        technician_name: '',
        inspection_type: '',
        vehicle_or_kit_name: '',
        notes: '',
        items_json: '[]',
        is_demo: 0,
        created_at: new Date().toISOString()
      },
      { numericCols: ['is_demo'] }
    );
    if (matchedCols) {
      row.notes = row.notes || '';
      memoryStore.checklists.set(row.id, row);
    } else {
      const isBagStatic = upper.includes("'BAG_TEMPLATE'");
      memoryStore.checklists.set(params[0], {
        id: params[0],
        technician_id: params[1],
        technician_name: params[2],
        inspection_type: isBagStatic ? 'BAG_TEMPLATE' : params[3],
        vehicle_or_kit_name: isBagStatic ? params[3] : params[4],
        notes: (isBagStatic ? params[4] : params[5]) || '',
        items_json: isBagStatic ? params[5] : params[6],
        is_demo: 0,
        created_at: new Date().toISOString()
      });
    }
    return { affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE CHECKLISTS SET')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const id = params[3];
    const row = memoryStore.checklists.get(id);
    if (!row || !matchesDemoPartition(row, demoFilter)) return { affectedRows: 0 };
    if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'") && row.inspection_type !== 'BAG_TEMPLATE') {
      return { affectedRows: 0 };
    }
    row.vehicle_or_kit_name = params[0];
    row.notes = params[1] || '';
    row.items_json = params[2];
    return { affectedRows: 1 };
  }

  if (upper.startsWith('DELETE FROM CHECKLISTS')) {
    const demoFilter = getDemoPartitionFilter(upper);
    const id = params[0];
    const row = memoryStore.checklists.get(id);
    if (!row || !matchesDemoPartition(row, demoFilter)) return { affectedRows: 0 };
    if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'") && row.inspection_type !== 'BAG_TEMPLATE') {
      return { affectedRows: 0 };
    }
    memoryStore.checklists.delete(id);
    return { affectedRows: 1 };
  }

  return undefined;
}
