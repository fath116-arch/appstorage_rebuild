/**
 * SN Pattern Settings Modal (FieldOps IT Inventory v1.2.5 UPDATE 2)
 * Manage Serial Number Patterns, Simple Converter (#, A, ?, *), Pattern Tester, and Normalization Rules
 * Restricted to Developer and Admin Roles
 */

import React, { useState, useEffect, useRef } from 'react';
import { shakeFormInvalidFields, triggerFieldShake } from '../utils/formValidation';
import { 
  X, 
  Settings, 
  Plus, 
  Check, 
  AlertCircle, 
  Sparkles, 
  Trash2, 
  Edit2, 
  CheckCircle2, 
  HelpCircle,
  Code,
  ShieldAlert,
  RefreshCw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useInventory } from '../context/InventoryContext';
import { isFeatureEnabled } from '../utils/permissions';
import { apiFetch } from '../services/httpClient';
import { 
  SNPattern, 
  DEFAULT_SN_PATTERNS, 
  convertSimplePatternToRegex, 
  generateSimplePatternFromSample, 
  validatePatternMatch 
} from '../utils/snPatternUtils';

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
  const polaSimpleRef = useRef<HTMLInputElement>(null);
  const polaRegexRef = useRef<HTMLInputElement>(null);
  const [polaRegexInput, setPolaRegexInput] = useState<string>('');
  const [isAdvancedMode, setIsAdvancedMode] = useState<boolean>(false);
  const [autoUppercase, setAutoUppercase] = useState<boolean>(true);
  const [stripSpaces, setStripSpaces] = useState<boolean>(true);
  const [stripPrefixes, setStripPrefixes] = useState<boolean>(true);

  // Tester state
  const [testInput, setTestInput] = useState<string>('');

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
  };

  if (!embedded && !isOpen) return null;

  // Generate pola sederhana dari contoh SN
  const handleAutoGeneratePattern = () => {
    if (!contohInput.trim()) {
      showToast('Isi contoh nomor seri (SN) terlebih dahulu.', 'warning');
      return;
    }
    const gen = generateSimplePatternFromSample(contohInput);
    setPolaSederhanaInput(gen);
    const reg = convertSimplePatternToRegex(gen);
    setPolaRegexInput(reg);
    showToast(`Pola "${gen}" berhasil dibuat dari contoh SN.`, 'success');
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
    } catch (err: any) {
      showToast(err.message || 'Pola SN belum tersimpan. Coba lagi.', 'error');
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
    <div className={embedded
      ? 'glass w-full overflow-hidden flex flex-col transition-colors'
      : 'ui-surface-modal rounded-3xl border border-slate-200 w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col transition-colors'
    }>
      
      {/* Modal Header */}
      <div className="px-5 py-4 bg-slate-900 dark:bg-[#252e3c] text-white border-b border-slate-800 dark:border-slate-600/50 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[0.75rem] bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Settings className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <span>Pengaturan Pola Nomor Seri (SN)</span>
            </h2>
            <p className="text-xs text-slate-300">
              Konfigurasi format sederhana (#, A, ?, *) untuk memilih barcode SN murni dari router atau modem
            </p>
          </div>
        </div>
        {!embedded && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-300 hover:text-white hover:bg-slate-800 dark:hover:bg-[#3a465c] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs flex-1">
          {!canManagePatterns && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/50 rounded-[0.75rem] text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Peran Anda (<strong className="font-semibold">{user?.role}</strong>) hanya dapat membaca daftar pola SN aktif. Perubahan konfigurasi tersedia untuk akun dengan izin kelola Pola SN (Developer atau Admin).
              </span>
            </div>
          )}

          {/* Table List of Existing Patterns */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                <span>Daftar Pola SN Aktif ({patterns.length})</span>
              </span>
              <button
                type="button"
                onClick={loadPatterns}
                className="text-[10px] text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
              </button>
            </div>

            <div className="border border-slate-200 dark:border-slate-600/60 bg-white dark:bg-[#2a3445] rounded-[0.75rem] overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#2c3648] border-b border-slate-200 dark:border-slate-600/50 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    <th className="p-2.5">Nama Pola</th>
                    <th className="p-2.5">Format Sederhana</th>
                    <th className="p-2.5">Contoh SN</th>
                    <th className="p-2.5 text-center">Status</th>
                    {canManagePatterns && <th className="p-2.5 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-600/40 font-mono text-[11px]">
                  {patterns.map((pat) => (
                    <tr 
                      key={pat.id}
                      className={`hover:bg-slate-50 dark:hover:bg-[#3a465c]/60 transition-colors ${
                        editingId === pat.id ? 'bg-emerald-50/60 dark:bg-emerald-950/35' : ''
                      }`}
                    >
                      <td className="p-2.5 font-sans font-bold text-slate-900 dark:text-slate-100">
                        {pat.nama}
                      </td>
                      <td className="p-2.5">
                        <code className="text-emerald-600 dark:text-emerald-400 font-bold bg-slate-100 dark:bg-[#3a465c] px-1.5 py-0.5 rounded">
                          {pat.pola_sederhana || 'Custom Regex'}
                        </code>
                      </td>
                      <td className="p-2.5 text-slate-600 dark:text-slate-300">
                        {pat.contoh_sn}
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleAktif(pat)}
                          disabled={!canManagePatterns}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                            pat.aktif
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60'
                              : 'bg-slate-100 dark:bg-[#3a465c] text-slate-500 dark:text-slate-300 border border-slate-300 dark:border-slate-600/60'
                          }`}
                        >
                          {pat.aktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      {canManagePatterns && (
                        <td className="p-2.5 text-right font-sans">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(pat)}
                              className="p-1 text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 rounded hover:bg-slate-100 dark:hover:bg-[#3a465c] transition-colors"
                              title="Edit Pola"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === pat.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeletePattern(pat.id, pat.nama)}
                                  className="px-2 py-0.5 text-[10px] font-bold bg-rose-600 text-white rounded hover:bg-rose-700"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(pat.id)}
                                className="p-1 text-rose-500 dark:text-rose-400 hover:text-rose-700 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                                title="Hapus Pola"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Guide Symbol Legend Banner */}
          <div className="p-3 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-1.5">
            <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px]">
              Panduan Format Sederhana:
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
              <div className="p-1.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-slate-200 dark:border-slate-600/60 font-mono">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">#</span> = 1 Angka (0-9)
              </div>
              <div className="p-1.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-slate-200 dark:border-slate-600/60 font-mono">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">A</span> = 1 Huruf Besar (A-Z)
              </div>
              <div className="p-1.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-slate-200 dark:border-slate-600/60 font-mono">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">?</span> = 1 Huruf / Angka
              </div>
              <div className="p-1.5 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-slate-200 dark:border-slate-600/60 font-mono">
                <span className="font-bold text-emerald-600 dark:text-emerald-400">*</span> = Bebas (0+ karakter)
              </div>
            </div>
          </div>

          {/* Form Create / Edit Pattern (Admin/Dev/Warehouse Admin) */}
          {canManagePatterns && (
            <form onSubmit={handleSubmitPattern} className="p-3.5 ui-surface-modal-sub rounded-[0.75rem] border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-600/50 pb-2">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
                  <span>{editingId ? 'Edit Pola SN' : 'Tambah Pola SN Baru'}</span>
                </span>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-[10px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Batal Edit
                  </button>
                )}
              </div>

              {/* Nama Pola & Contoh SN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Perangkat / Pola <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: TP-Link EN020-F5"
                    value={namaInput}
                    onChange={(e) => setNamaInput(e.target.value)}
                    required
                    className="w-full py-1.5 px-4 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-xs text-slate-900 dark:text-white font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contoh SN Valid <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder="Contoh: 3213067005147"
                      value={contohInput}
                      onChange={(e) => {
                        setContohInput(e.target.value);
                        setTestInput(e.target.value);
                      }}
                      required
                      className="flex-1 py-1.5 px-4 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-xs font-mono font-bold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAutoGeneratePattern}
                      className="px-2.5 py-1.5 text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-full transition-colors ui-shadow-1 shrink-0 flex items-center gap-1"
                      title="Buat pola otomatis dari contoh SN"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Buat Pola</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Format Sederhana vs Mode Lanjutan Regex */}
              {!isAdvancedMode ? (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Format Sederhana (#, A, ?, *)
                  </label>
                  <input
                    ref={polaSimpleRef}
                    type="text"
                    placeholder="Contoh: ############# atau AA##-AA##"
                    value={polaSederhanaInput}
                    onChange={(e) => {
                      setPolaSederhanaInput(e.target.value);
                      setPolaRegexInput(convertSimplePatternToRegex(e.target.value));
                    }}
                    className="w-full py-1.5 px-4 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-full text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400"
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                    <span>Mode Lanjutan Regex (Maksimal 100 Karakter)</span>
                    <span className="text-[10px] text-amber-500 font-mono">ReDoS Protected</span>
                  </label>
                  <input
                    ref={polaRegexRef}
                    type="text"
                    maxLength={100}
                    placeholder="Contoh: ^[0-9]{13}$"
                    value={polaRegexInput}
                    onChange={(e) => setPolaRegexInput(e.target.value)}
                    className="w-full py-1.5 px-4 bg-white dark:bg-[#2a3445] border border-amber-300 dark:border-amber-600/70 rounded-full text-xs font-mono font-bold text-amber-600 dark:text-amber-400"
                  />
                </div>
              )}

              {/* Toggle Mode Lanjutan */}
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300 text-[11px]">
                  <input
                    type="checkbox"
                    checked={isAdvancedMode}
                    onChange={(e) => setIsAdvancedMode(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span>Gunakan Mode Lanjutan (Regex Mentah)</span>
                </label>

                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  Regex Dihasilkan: <code className="text-slate-700 dark:text-slate-200">{currentEvaluatedRegex}</code>
                </div>
              </div>

              {/* Interactive Pattern Tester */}
              <div className="p-3 bg-white dark:bg-[#2a3445] rounded-[0.25rem] border border-slate-200 dark:border-slate-600/60 space-y-1.5">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 text-[11px]">
                  Uji Pola (Ketik SN Lain untuk Tes)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Masukkan SN contoh uji..."
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    className="flex-1 py-1 px-3 bg-slate-50 dark:bg-[#252e3c] border border-slate-200 dark:border-slate-600/60 rounded-full text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                  {testInput.trim() ? (
                    isTestMatching ? (
                      <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 rounded-full font-bold text-[10px] flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Cocok
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60 rounded-full font-bold text-[10px] flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Tidak Cocok
                      </span>
                    )
                  ) : null}
                </div>
              </div>

              {/* Opsi Normalisasi Barcode */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1 text-[11px]">
                  Opsi Normalisasi Barcode Terbaca
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label className="flex items-center gap-1.5 p-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[0.25rem] cursor-pointer text-[11px] text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={autoUppercase}
                      onChange={(e) => setAutoUppercase(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Huruf Besar Otomatis</span>
                  </label>

                  <label className="flex items-center gap-1.5 p-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[0.25rem] cursor-pointer text-[11px] text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={stripSpaces}
                      onChange={(e) => setStripSpaces(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Hapus Spasi Barcode</span>
                  </label>

                  <label className="flex items-center gap-1.5 p-2 bg-white dark:bg-[#2a3445] border border-slate-200 dark:border-slate-600/60 rounded-[0.25rem] cursor-pointer text-[11px] text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={stripPrefixes}
                      onChange={(e) => setStripPrefixes(e.target.checked)}
                      className="rounded text-emerald-600"
                    />
                    <span>Buang Prefix S/N:, SN:</span>
                  </label>
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-600/50">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-3.5 py-1.5 text-slate-600 dark:text-slate-200 bg-slate-200 dark:bg-[#3a465c] hover:bg-slate-300 dark:hover:bg-[#44526b] rounded-full font-semibold transition-colors"
                >
                  Reset Formulir
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-white bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-500 rounded-full font-bold ui-shadow-1 flex items-center gap-1.5 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingId ? 'Simpan Perubahan' : 'Tambah Pola Baru'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

      {!embedded && (
        <div className="px-5 py-3 bg-slate-100 dark:bg-[#2c3648] border-t border-slate-200 dark:border-slate-600/50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#3a465c] hover:bg-slate-50 dark:hover:bg-[#44526b] rounded-full border border-slate-300 dark:border-slate-600/60 transition-colors"
          >
            Tutup
          </button>
        </div>
      )}
    </div>
  );

  if (embedded) {
    return innerContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 ui-modal-backdrop backdrop-blur-xs">
      {innerContent}
    </div>
  );
};
