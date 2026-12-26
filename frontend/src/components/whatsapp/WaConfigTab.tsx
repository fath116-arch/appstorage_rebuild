/**
 * WhatsApp Config, 4-Slot Recipients & Developer-Only Dual Gateways Tab
 */

import React from 'react';
import { Clock, X, Send, BellRing, ServerCog } from 'lucide-react';
import {
  MAX_WA_RECIPIENT_SLOTS,
  normalizeWaRecipientSlots,
  WaGatewayConfig,
  WaRecipientSlot,
  WhatsAppConfigData
} from '../../services/whatsappService';
import { useToast } from '../../context/ToastContext';
import { Button, IconButton } from '../common/Button';
import { CardInset } from '../common/Card';
import { Checkbox } from '../common/Checkbox';
import { Input, PasswordInput, Select } from '../common/FormControls';
import { Switch } from '../common/Switch';

interface WaConfigTabProps {
  config: WhatsAppConfigData;
  setConfig: React.Dispatch<React.SetStateAction<WhatsAppConfigData>>;
  canEdit: boolean;
  canManageCredentials: boolean; // Developer-only
  loading: boolean;
  testing: boolean;
  testingGateway?: 'gateway1' | 'gateway2' | null;
  testResult: string | null;
  onSaveConfig: (e: React.FormEvent) => Promise<void>;
  onTestConnection: () => Promise<void>;
  onTestGateway?: (gatewayId: 'gateway1' | 'gateway2') => Promise<void>;
  onDispatchAlert: () => Promise<void>;
}

const DEFAULT_GATEWAY_1: WaGatewayConfig = {
  id: 'gateway1',
  name: 'Gateway 1 (Utama)',
  provider: 'fonnte',
  enabled: true,
  apiUrl: 'https://api.fonnte.com/send',
  apiToken: '',
  maskedToken: '',
  phoneFormat: '08',
  webhookAuthMode: 'bearer',
  webhookHeaderName: 'X-API-Key',
};

const DEFAULT_GATEWAY_2: WaGatewayConfig = {
  id: 'gateway2',
  name: 'Gateway 2 (Cadangan)',
  provider: 'fonnte',
  enabled: false,
  apiUrl: 'https://api.fonnte.com/send',
  apiToken: '',
  maskedToken: '',
  phoneFormat: '08',
  webhookAuthMode: 'bearer',
  webhookHeaderName: 'X-API-Key',
};

export const WaConfigTab: React.FC<WaConfigTabProps> = ({
  config,
  setConfig,
  canEdit,
  canManageCredentials,
  loading,
  testing,
  testingGateway = null,
  testResult,
  onSaveConfig,
  onTestConnection,
  onTestGateway,
  onDispatchAlert
}) => {
  const { showToast } = useToast();

  const slots = normalizeWaRecipientSlots(config.recipientSlots, config.recipients);
  const activeSlotCount = slots.filter((s) => s.enabled && s.number.trim().length > 0).length;

  const gateways = {
    gateway1: { ...DEFAULT_GATEWAY_1, ...(config.gateways?.gateway1 || {}) },
    gateway2: { ...DEFAULT_GATEWAY_2, ...(config.gateways?.gateway2 || {}) },
  };
  const gatewayMode: 'failover' | 'parallel' = config.gatewayMode === 'parallel' ? 'parallel' : 'failover';

  const handleGatewayPatch = (gwId: 'gateway1' | 'gateway2', patch: Partial<WaGatewayConfig>) => {
    setConfig((prev) => {
      const currentGw1 = { ...DEFAULT_GATEWAY_1, ...(prev.gateways?.gateway1 || {}) };
      const currentGw2 = { ...DEFAULT_GATEWAY_2, ...(prev.gateways?.gateway2 || {}) };
      return {
        ...prev,
        gateways: {
          gateway1: gwId === 'gateway1' ? { ...currentGw1, ...patch } : currentGw1,
          gateway2: gwId === 'gateway2' ? { ...currentGw2, ...patch } : currentGw2,
        }
      };
    });
  };

  const commitSlots = (nextSlots: WaRecipientSlot[]) => {
    const activeRecipients = nextSlots
      .filter((s) => s.enabled && s.number.trim().length > 0)
      .map((s) => s.number.trim());
    setConfig((prev) => ({
      ...prev,
      recipientSlots: nextSlots,
      recipients: activeRecipients,
    }));
  };

  const handleSlotChange = (index: number, patch: Partial<WaRecipientSlot>) => {
    const updated = slots.map((s, idx) => (idx === index ? { ...s, ...patch } : s));

    if (patch.number !== undefined) {
      const candidate = patch.number.trim();
      if (candidate) {
        const duplicateIdx = updated.findIndex(
          (s, idx) => idx !== index && s.number.trim() === candidate
        );
        if (duplicateIdx !== -1) {
          showToast(`Nomor "${candidate}" sudah dipakai di Slot ${duplicateIdx + 1}. Gunakan nomor lain.`, 'warning');
          return;
        }
        if (!slots[index].number.trim() && patch.enabled === undefined) {
          updated[index] = { ...updated[index], enabled: true };
        }
      } else {
        updated[index] = { ...updated[index], enabled: false };
      }
    }

    commitSlots(updated);
  };

  const handleClearSlot = (index: number) => {
    const updated = slots.map((s, idx) =>
      idx === index ? { ...s, label: '', number: '', enabled: false } : s
    );
    commitSlots(updated);
  };

  return (
    <form onSubmit={onSaveConfig} className="space-y-5">
      {/* Saklar Master & Cooldown Strip */}
      <CardInset padding="sm" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-fg text-sm">
              Status Otomasi WhatsApp Alert
            </h3>
            <p className="text-fg-muted text-xs">
              Saklar utama pengiriman alert stok otomatis &amp; notifikasi pengajuan pembelian barang.
            </p>
          </div>

          <Switch
            checked={config.isEnabled}
            onChange={e => setConfig(prev => ({ ...prev, isEnabled: e.target.checked }))}
            disabled={!canEdit}
            statusText={config.isEnabled ? 'Aktif' : 'Nonaktif'}
            statusTextClassName="font-sans font-semibold text-xs text-fg-label"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-line">
          {/* Cooldown 15 Menit */}
          <div>
            <label className="block font-semibold text-fg-label mb-1">
              Jeda Minimum Antar Alert (Menit) <span className="text-danger">*</span>
            </label>
            <div className="relative">
              <Input
                type="number"
                mono
                min="1"
                max="1440"
                value={config.cooldownMinutes}
                onChange={e => setConfig(prev => ({ ...prev, cooldownMinutes: Math.max(1, parseInt(e.target.value) || 1) }))}
                disabled={!canEdit}
                required
                className="font-semibold pr-9"
              />
              <Clock className="w-4 h-4 text-fg-muted absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
            <span className="text-xs text-fg-muted mt-1 block">
              Default 15 menit (tidak boleh 0). Seluruh alert dalam rentang ini digabung jadi 1 pesan ringkasan.
            </span>
          </div>

          {/* Jam Aktif Pengiriman Opsional */}
          <div>
            <label className="block font-semibold text-fg-label mb-1">
              Jam Aktif Pengiriman (Opsional)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="time"
                mono
                value={config.activeHoursStart || ''}
                onChange={e => setConfig(prev => ({ ...prev, activeHoursStart: e.target.value }))}
                disabled={!canEdit}
              />
              <Input
                type="time"
                mono
                value={config.activeHoursEnd || ''}
                onChange={e => setConfig(prev => ({ ...prev, activeHoursEnd: e.target.value }))}
                disabled={!canEdit}
              />
            </div>
            <span className="text-xs text-fg-muted mt-1 block">
              Kosongkan untuk mengizinkan pengiriman 24 jam penuh.
            </span>
          </div>
        </div>
      </CardInset>

      {/* Tiga Jenis Pesan Otomatis */}
      <CardInset padding="sm" className="space-y-3">
        <h3 className="font-semibold text-fg text-sm">
          Kejadian Alert yang Dikirim (Otomatis dari Data Stok)
        </h3>
        <p className="text-fg-muted text-xs">
          Pesan disusun murni dari data stok tanpa teks bebas. Item berkondisi Rusak tidak dihitung sebagai stok tersedia.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <Checkbox
            size="sm"
            checked={config.alertOnOutOfStock}
            onChange={e => setConfig(prev => ({ ...prev, alertOnOutOfStock: e.target.checked }))}
            disabled={!canEdit}
            label="Stok Habis"
            description="Stok fisik tersedia = 0 unit"
            labelClassName="font-semibold text-fg"
            wrapperClassName="w-full p-2.5 rounded-[0.75rem] border border-line bg-control"
          />

          <Checkbox
            size="sm"
            checked={config.alertOnLowStock}
            onChange={e => setConfig(prev => ({ ...prev, alertOnLowStock: e.target.checked }))}
            disabled={!canEdit}
            label="Stok Menipis"
            description="Stok ≤ ambang batas menipis"
            labelClassName="font-semibold text-fg"
            wrapperClassName="w-full p-2.5 rounded-[0.75rem] border border-line bg-control"
          />

          <Checkbox
            size="sm"
            checked={config.alertOnEarlyWarning}
            onChange={e => setConfig(prev => ({ ...prev, alertOnEarlyWarning: e.target.checked }))}
            disabled={!canEdit}
            label="Peringatan Dini"
            description="Khusus barang di daftar pantauan"
            labelClassName="font-semibold text-fg"
            wrapperClassName="w-full p-2.5 rounded-[0.75rem] border border-line bg-control"
          />
        </div>

        {/* Nilai Ambang Global Bawaan */}
        <div className="grid grid-cols-2 gap-4 pt-3 border-t border-line">
          <div>
            <label className="block font-semibold text-fg-label mb-1">
              Ambang Menipis Global Bawaan
            </label>
            <Input
              type="number"
              mono
              min="1"
              value={config.globalLowStockThreshold}
              onChange={e => setConfig(prev => ({ ...prev, globalLowStockThreshold: Math.max(1, parseInt(e.target.value) || 1) }))}
              disabled={!canEdit}
              className="font-semibold"
            />
            <span className="text-xs text-fg-muted mt-0.5 block">
              Dipakai bila produk &amp; tipe tidak memiliki ambang khusus.
            </span>
          </div>

          <div>
            <label className="block font-semibold text-fg-label mb-1">
              Ambang Peringatan Dini Global Bawaan
            </label>
            <Input
              type="number"
              mono
              min="1"
              value={config.globalEarlyWarningThreshold}
              onChange={e => setConfig(prev => ({ ...prev, globalEarlyWarningThreshold: Math.max(1, parseInt(e.target.value) || 1) }))}
              disabled={!canEdit}
              className="font-semibold"
            />
            <span className="text-xs text-fg-muted mt-0.5 block">
              Dipakai untuk item daftar pantauan yang tidak punya ambang khusus.
            </span>
          </div>
        </div>
      </CardInset>

      {/* 4 Slot Penerima WhatsApp dengan Saklar ON/OFF Individual */}
      <CardInset padding="sm" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-fg text-sm">
              Nomor Penerima WhatsApp (Maksimal {MAX_WA_RECIPIENT_SLOTS} Nomor)
            </h3>
            <p className="text-fg-muted text-xs">
              Mendukung nomor HP (<code>0812...</code>) maupun ID Grup WhatsApp (<code>1203630...@g.us</code>). Hanya slot bersaklar ON yang menerima notifikasi.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-fg-label shrink-0">
            {activeSlotCount} dari {MAX_WA_RECIPIENT_SLOTS} slot aktif
          </span>
        </div>

        <div className="space-y-2.5 pt-1">
          {slots.map((slot, idx) => {
            const hasNumber = slot.number.trim().length > 0;
            const isSlotOn = slot.enabled && hasNumber;
            return (
              <div
                key={slot.slot}
                className={`p-3 rounded-[0.75rem] border transition-colors bg-control flex flex-col sm:flex-row sm:items-center gap-2.5 ${
                  isSlotOn
                    ? 'border-accent'
                    : 'border-line opacity-85'
                }`}
              >
                <div className="flex items-center justify-between sm:w-20 shrink-0">
                  <span className="font-mono text-xs font-semibold text-fg-label">
                    Slot {slot.slot}
                  </span>
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    size="sm"
                    type="text"
                    placeholder={`Label (contoh: Gudang / Purchasing ${slot.slot})`}
                    value={slot.label}
                    onChange={(e) => handleSlotChange(idx, { label: e.target.value })}
                    disabled={!canEdit}
                  />
                  <div className="relative flex items-center">
                    <Input
                      size="sm"
                      mono
                      type="text"
                      placeholder="0812xxxxxxxx atau ID Grup @g.us"
                      value={slot.number}
                      onChange={(e) => handleSlotChange(idx, { number: e.target.value })}
                      disabled={!canEdit}
                      className="pl-2.5 pr-8 tabular-nums"
                    />
                    {canEdit && (hasNumber || slot.label) && (
                      <IconButton
                        variant="ghost"
                        size="xs"
                        onClick={() => handleClearSlot(idx)}
                        title={`Kosongkan Slot ${slot.slot}`}
                        aria-label={`Kosongkan Slot ${slot.slot}`}
                        className="absolute right-1.5 [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-danger"
                      >
                        <X className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </div>
                </div>

                <Switch
                  checked={slot.enabled}
                  onChange={(e) => handleSlotChange(idx, { enabled: e.target.checked })}
                  disabled={!canEdit || !hasNumber}
                  statusText={isSlotOn ? 'ON' : 'OFF'}
                  statusTextClassName="w-8"
                  wrapperClassName="shrink-0 sm:ml-2 justify-end"
                />
              </div>
            );
          })}
        </div>
      </CardInset>

      {/* Developer-Only Dual WhatsApp Gateways (Gateway 1 & Gateway 2 + Mode) */}
      {canManageCredentials && (
        <CardInset padding="sm" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="p-1.5 rounded-[0.25rem] ui-icon-tile border shrink-0 mt-0.5">
                <ServerCog className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-fg text-sm">
                  Dual Gateway Notifikasi WhatsApp (Khusus Developer)
                </h3>
                <p className="text-xs text-fg-muted">
                  Aktifkan Gateway 1 dan/atau Gateway 2 dengan saklar ON/OFF. Token disimpan aman di server dan tidak ditampilkan ke Admin/Teknisi.
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <label className="block text-xs font-semibold text-fg-muted mb-1">
                Mode Pengiriman
              </label>
              <Select
                size="sm"
                value={gatewayMode}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    gatewayMode: e.target.value === 'parallel' ? 'parallel' : 'failover'
                  }))
                }
                className="font-semibold"
              >
                <option value="failover">Failover Otomatis (GW1 -&gt; GW2)</option>
                <option value="parallel">Kirim Paralel (Keduanya Aktif)</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(['gateway1', 'gateway2'] as const).map((gwId, idx) => {
              const gw = gateways[gwId];
              const isTestingThis = testingGateway === gwId;
              return (
                <div
                  key={gwId}
                  className={`p-3 rounded-[0.75rem] border bg-control space-y-3 transition-colors ${
                    gw.enabled
                      ? 'border-accent'
                      : 'border-line opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-line-subtle">
                    <div>
                      <div className="font-semibold text-fg text-xs">
                        Gateway {idx + 1} {idx === 0 ? '(Utama)' : '(Cadangan)'}
                      </div>
                      <div className="text-xs font-mono text-fg-muted">
                        {gw.provider.toUpperCase()}
                      </div>
                    </div>

                    <Switch
                      checked={gw.enabled}
                      onChange={(e) => handleGatewayPatch(gwId, { enabled: e.target.checked })}
                      statusText={gw.enabled ? 'ON' : 'OFF'}
                      statusTextClassName="w-8"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-fg-label mb-1">
                        Nama Gateway
                      </label>
                      <Input
                        size="sm"
                        type="text"
                        value={gw.name}
                        onChange={(e) => handleGatewayPatch(gwId, { name: e.target.value })}
                        placeholder={`Gateway ${idx + 1}`}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-fg-label mb-1">
                        Provider
                      </label>
                      <Select
                        size="sm"
                        value={gw.provider}
                        onChange={(e) =>
                          handleGatewayPatch(gwId, {
                            provider: e.target.value as 'fonnte' | 'wablas' | 'webhook'
                          })
                        }
                      >
                        <option value="fonnte">Fonnte</option>
                        <option value="wablas">Wablas</option>
                        <option value="webhook">Webhook JSON</option>
                      </Select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-fg-label mb-1">
                      Endpoint URL Gateway {idx + 1}
                    </label>
                    <Input
                      size="sm"
                      mono
                      type="url"
                      value={gw.apiUrl}
                      onChange={(e) => handleGatewayPatch(gwId, { apiUrl: e.target.value })}
                      placeholder={
                        gw.provider === 'webhook'
                          ? 'https://wa-gateway.domain-anda.com/send'
                          : gw.provider === 'wablas'
                            ? 'https://domain.wablas.com/api/send-message'
                            : 'https://api.fonnte.com/send'
                      }
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-fg-label mb-1">
                      Format Nomor Tujuan
                    </label>
                    <Select
                      size="sm"
                      value={gw.phoneFormat || '08'}
                      onChange={(e) =>
                        handleGatewayPatch(gwId, {
                          phoneFormat: e.target.value as '08' | '62' | '+62'
                        })
                      }
                    >
                      <option value="08">08xxxxxxxx (Lokal Indonesia)</option>
                      <option value="62">62xxxxxxxx (Tanpa tanda +)</option>
                      <option value="+62">+62xxxxxxxx (Internasional dengan +)</option>
                    </Select>
                  </div>

                  {gw.provider === 'webhook' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-semibold text-fg-label mb-1">
                          Format Header Auth
                        </label>
                        <Select
                          size="sm"
                          value={gw.webhookAuthMode || 'bearer'}
                          onChange={(e) =>
                            handleGatewayPatch(gwId, {
                              webhookAuthMode: e.target.value as 'bearer' | 'raw' | 'x-api-key' | 'none'
                            })
                          }
                        >
                          <option value="bearer">Authorization: Bearer</option>
                          <option value="raw">Authorization: Token</option>
                          <option value="x-api-key">Header Kustom / X-API-Key</option>
                          <option value="none">Tanpa Header Auth</option>
                        </Select>
                      </div>
                      {(gw.webhookAuthMode || 'bearer') === 'x-api-key' && (
                        <div>
                          <label className="block font-semibold text-fg-label mb-1">
                            Nama Header
                          </label>
                          <Input
                            size="sm"
                            mono
                            type="text"
                            value={gw.webhookHeaderName || 'X-API-Key'}
                            onChange={(e) => handleGatewayPatch(gwId, { webhookHeaderName: e.target.value })}
                            placeholder="X-API-Key"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {(gw.provider !== 'webhook' || (gw.webhookAuthMode || 'bearer') !== 'none') && (
                    <div>
                      <label className="block font-semibold text-fg-label mb-1">
                        Token / Secret Gateway {idx + 1}
                      </label>
                      <PasswordInput
                        size="sm"
                        mono
                        placeholder={gw.maskedToken || `Masukkan token Gateway ${idx + 1}...`}
                        value={gw.apiToken}
                        onChange={(e) => handleGatewayPatch(gwId, { apiToken: e.target.value })}
                      />
                    </div>
                  )}

                  {gw.provider === 'webhook' && (
                    <div className="rounded-[0.65rem] border border-line-subtle bg-inset p-2.5 text-xs text-fg-muted space-y-1">
                      <div className="font-semibold text-fg-label">
                        Format payload JSON keluar (POST)
                      </div>
                      <div className="font-mono break-words">
                        to, target, phone, message, text, source, typing, typingDurationSeconds, typingWpm
                      </div>
                      <div>
                        Kegagalan dikenali otomatis jika HTTP bukan 2xx atau JSON berisi{' '}
                        <span className="font-mono">status/success/ok: false</span>.
                      </div>
                    </div>
                  )}

                  {onTestGateway && (
                    <div className="pt-1 flex justify-end">
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => onTestGateway(gwId)}
                        disabled={!gw.enabled}
                        loading={isTestingThis}
                        leftIcon={<Send className="w-3 h-3" />}
                        className="py-1.5"
                      >
                        <span>{isTestingThis ? 'Menguji...' : `Uji Gateway ${idx + 1}`}</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardInset>
      )}

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button
              variant="outline"
              size="md"
              onClick={onTestConnection}
              loading={testing}
              leftIcon={<Send className="w-3.5 h-3.5" />}
            >
              <span>{testing ? 'Menguji...' : 'Kirim Pesan Uji'}</span>
            </Button>
          )}

          {canEdit && (
            <Button
              variant="accent-soft"
              size="md"
              onClick={onDispatchAlert}
              disabled={loading}
              leftIcon={<BellRing className="w-3.5 h-3.5" />}
            >
              <span>Kirim Ringkasan Sekarang</span>
            </Button>
          )}

          {testResult && (
            <span className="text-xs font-semibold text-fg-sub">
              {testResult}
            </span>
          )}
        </div>

        {canEdit && (
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={loading}
            className="px-5 font-semibold"
          >
            {loading ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </Button>
        )}
      </div>
    </form>
  );
};

