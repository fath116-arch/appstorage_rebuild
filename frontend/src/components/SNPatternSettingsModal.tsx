/**
 * SN Pattern Settings Modal (FieldOps IT Inventory v1.2.5 UPDATE 2)
 * Manage Serial Number Patterns, Simple Converter (#, A, ?, *), Pattern Tester, and Normalization Rules
 * Restricted to Developer and Admin Roles
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { shakeFormInvalidFields, triggerFieldShake } from '../utils/formValidation';
import { 
  X, 
  Settings, 
  Check, 
  AlertCircle, 
  Sparkles, 
  Trash2, 
  Edit2, 
  CheckCircle2, 
  ShieldAlert,
  RefreshCw,
  Minus,
  Plus,
  SlidersHorizontal
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInventory } from '../context/InventoryContext';
import { isFeatureEnabled } from '../utils/permissions';
import { apiFetch } from '../services/httpClient';
import { getErrorMessage } from '../utils/errorUtils';
import { 
  SNPattern, 
  DEFAULT_SN_PATTERNS, 
  convertSimplePatternToRegex, 
  validatePatternMatch,
  normalizeSNString,
  PatternToken,
  buildPatternTokensFromSample,
  tokensToSimplePattern,
  tokensToRegex,
  tokensRequireAdvancedRegex,
  cycleTokenMode
} from '../utils/snPatternUtils';
import { SNPatternPhotoScanner } from './SNPatternPhotoScanner';
import { AlertBanner } from './common/AlertBanner';
import { Button, IconButton } from './common/Button';
import { Card } from './common/Card';
import { StatusPill } from './common/CardKit';
import { Checkbox } from './common/Checkbox';
import { Input } from './common/FormControls';
import { Modal, ModalBody, ModalFooter } from './common/Modal';
import { Table, THead, TBody, Tr, Th, Td } from './common/Table';

interface SNPatternSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPatternsUpdated?: () => void;
  embedded?: boolean;
}

export const SNPatternSettingsModal: React.FC<SNPatternSettingsModalProps> = ({
  isOpen,
  onClose,
  onPatternsUpdated,
  embedded = false
}) => {
  const { user } = useAuth();
  const { showToast } = useInventory();
  const canManagePatterns = isFeatureEnabled(user, 'sn_patterns');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [patterns, setPatterns] = useState<SNPattern[]>(DEFAULT_SN_PATTERNS);
  const [loading, setLoading] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form states
  const [namaInput, setNamaInput] = useState<string>('');
  const [contohInput, setContohInput] = useState<string>('');
  const [polaSederhanaInput, setPolaSederhanaInput] = useState<string>('');
  const namaInputRef = useRef<HTMLInputElement>(null);
  const polaSimpleRef = useRef<HTMLInputElement>(null);
  const polaRegexRef = useRef<HTMLInputElement>(null);
  const [polaRegexInput, setPolaRegexInput] = useState<string>('');
  const [isAdvancedMode, setIsAdvancedMode] = useState<boolean>(false);
  const [autoUppercase, setAutoUppercase] = useState<boolean>(true);
  const [stripSpaces, setStripSpaces] = useState<boolean>(true);
  const [stripPrefixes, setStripPrefixes] = useState<boolean>(true);

  // Photo/camera scan & interactive tile builder states
  const [selectedRawCandidate, setSelectedRawCandidate] = useState<string | null>(null);
  const [scannerResetSignal, setScannerResetSignal] = useState<number>(0);
  const [patternTokens, setPatternTokens] = useState<PatternToken[]>([]);
  const [fixedPrefixLength, setFixedPrefixLength] = useState<number>(0);
  const [dynamicAlnum, setDynamicAlnum] = useState<boolean>(false);
  const [autoRegexNotice, setAutoRegexNotice] = useState<string | null>(null);

  // Tester state
  const [testInput, setTestInput] = useState<string>('');

  const applyTokensToForm = useCallback((nextTokens: PatternToken[]) => {
    setPatternTokens(nextTokens);
    const simpleStr = tokensToSimplePattern(nextTokens);
    const regexStr = tokensToRegex(nextTokens);
    const needsAdvanced = tokensRequireAdvancedRegex(nextTokens);

    setPolaSederhanaInput(simpleStr);
    setPolaRegexInput(regexStr);
    setIsAdvancedMode(needsAdvanced);
    setAutoRegexNotice(
      needsAdvanced
        ? 'Awalan tetap mengandung huruf atau simbol khusus (#, A, ?, *), sehingga Mode Regex diaktifkan otomatis agar karakter tetap tidak berubah arti.'
        : null
    );
  }, []);

  const rebuildTokensForSample = useCallback(
    (sample: string, prefixLen: number, useAlnum: boolean) => {
      const trimmed = sample.trim();
      if (!trimmed) {
        setPatternTokens([]);
        setAutoRegexNotice(null);
        return;
      }
      const clampedPrefix = Math.max(0, Math.min(trimmed.length, prefixLen));
      setFixedPrefixLength(clampedPrefix);
      const nextTokens = buildPatternTokensFromSample(trimmed, clampedPrefix, useAlnum);
      applyTokensToForm(nextTokens);
    },
    [applyTokensToForm]
  );

  // Memuat pola dari server
  const loadPatterns = async () => {
    try {
      setLoading(true);
      const data = await apiFetch<{ success: boolean; patterns?: SNPattern[] }>('/api/sn-patterns');
      if (data.patterns && Array.isArray(data.patterns) && data.patterns.length > 0) {
        setPatterns(data.patterns);
      }
    } catch {
      // Fallback local defaults
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (embedded || isOpen) {
      loadPatterns();
      resetForm();
    } else {
      setScannerResetSignal((prev) => prev + 1);
    }
  }, [embedded, isOpen]);

  const resetForm = () => {
    setEditingId(null);
    setConfirmDeleteId(null);
    setNamaInput('');
    setContohInput('');
    setPolaSederhanaInput('');
    setPolaRegexInput('');
    setIsAdvancedMode(false);
    setAutoUppercase(true);
    setStripSpaces(true);
    setStripPrefixes(true);
    setTestInput('');
    setSelectedRawCandidate(null);
    setPatternTokens([]);
    setFixedPrefixLength(0);
    setDynamicAlnum(false);
    setAutoRegexNotice(null);
    setScannerResetSignal((prev) => prev + 1);
  };

  if (!embedded && !isOpen) return null;

  // Callback saat pengguna memilih barcode dari foto/kamera
  const handleSelectScannedCandidate = (rawValue: string) => {
    setSelectedRawCandidate(rawValue);
    const normalized = normalizeSNString(rawValue, {
      auto_uppercase: autoUppercase,
      strip_spaces: stripSpaces,
      strip_prefixes: stripPrefixes
    });
    const finalSample = normalized || rawValue.trim();
    setContohInput(finalSample);
    setTestInput(finalSample);
    rebuildTokensForSample(finalSample, 0, dynamicAlnum);

    if (!namaInput.trim()) {
      window.setTimeout(() => {
        namaInputRef.current?.focus();
      }, 60);
    }
  };

  // Update flag normalisasi & terapkan ulang bila ada kandidat hasil pindai
  const handleNormalizationChange = (
    key: 'auto_uppercase' | 'strip_spaces' | 'strip_prefixes',
    checked: boolean
  ) => {
    const nextFlags = {
      auto_uppercase: key === 'auto_uppercase' ? checked : autoUppercase,
      strip_spaces: key === 'strip_spaces' ? checked : stripSpaces,
      strip_prefixes: key === 'strip_prefixes' ? checked : stripPrefixes
    };

    if (key === 'auto_uppercase') setAutoUppercase(checked);
    if (key === 'strip_spaces') setStripSpaces(checked);
    if (key === 'strip_prefixes') setStripPrefixes(checked);

    if (selectedRawCandidate) {
      const normalized = normalizeSNString(selectedRawCandidate, nextFlags);
      const finalSample = normalized || selectedRawCandidate.trim();
      setContohInput(finalSample);
      setTestInput(finalSample);
      rebuildTokensForSample(finalSample, fixedPrefixLength, dynamicAlnum);
    }
  };

  // Generate pola sederhana & ubin interaktif dari contoh SN
  const handleAutoGeneratePattern = () => {
    const trimmed = contohInput.trim();
    if (!trimmed) {
      showToast('Isi contoh nomor seri (SN) terlebih dahulu.', 'warning');
      return;
    }
    rebuildTokensForSample(trimmed, fixedPrefixLength, dynamicAlnum);
    showToast('Pola otomatis & penyusun karakter siap disesuaikan.', 'success');
  };

  const handlePrefixLengthChange = (nextLen: number) => {
    const trimmed = contohInput.trim();
    if (!trimmed) return;
    const clamped = Math.max(0, Math.min(trimmed.length, nextLen));
    rebuildTokensForSample(trimmed, clamped, dynamicAlnum);
  };

  const handleDynamicAlnumToggle = (useAlnum: boolean) => {
    setDynamicAlnum(useAlnum);
    const trimmed = contohInput.trim();
    if (!trimmed || patternTokens.length === 0) return;
    rebuildTokensForSample(trimmed, fixedPrefixLength, useAlnum);
  };

  const handleCycleToken = (index: number) => {
    const nextTokens = patternTokens.map((tok, i) => (i === index ? cycleTokenMode(tok) : tok));
    applyTokensToForm(nextTokens);
  };

  // Switch edit item
  const handleStartEdit = (pat: SNPattern) => {
    setEditingId(pat.id);
    setNamaInput(pat.nama);
    setContohInput(pat.contoh_sn);
    setPolaSederhanaInput(pat.pola_sederhana || '');
    setPolaRegexInput(pat.pola_regex || '');
    setIsAdvancedMode(Boolean(pat.is_advanced));
    setAutoUppercase(pat.auto_uppercase !== false);
    setStripSpaces(pat.strip_spaces !== false);
    setStripPrefixes(pat.strip_prefixes !== false);
    setTestInput(pat.contoh_sn);
    setSelectedRawCandidate(null);
    setPatternTokens([]);
    setFixedPrefixLength(0);
    setDynamicAlnum(false);
    setAutoRegexNotice(null);
    setScannerResetSignal((prev) => prev + 1);
  };

  // Toggle status aktif
  const handleToggleAktif = async (pat: SNPattern) => {
    if (!canManagePatterns) return;
    try {
      await apiFetch(`/api/sn-patterns/${pat.id}`, {
        method: 'PUT',
        body: JSON.stringify({ aktif: !pat.aktif })
      });
      showToast(`Pola "${pat.nama}" ${!pat.aktif ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success');
      loadPatterns();
      if (onPatternsUpdated) onPatternsUpdated();
    } catch {
      showToast('Status pola belum berubah. Coba lagi.', 'error');
    }
  };

  // Simpan Pola
  const handleSubmitPattern = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canManagePatterns) {
      showToast('Anda belum punya izin untuk mengubah pola SN. Hubungi admin.', 'error');
      return;
    }

    if (!namaInput.trim() || !contohInput.trim()) {
      showToast('Isi nama pola dan contoh SN untuk melanjutkan.', 'warning');
      shakeFormInvalidFields(e.currentTarget);
      return;
    }

    const finalRegex = isAdvancedMode
      ? polaRegexInput.trim()
      : convertSimplePatternToRegex(polaSederhanaInput);

    // Validasi Match: Contoh SN harus cocok
    if (!validatePatternMatch(contohInput.trim(), finalRegex)) {
      showToast(`Belum bisa disimpan. Contoh SN "${contohInput}" tidak cocok dengan polanya "${isAdvancedMode ? finalRegex : polaSederhanaInput}".`, 'error');
      triggerFieldShake(isAdvancedMode ? polaRegexRef.current : polaSimpleRef.current, { focus: true, markInvalid: true });
      return;
    }

    try {
      const payload = {
        nama: namaInput.trim(),
        pola_sederhana: polaSederhanaInput.trim(),
        contoh_sn: contohInput.trim(),
        pola_regex: finalRegex,
        is_advanced: isAdvancedMode,
        auto_uppercase: autoUppercase,
        strip_spaces: stripSpaces,
        strip_prefixes: stripPrefixes
      };

      const url = editingId ? `/api/sn-patterns/${editingId}` : '/api/sn-patterns';
      const method = editingId ? 'PUT' : 'POST';

      const data = await apiFetch<{ success: boolean; message?: string }>(url, {
        method,
        body: JSON.stringify(payload)
      });
      showToast(data.message || 'Pola SN berhasil disimpan.', 'success');
      resetForm();
      loadPatterns();
      if (onPatternsUpdated) onPatternsUpdated();
    } catch (err: unknown) {
      showToast(getErrorMessage(err, 'Pola SN belum tersimpan. Coba lagi.'), 'error');
    }
  };

  // Hapus Pola
  const handleDeletePattern = async (id: string, nama: string) => {
    if (!canManagePatterns) return;
    try {
      await apiFetch(`/api/sn-patterns/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      showToast(`Pola "${nama}" berhasil dihapus.`, 'success');
      loadPatterns();
      if (onPatternsUpdated) onPatternsUpdated();
    } catch {
      showToast('Pola belum terhapus. Coba lagi.', 'error');
    }
  };

  // Live test verification calculation
  const currentEvaluatedRegex = isAdvancedMode
    ? polaRegexInput.trim()
    : convertSimplePatternToRegex(polaSederhanaInput);
  const isTestMatching = testInput.trim()
    ? validatePatternMatch(testInput.trim(), currentEvaluatedRegex)
    : false;

  const innerContent = (
    <>
      {/* Modal Header */}
      <div className="px-5 py-4 ui-modal-header border-b flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[0.75rem] ui-header-icon border flex items-center justify-center">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h2 id="sn-pattern-modal-title" className="text-base font-semibold flex items-center gap-2">
              <span>Pengaturan Pola Nomor Seri (SN)</span>
            </h2>
            <p className="text-xs text-header-chip-fg">
              Konfigurasi format sederhana (#, A, ?, *) untuk memilih barcode SN murni dari router atau modem
            </p>
          </div>
        </div>
        {!embedded && (
          <IconButton
            size="sm"
            onClick={onClose}
            aria-label="Tutup"
            className="!text-header-chip-fg [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!text-on-modal-header [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:!bg-header-chip-bg"
          >
            <X className="w-5 h-5" />
          </IconButton>
        )}
      </div>

        {/* Modal Body */}
        <ModalBody className="space-y-5 text-xs">
          {!canManagePatterns && (
            <AlertBanner
              variant="warning"
              role="none"
              icon={<ShieldAlert className="w-4 h-4" />}
            >
              Peran Anda (<strong className="font-semibold">{user?.role}</strong>) hanya dapat membaca daftar pola SN aktif. Perubahan konfigurasi tersedia untuk akun dengan izin kelola Pola SN (Developer atau Admin).
            </AlertBanner>
          )}

          {/* Table List of Existing Patterns */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-fg text-xs flex items-center gap-1.5">
                <span>Daftar Pola SN Aktif ({patterns.length})</span>
              </span>
              <Button
                variant="ghost"
                size="xs"
                loading={loading}
                onClick={loadPatterns}
                leftIcon={<RefreshCw className="w-3 h-3" />}
                className="text-xs"
              >
                Muat Ulang
              </Button>
            </div>

            <Table size="sm" framed className="bg-card">
              <THead className="text-xs font-semibold">
                <Tr hoverable={false}>
                  <Th>Nama Pola</Th>
                  <Th>Format Sederhana</Th>
                  <Th>Contoh SN</Th>
                  <Th align="center">Status</Th>
                  {canManagePatterns && <Th align="right">Aksi</Th>}
                </Tr>
              </THead>
              <TBody className="font-mono text-xs">
                {patterns.map((pat) => (
                  <Tr
                    key={pat.id}
                    selected={editingId === pat.id}
                  >
                    <Td className="font-sans font-semibold text-fg">
                      {pat.nama}
                    </Td>
                    <Td>
                      <code className="text-fg-sub font-semibold bg-inset px-1.5 py-0.5 rounded">
                        {pat.pola_sederhana || 'Custom Regex'}
                      </code>
                    </Td>
                    <Td className="text-fg-sub">
                      {pat.contoh_sn}
                    </Td>
                    <Td align="center">
                      <Button
                        variant={pat.aktif ? 'accent-soft' : 'secondary'}
                        size="xs"
                        onClick={() => handleToggleAktif(pat)}
                        disabled={!canManagePatterns}
                        className="text-xs font-semibold"
                      >
                        {pat.aktif ? 'Aktif' : 'Nonaktif'}
                      </Button>
                    </Td>
                    {canManagePatterns && (
                      <Td align="right" className="font-sans">
                        <div className="flex items-center justify-end gap-1.5">
                          <IconButton
                            size="xs"
                            onClick={() => handleStartEdit(pat)}
                            aria-label="Edit Pola"
                            title="Edit Pola"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </IconButton>
                          {confirmDeleteId === pat.id ? (
                            <div className="flex items-center gap-1">
                              <Button
                                variant="danger"
                                size="xs"
                                onClick={() => handleDeletePattern(pat.id, pat.nama)}
                              >
                                Hapus
                              </Button>
                              <Button
                                variant="secondary"
                                size="xs"
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Batal
                              </Button>
                            </div>
                          ) : (
                            <IconButton
                              variant="danger-soft"
                              size="xs"
                              onClick={() => setConfirmDeleteId(pat.id)}
                              aria-label="Hapus Pola"
                              title="Hapus Pola"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconButton>
                          )}
                        </div>
                      </Td>
                    )}
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>

          {/* Guide Symbol Legend Banner */}
          <div className="p-3 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-1.5">
            <span className="font-semibold text-fg block text-xs">
              Panduan Format Sederhana:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-1.5 bg-inset rounded-[0.25rem] border border-line font-mono">
                <span className="font-semibold text-fg">#</span> = 1 Angka (0-9)
              </div>
              <div className="p-1.5 bg-inset rounded-[0.25rem] border border-line font-mono">
                <span className="font-semibold text-fg">A</span> = 1 Huruf Besar (A-Z)
              </div>
              <div className="p-1.5 bg-inset rounded-[0.25rem] border border-line font-mono">
                <span className="font-semibold text-fg">?</span> = 1 Huruf / Angka
              </div>
              <div className="p-1.5 bg-inset rounded-[0.25rem] border border-line font-mono">
                <span className="font-semibold text-fg">*</span> = Bebas (0+ karakter)
              </div>
            </div>
          </div>

          {/* Form Create / Edit Pattern (Admin/Dev/Warehouse Admin) */}
          {canManagePatterns && (
            <form onSubmit={handleSubmitPattern} className="p-3.5 ui-surface-modal-sub rounded-[var(--radius-inner)] border border-line-subtle space-y-3">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <span className="font-semibold text-fg flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-fg-muted" />
                  <span>{editingId ? 'Edit Pola SN' : 'Tambah Pola SN Baru'}</span>
                </span>
                {editingId && (
                  <Button variant="ghost" size="xs" onClick={resetForm}>
                    Batal Edit
                  </Button>
                )}
              </div>

              {/* Pemindai Foto & Kamera Barcode */}
              <SNPatternPhotoScanner
                normalization={{
                  auto_uppercase: autoUppercase,
                  strip_spaces: stripSpaces,
                  strip_prefixes: stripPrefixes
                }}
                selectedRawValue={selectedRawCandidate}
                resetSignal={scannerResetSignal}
                onSelectCandidate={handleSelectScannedCandidate}
                onClearSelection={() => setSelectedRawCandidate(null)}
                onNotify={(msg, type) => showToast(msg, type)}
              />

              {/* Nama Pola & Contoh SN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Nama Perangkat / Pola <span className="text-danger">*</span>
                  </label>
                  <Input
                    ref={namaInputRef}
                    size="sm"
                    type="text"
                    placeholder="Contoh: TP-Link EN020-F5"
                    value={namaInput}
                    onChange={(e) => setNamaInput(e.target.value)}
                    required
                    className="font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Contoh SN Valid <span className="text-danger">*</span>
                  </label>
                  <div className="flex gap-1.5">
                    <Input
                      size="sm"
                      type="text"
                      placeholder="Contoh: 3213067005147"
                      value={contohInput}
                      onChange={(e) => {
                        const val = e.target.value;
                        setContohInput(val);
                        setTestInput(val);
                        setSelectedRawCandidate(null);
                        if (patternTokens.length > 0 && val.trim().length !== patternTokens.length) {
                          setPatternTokens([]);
                          setAutoRegexNotice(null);
                        }
                      }}
                      required
                      mono
                      className="!w-auto flex-1 min-w-0 font-semibold"
                    />
                    <Button
                      type="button"
                      variant="accent"
                      size="xs"
                      onClick={handleAutoGeneratePattern}
                      leftIcon={<Sparkles className="w-3 h-3" />}
                      title="Buat pola otomatis & buka penyusun karakter dari contoh SN"
                    >
                      Buat Pola
                    </Button>
                  </div>
                </div>
              </div>

              {/* Penyusun Pola Interaktif: Awalan Tetap & Ubin Karakter */}
              {patternTokens.length > 0 && (
                <div className="p-3 bg-card rounded-[var(--radius-inner)] border border-line space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <span className="font-semibold text-fg text-xs flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-accent-text" />
                      <span>Penyusun Pola Interaktif</span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-fg-sub mr-1">Awalan Tetap:</span>
                        <IconButton
                          size="xs"
                          aria-label="Kurangi panjang awalan tetap"
                          disabled={fixedPrefixLength <= 0}
                          onClick={() => handlePrefixLengthChange(fixedPrefixLength - 1)}
                        >
                          <Minus className="w-3 h-3" />
                        </IconButton>
                        <span className="w-7 text-center font-mono text-xs font-semibold text-fg">
                          {fixedPrefixLength}
                        </span>
                        <IconButton
                          size="xs"
                          aria-label="Tambah panjang awalan tetap"
                          disabled={fixedPrefixLength >= patternTokens.length}
                          onClick={() => handlePrefixLengthChange(fixedPrefixLength + 1)}
                        >
                          <Plus className="w-3 h-3" />
                        </IconButton>
                      </div>

                      <div className="flex items-center gap-1">
                        {[0, 4, 8]
                          .filter((n) => n <= patternTokens.length)
                          .map((preset) => (
                            <Button
                              key={preset}
                              type="button"
                              size="xs"
                              variant={fixedPrefixLength === preset ? 'accent-soft' : 'secondary'}
                              onClick={() => handlePrefixLengthChange(preset)}
                            >
                              {preset === 0 ? 'Semua Dinamis' : `${preset} Kar.`}
                            </Button>
                          ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {patternTokens.map((tok, idx) => {
                      const modeLabel =
                        tok.mode === 'fixed'
                          ? 'Tetap'
                          : tok.mode === 'digit'
                          ? '#'
                          : tok.mode === 'upper'
                          ? 'A'
                          : '?';
                      const isFixed = tok.mode === 'fixed';

                      return (
                        <button
                          key={`${idx}-${tok.char}`}
                          type="button"
                          onClick={() => handleCycleToken(idx)}
                          title={`Posisi ${idx + 1} (${tok.char}): ${
                            isFixed
                              ? 'Tetap — klik untuk ubah ke dinamis'
                              : tok.mode === 'digit'
                              ? 'Angka (#) — klik untuk ubah'
                              : tok.mode === 'upper'
                              ? 'Huruf (A) — klik untuk ubah'
                              : 'Huruf/Angka (?) — klik untuk ubah'
                          }`}
                          className={`min-w-[34px] px-1.5 py-1.5 rounded-[0.5rem] border transition-colors flex flex-col items-center justify-center gap-0.5 ${
                            isFixed
                              ? 'bg-accent-soft border-accent text-accent-text'
                              : 'bg-inset border-line text-fg [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated'
                          }`}
                        >
                          <span className="font-mono text-xs font-bold leading-none">
                            {tok.char}
                          </span>
                          <span className="text-[10px] font-medium leading-none opacity-80">
                            {modeLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1 border-t border-line-subtle">
                    <Checkbox
                      size="sm"
                      checked={dynamicAlnum}
                      onChange={(e) => handleDynamicAlnumToggle(e.target.checked)}
                      label="Bagian dinamis bebas huruf/angka (?)"
                      labelClassName="text-xs text-fg-sub"
                    />
                    <span className="text-xs text-fg-muted">
                      Klik ubin karakter untuk beralih antara Tetap, #, A, dan ?.
                    </span>
                  </div>
                </div>
              )}

              {/* Info Otomatis Saat Awalan Mengandung Simbol Khusus */}
              {autoRegexNotice && (
                <AlertBanner variant="info" icon={<AlertCircle className="w-4 h-4" />}>
                  {autoRegexNotice}
                </AlertBanner>
              )}

              {/* Format Sederhana vs Mode Lanjutan Regex */}
              {!isAdvancedMode ? (
                <div>
                  <label className="block font-semibold text-fg-label mb-1">
                    Format Sederhana (#, A, ?, *)
                  </label>
                  <Input
                    ref={polaSimpleRef}
                    size="sm"
                    type="text"
                    placeholder="Contoh: ############# atau AA##-AA##"
                    value={polaSederhanaInput}
                    onChange={(e) => {
                      setPolaSederhanaInput(e.target.value);
                      setPolaRegexInput(convertSimplePatternToRegex(e.target.value));
                      setAutoRegexNotice(null);
                    }}
                    mono
                    className="font-semibold !text-fg"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-fg-label mb-1 flex items-center justify-between">
                    <span>Mode Lanjutan Regex (Maksimal 100 Karakter)</span>
                    <span className="text-xs text-warning font-mono">ReDoS Protected</span>
                  </label>
                  <Input
                    ref={polaRegexRef}
                    size="sm"
                    type="text"
                    maxLength={100}
                    placeholder="Contoh: ^[0-9]{13}$"
                    value={polaRegexInput}
                    onChange={(e) => {
                      setPolaRegexInput(e.target.value);
                      setAutoRegexNotice(null);
                    }}
                    mono
                    className="!border-warning-line font-semibold !text-warning"
                  />
                </div>
              )}

              {/* Toggle Mode Lanjutan */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Checkbox
                  size="sm"
                  checked={isAdvancedMode}
                  onChange={(e) => {
                    setIsAdvancedMode(e.target.checked);
                    if (!e.target.checked) setAutoRegexNotice(null);
                  }}
                  label="Gunakan Mode Lanjutan (Regex Mentah)"
                  labelClassName="text-fg-sub text-xs"
                />

                <div className="text-xs text-fg-muted font-mono break-all">
                  Regex Dihasilkan: <code className="text-fg">{currentEvaluatedRegex}</code>
                </div>
              </div>

              {/* Interactive Pattern Tester */}
              <div className="p-3 bg-elevated rounded-[0.25rem] border border-line space-y-1.5">
                <label className="block font-semibold text-fg-label text-xs">
                  Uji Pola (Ketik SN Lain untuk Tes)
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    size="sm"
                    type="text"
                    placeholder="Masukkan SN contoh uji..."
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    mono
                    className="!w-auto flex-1 min-w-0 !py-1 !px-3"
                  />
                  {testInput.trim() ? (
                    isTestMatching ? (
                      <StatusPill tone="success" bordered className="py-1">
                        <CheckCircle2 className="w-3 h-3" /> Cocok
                      </StatusPill>
                    ) : (
                      <StatusPill tone="danger" bordered className="py-1">
                        <AlertCircle className="w-3 h-3" /> Tidak Cocok
                      </StatusPill>
                    )
                  ) : null}
                </div>
              </div>

              {/* Opsi Normalisasi Barcode */}
              <div>
                <label className="block font-semibold text-fg-label mb-1 text-xs">
                  Opsi Normalisasi Barcode Terbaca
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <Checkbox
                    size="sm"
                    checked={autoUppercase}
                    onChange={(e) => handleNormalizationChange('auto_uppercase', e.target.checked)}
                    label="Huruf Besar Otomatis"
                    labelClassName="text-xs text-fg-label"
                    wrapperClassName="w-full p-2 bg-elevated border border-line rounded-[0.25rem]"
                  />

                  <Checkbox
                    size="sm"
                    checked={stripSpaces}
                    onChange={(e) => handleNormalizationChange('strip_spaces', e.target.checked)}
                    label="Hapus Spasi Barcode"
                    labelClassName="text-xs text-fg-label"
                    wrapperClassName="w-full p-2 bg-elevated border border-line rounded-[0.25rem]"
                  />

                  <Checkbox
                    size="sm"
                    checked={stripPrefixes}
                    onChange={(e) => handleNormalizationChange('strip_prefixes', e.target.checked)}
                    label="Buang Prefix S/N:, SN:"
                    labelClassName="text-xs text-fg-label"
                    wrapperClassName="w-full p-2 bg-elevated border border-line rounded-[0.25rem]"
                  />
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-2 pt-2 border-t border-line">
                <Button variant="secondary" size="sm" onClick={resetForm}>
                  Reset Formulir
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  leftIcon={<Check className="w-3.5 h-3.5" />}
                  className="font-semibold"
                >
                  {editingId ? 'Simpan Perubahan' : 'Tambah Pola Baru'}
                </Button>
              </div>
            </form>
          )}
        </ModalBody>

      {!embedded && (
        <ModalFooter className="!px-5">
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </ModalFooter>
      )}
    </>
  );

  if (embedded) {
    return (
      <Card padding="none" className="w-full overflow-hidden flex flex-col transition-colors">
        {innerContent}
      </Card>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="sn-pattern-modal-title"
    >
      {innerContent}
    </Modal>
  );
};
