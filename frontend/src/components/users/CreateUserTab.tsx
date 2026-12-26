/**
 * Create Server User Tab
 */

import React, { useState } from 'react';
import { api } from '../../services/api';
import { getErrorMessage } from '../../utils/errorUtils';
import { getRoleDisplayLabel } from '../../utils/permissions';
import { shakeFormInvalidFields } from '../../utils/formValidation';
import { normalizeWhatsAppPhone } from '../../utils/phoneUtils';
import { AlertBanner } from '../common/AlertBanner';
import { Button } from '../common/Button';
import { Input, PasswordInput, Select } from '../common/FormControls';

export type CreatableRole = 'developer' | 'admin' | 'technician';

interface CreateUserTabProps {
  isDeveloper: boolean;
  onUserCreated: () => void;
}

export const CreateUserTab: React.FC<CreateUserTabProps> = ({
  isDeveloper,
  onUserCreated
}) => {
  const [newUsername, setNewUsername] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<CreatableRole>('technician');
  const [newPassword, setNewPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormMsg(null);

    if (!newUsername.trim() || !newPassword.trim() || !newPhone.trim()) {
      setFormMsg({ type: 'error', text: 'Username, nomor WhatsApp, dan kata sandi wajib diisi.' });
      shakeFormInvalidFields(e.currentTarget);
      return;
    }

    const normalizedPhone = normalizeWhatsAppPhone(newPhone);
    if (!normalizedPhone) {
      setFormMsg({
        type: 'error',
        text: 'Format nomor WhatsApp belum valid. Gunakan format seperti 081234567890 atau 6281234567890.'
      });
      shakeFormInvalidFields(e.currentTarget);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.createUser({
        username: newUsername.trim(),
        name: newName.trim() || newUsername.trim(),
        email: newEmail.trim() || `${newUsername.trim().toLowerCase()}@fieldops.local`,
        phone: normalizedPhone,
        role: newRole,
        password: newPassword,
        status: 'ACTIVE'
      });

      if (res.success) {
        setFormMsg({
          type: 'success',
          text: `Akun "${newUsername}" (${getRoleDisplayLabel(newRole)}) berhasil dibuat langsung AKTIF.`
        });
        setNewUsername('');
        setNewName('');
        setNewEmail('');
        setNewPhone('');
        setNewPassword('');
        onUserCreated();
      } else {
        setFormMsg({ type: 'error', text: res.message || 'Akun belum bisa dibuat. Coba lagi.' });
      }
    } catch (err: unknown) {
      setFormMsg({ type: 'error', text: getErrorMessage(err, 'Gagal menghubungi server.') });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleCreateUser} className="space-y-4 max-w-lg mx-auto">
      <div>
        <h4 className="font-semibold text-sm text-fg">
          Pembuatan Akun Langsung (Server-Side)
        </h4>
        <p className="text-xs text-fg-muted mt-0.5">
          {isDeveloper
            ? 'Akun baru langsung berstatus AKTIF. Anda dapat membuat akun Developer, Admin, atau Teknisi.'
            : 'Akun baru langsung berstatus AKTIF. Peran Admin hanya dapat membuat akun Admin atau Teknisi.'}
        </p>
      </div>

      {formMsg && (
        <AlertBanner variant={formMsg.type === 'error' ? 'danger' : 'success'}>
          {formMsg.text}
        </AlertBanner>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-fg-label">
          Username *
        </label>
        <Input
          type="text"
          required
          value={newUsername}
          onChange={(e) => setNewUsername(e.target.value)}
          placeholder="Contoh: budi"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-fg-label">
          Nama Lengkap
        </label>
        <Input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Contoh: Budi Santoso"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-fg-label">
          Email
        </label>
        <Input
          type="email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="Contoh: nama@perusahaan.com"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-fg-label">
          Nomor WhatsApp *
        </label>
        <Input
          type="tel"
          inputMode="tel"
          mono
          required
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value)}
          placeholder="Contoh: 081234567890"
        />
        <p className="text-[11px] text-fg-muted">
          Dipakai untuk menerima kode verifikasi 6 digit dan notifikasi keamanan saat reset kata sandi.
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-fg-label">
          Peran Pengguna
        </label>
        <Select
          value={newRole}
          onChange={(e) => setNewRole(e.target.value as CreatableRole)}
        >
          {isDeveloper && (
            <option value="developer">Developer (Sistem Engineering, Atur Fitur Akun &amp; Gateway WA)</option>
          )}
          <option value="admin">Admin (Gudang, Request, Katalog, User Admin/Teknisi, WA Alert &amp; Pola SN)</option>
          <option value="technician">Teknisi Lapangan (Pengambilan Data Barang, Request &amp; Checklist)</option>
        </Select>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-fg-label">
          Kata Sandi *
        </label>
        <PasswordInput
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Masukkan kata sandi"
        />
      </div>

      <Button
        type="submit"
        variant="accent"
        size="lg"
        fullWidth
        loading={isSubmitting}
        className="py-2.5 text-xs"
      >
        {isSubmitting ? 'Menyimpan...' : 'Simpan & Aktifkan Pengguna Sekarang'}
      </Button>
    </form>
  );
};

