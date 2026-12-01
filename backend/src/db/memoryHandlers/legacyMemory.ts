/**
 * Memory Query Handler: Operational Auxiliary & Migration Read Fallbacks
 * (api_keys, checklists, whatsapp_config, whatsapp_logs, plus startup consolidation readbacks)
 */

import crypto from 'crypto';
import { memoryStore } from '../memoryStore';
import { hasNoDemoFilter, isNotDemoRow } from './memoryUtils';

function safeSha256HexEquals(stored: unknown, targetHex: string): boolean {
  const a = String(stored || '').trim().toLowerCase();
  const b = String(targetHex || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

export function handleLegacyMemoryQuery(_cleanSql: string, upper: string, params: any[]): any {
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
    const filterNoDemo = hasNoDemoFilter(upper);
    if (upper.includes('WHERE API_KEY_HASH = ?')) {
      const requireActive = upper.includes('IS_ACTIVE = TRUE') || upper.includes('IS_ACTIVE = 1');
      const targetHash = String(params[0] || '');
      const match = Array.from(memoryStore.api_keys.values()).find(
        k => safeSha256HexEquals(k.api_key_hash, targetHash) && (!requireActive || Boolean(k.is_active)) && (!filterNoDemo || isNotDemoRow(k))
      );
      return match ? [{ ...match }] : [];
    }
    if (upper.includes('WHERE ID = ?')) {
      const match = memoryStore.api_keys.get(params[0]);
      return match ? [{ ...match }] : [];
    }
    const selectAll = upper.startsWith('SELECT *');
    const list = Array.from(memoryStore.api_keys.values())
      .filter(k => !filterNoDemo || isNotDemoRow(k))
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
    const ticketId = String(params[0] || '').trim().toUpperCase();
    const found = memoryStore.ticket_consumptions.get(ticketId);
    return found ? [{ ...found }] : [];
  }

  if (upper.startsWith('INSERT') && upper.includes('INTO TICKET_CONSUMPTIONS')) {
    const ticketId = String(params[0] || '').trim();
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
    memoryStore.ticket_consumptions.set(key, {
      ticket_id: ticketId,
      source: params[1] || 'WEBHOOK',
      system_name: params[2] || null,
      technician_name: params[3] || null,
      activity_ids_json: params[4] || null,
      response_json: params[5],
      is_demo: 0,
      created_at: new Date().toISOString()
    });
    return { affectedRows: 1 };
  }

  // TICKET_IDEMPOTENCY
  if (upper.startsWith('SELECT') && upper.includes('FROM TICKET_IDEMPOTENCY')) {
    const actionType = String(params[0] || '').toUpperCase();
    const ticketId = String(params[1] || '').trim().toUpperCase();
    const key = `${actionType}::${ticketId}`;
    const found = memoryStore.ticket_idempotency.get(key);
    return found ? [{ ...found }] : [];
  }

  if (upper.startsWith('INSERT INTO TICKET_IDEMPOTENCY')) {
    const actionType = String(params[1] || '').toUpperCase();
    const ticketId = String(params[2] || '').trim();
    const key = `${actionType}::${ticketId.toUpperCase()}`;
    if (!memoryStore.ticket_idempotency.has(key)) {
      memoryStore.ticket_idempotency.set(key, {
        id: params[0],
        action_type: actionType,
        ticket_id: ticketId,
        system_name: params[3] || null,
        api_key_id: params[4] || null,
        activity_ids_json: params[5] || null,
        response_json: params[6],
        is_demo: 0,
        created_at: new Date().toISOString()
      });
    }
    return { affectedRows: 1 };
  }

  // TICKET_INTEGRATION_LOGS
  if (upper.startsWith('INSERT INTO TICKET_INTEGRATION_LOGS')) {
    const entry = {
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
      created_at: new Date().toISOString()
    };
    memoryStore.ticket_integration_logs.unshift(entry);
    if (memoryStore.ticket_integration_logs.length > 5000) {
      memoryStore.ticket_integration_logs.length = 5000;
    }
    return { affectedRows: 1 };
  }

  if (upper.startsWith('SELECT') && upper.includes('FROM TICKET_INTEGRATION_LOGS')) {
    const filterNoDemo = hasNoDemoFilter(upper);
    let list = filterNoDemo
      ? memoryStore.ticket_integration_logs.filter(isNotDemoRow)
      : [...memoryStore.ticket_integration_logs];
    let pIdx = 0;

    if (upper.includes('SOURCE = ?')) {
      const targetSource = String(params[pIdx++] || '');
      list = list.filter(l => l.source === targetSource);
    }
    if (upper.includes('EVENT_TYPE = ?')) {
      const targetEvent = String(params[pIdx++] || '');
      list = list.filter(l => l.event_type === targetEvent);
    }
    if (upper.includes('HTTP_STATUS < 400')) {
      list = list.filter(l => Number(l.http_status) < 400);
    } else if (upper.includes('HTTP_STATUS >= 400')) {
      list = list.filter(l => Number(l.http_status) >= 400);
    }
    if (upper.includes('LIKE ?')) {
      const rawLike = String(params[pIdx] || '').replace(/%/g, '').toLowerCase();
      // consume matching LIKE placeholders
      const likeMatches = upper.match(/LIKE \?/g);
      pIdx += likeMatches ? likeMatches.length : 1;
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
            l.items_json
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
    if (upper.includes('WHERE ID = ?')) {
      const match = memoryStore.checklists.get(params[0]);
      if (!match) return [];
      if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'") && match.inspection_type !== 'BAG_TEMPLATE') {
        return [];
      }
      return [match];
    }
    let list = Array.from(memoryStore.checklists.values());
    if (upper.includes("INSPECTION_TYPE != 'BAG_TEMPLATE'")) {
      list = list.filter(c => c.inspection_type !== 'BAG_TEMPLATE');
    } else if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'")) {
      list = list.filter(c => c.inspection_type === 'BAG_TEMPLATE');
    }
    list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return list;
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
    return { affectedRows: 1 };
  }

  if (upper.startsWith('INSERT INTO CHECKLISTS')) {
    const isBagStatic = upper.includes("'BAG_TEMPLATE'");
    memoryStore.checklists.set(params[0], {
      id: params[0],
      technician_id: params[1],
      technician_name: params[2],
      inspection_type: isBagStatic ? 'BAG_TEMPLATE' : params[3],
      vehicle_or_kit_name: isBagStatic ? params[3] : params[4],
      notes: (isBagStatic ? params[4] : params[5]) || '',
      items_json: isBagStatic ? params[5] : params[6],
      created_at: new Date().toISOString()
    });
    return { affectedRows: 1 };
  }

  if (upper.startsWith('UPDATE CHECKLISTS SET')) {
    const id = params[3];
    const row = memoryStore.checklists.get(id);
    if (!row) return { affectedRows: 0 };
    if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'") && row.inspection_type !== 'BAG_TEMPLATE') {
      return { affectedRows: 0 };
    }
    row.vehicle_or_kit_name = params[0];
    row.notes = params[1] || '';
    row.items_json = params[2];
    return { affectedRows: 1 };
  }

  if (upper.startsWith('DELETE FROM CHECKLISTS')) {
    const id = params[0];
    const row = memoryStore.checklists.get(id);
    if (!row) return { affectedRows: 0 };
    if (upper.includes("INSPECTION_TYPE = 'BAG_TEMPLATE'") && row.inspection_type !== 'BAG_TEMPLATE') {
      return { affectedRows: 0 };
    }
    memoryStore.checklists.delete(id);
    return { affectedRows: 1 };
  }

  return undefined;
}
