/**
 * Login & Password Reset Screen (Server-Authoritative Authentication)
 * FieldOps IT - Login Terpusat (Pembuatan Akun dari Dalam Web / CLI Server)
 */

import { motion, useReducedMotion } from 'motion/react';
import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Lock, User, ArrowRight, KeyRound, ArrowLeft, ShieldCheck, Send } from 'lucide-react';
import { getErrorMessage } from '../utils/errorUtils';
import { shakeFormInvalidFields, triggerFieldShake } from '../utils/formValidation';
import { AlertBanner } from './common/AlertBanner';
import { Button } from './common/Button';
import { Input, PasswordInput } from './common/FormControls';
import { FormField } from './common/FormField';

interface LoginScreenProps {
  onLoginSuccess?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');

  // Form states
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    otpCode?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const pollTimerRef = useRef<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const otpRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    const confirmEl = confirmPasswordRef.current;
    if (!confirmEl) return;
    if (mode === 'forgot' && confirmPassword.length > 0 && confirmPassword !== password) {
      confirmEl.setCustomValidity('Konfirmasi kata sandi tidak cocok.');
    } else {
      confirmEl.setCustomValidity('');
    }
  }, [mode, password, confirmPassword]);

  const stopOtpPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopOtpPolling();
  }, []);

  const startOtpStatusPolling = (trackingId: string) => {
    stopOtpPolling();
    let attempts = 0;
    const maxAttempts = 22; // ~66 detik (mencakup simulasi ketikan 60-84 KPM)

    pollTimerRef.current = window.setInterval(async () => {
      attempts += 1;
      try {
        const statusRes = await api.getPasswordResetOtpStatus(trackingId);
        if (statusRes.state === 'sent') {
          stopOtpPolling();
          setInfoMsg('');
          setErrorMsg('');
          setSuccessMsg(statusRes.message);
          return;
        }
        if (statusRes.state === 'failed') {
          stopOtpPolling();
          setInfoMsg('');
          setSuccessMsg('');
          setErrorMsg(statusRes.message);
          setOtpCooldown(0);
          return;
        }
        if (statusRes.state === 'queued' && statusRes.message) {
          setInfoMsg(statusRes.message);
        }
      } catch {
        // Biarkan pengecekan berikutnya mencoba lagi
      }

      if (attempts >= maxAttempts) {
        stopOtpPolling();
      }
    }, 3000);
  };

  const handleRequestOtp = async () => {
    stopOtpPolling();
    setInfoMsg('');
    setErrorMsg('');
    setSuccessMsg('');
    clearSessionNotice();

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setFieldErrors((prev) => ({ ...prev, username: 'Masukkan username terlebih dahulu.' }));
      setErrorMsg('Masukkan username Anda terlebih dahulu untuk meminta kode verifikasi.');
      triggerFieldShake(usernameRef.current, { focus: true, markInvalid: true });
      return;
    }

    setFieldErrors((prev) => ({ ...prev, username: undefined }));
    setIsRequestingOtp(true);
    try {
      const result = await api.requestPasswordResetOtp(cleanUsername);
      if (result.success) {
        setInfoMsg(
          result.message ||
            'Permintaan diterima. Jika akun terdaftar dan memiliki nomor WhatsApp aktif, kode verifikasi 6 digit sedang diantrekan ke WhatsApp Anda.'
        );
        setOtpCooldown(60);
        otpRef.current?.focus();
        if (result.trackingId) {
          startOtpStatusPolling(result.trackingId);
        }
      } else {
        setErrorMsg(
          result.message ||
            'Layanan pengiriman WhatsApp sedang mengalami gangguan atau belum dikonfigurasi. Silakan coba lagi.'
        );
      }
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err) || 'Permintaan kode verifikasi belum berhasil. Coba lagi.');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    stopOtpPolling();
    setInfoMsg('');
    setErrorMsg('');
    setSuccessMsg('');
    clearSessionNotice();
    setFieldErrors({});
    setIsLoading(true);

    try {
      if (mode === 'login') {
        const nextErrors: { username?: string; password?: string } = {};
        if (!username.trim()) nextErrors.username = 'Username wajib diisi.';
        if (!password.trim()) nextErrors.password = 'Kata sandi wajib diisi.';
        if (nextErrors.username || nextErrors.password) {
          setFieldErrors(nextErrors);
          setErrorMsg('Username dan kata sandi wajib diisi.');
          shakeFormInvalidFields(formRef.current);
          setIsLoading(false);
          return;
        }
        const result = await login(username.trim(), password);
        if (result.success) {
          onLoginSuccess?.();
        } else {
          setErrorMsg(result.message || 'Username atau kata sandi tidak cocok.');
          triggerFieldShake(usernameRef.current, { markInvalid: true });
          triggerFieldShake(passwordRef.current, { focus: true, markInvalid: true });
        }
      } else {
        const cleanOtp = otpCode.replace(/\D/g, '');
        const nextErrors: {
          username?: string;
          otpCode?: string;
          password?: string;
          confirmPassword?: string;
        } = {};
        if (!username.trim()) nextErrors.username = 'Username wajib diisi.';
        if (!/^\d{6}$/.test(cleanOtp)) nextErrors.otpCode = 'Masukkan 6 digit kode verifikasi.';
        if (!password.trim() || password.trim().length < 6) {
          nextErrors.password = 'Kata sandi baru minimal 6 karakter.';
        }
        if (nextErrors.username || nextErrors.otpCode || nextErrors.password) {
          setFieldErrors(nextErrors);
          setErrorMsg(
            nextErrors.otpCode || nextErrors.password || 'Username, kode verifikasi 6 digit, dan kata sandi baru wajib diisi.'
          );
          shakeFormInvalidFields(formRef.current);
          setIsLoading(false);
          return;
        }
        if (password !== confirmPassword) {
          setFieldErrors({ confirmPassword: 'Konfirmasi kata sandi tidak cocok.' });
          setErrorMsg('Konfirmasi kata sandi tidak cocok.');
          confirmPasswordRef.current?.setCustomValidity('Konfirmasi kata sandi tidak cocok.');
          triggerFieldShake(confirmPasswordRef.current, { focus: true, markInvalid: true });
          setIsLoading(false);
          return;
        }
        const result = await api.resetPassword({
          username: username.trim(),
          otpCode: cleanOtp,
          newPassword: password.trim()
        });

        if (result.success) {
          setSuccessMsg(result.message || 'Kata sandi berhasil diperbarui. Silakan masuk.');
          setPassword('');
          setConfirmPassword('');
          setOtpCode('');
          setOtpCooldown(0);
          setFieldErrors({});
          setTimeout(() => {
            setMode('login');
          }, 2800);
        } else {
          setErrorMsg(result.message || 'Kode verifikasi tidak valid atau sudah kedaluwarsa.');
          triggerFieldShake(otpRef.current, { focus: true, markInvalid: true });
        }
      }
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err) || 'Gagal menghubungi server.');
    } finally {
      setIsLoading(false);
    }
  };

  const reduceMotion = useReducedMotion();

  return (
    <main id="main-content" className="min-h-screen w-full flex items-center justify-center p-4 bg-transparent text-fg transition-colors">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md glass ui-shadow-2 rounded-3xl p-6 space-y-6"
      >
        {/* Header Branding */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full border ui-logo-tile ui-shadow-2 p-3 mb-1 overflow-hidden">
            <img
              src="/logo-128.webp"
              alt="FieldOps IT Icon"
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-fg font-display">
            FieldOps IT
          </h1>
          <p className="text-xs text-fg-muted font-medium">
            Manajemen Inventaris Barang Lapangan
          </p>
        </div>

        {/* Forgot mode banner */}
        {mode === 'forgot' && (
          <AlertBanner
            variant="warning"
            role="none"
            icon={<KeyRound className="w-4 h-4" />}
            action={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                onClick={() => {
                  stopOtpPolling();
                  setMode('login');
                  setInfoMsg('');
                  setErrorMsg('');
                  setSuccessMsg('');
                  setOtpCode('');
                  setOtpCooldown(0);
                  setFieldErrors({});
                }}
              >
                Kembali
              </Button>
            }
          >
            <span className="font-semibold">Pemulihan Kata Sandi via WhatsApp</span>
          </AlertBanner>
        )}

        {/* Session Expired Notice */}
        {sessionNotice && !errorMsg && (
          <AlertBanner variant="warning" className="p-3.5 animate-in fade-in">
            {sessionNotice}
          </AlertBanner>
        )}

        {/* Info / Queued Alert */}
        {infoMsg && !errorMsg && !successMsg && (
          <AlertBanner variant="info" className="p-3.5 animate-in fade-in">
            {infoMsg}
          </AlertBanner>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <AlertBanner variant="danger" className="p-3.5 animate-in fade-in">
            {errorMsg}
          </AlertBanner>
        )}

        {/* Success Alert */}
        {successMsg && (
          <AlertBanner variant="success" className="p-3.5 animate-in fade-in">
            {successMsg}
          </AlertBanner>
        )}

        {/* Form */}
        <form ref={formRef} method="post" onSubmit={handleSubmit} className="space-y-4">
          <FormField
            label="Username"
            required
            error={fieldErrors.username}
          >
            {({ id, ...a11yProps }) => (
              <div className="relative">
                <User className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <Input
                  id={id}
                  ref={usernameRef}
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (fieldErrors.username) setFieldErrors((prev) => ({ ...prev, username: undefined }));
                  }}
                  placeholder="Masukkan username..."
                  className="!pl-10 !pr-4 !py-2.5 !text-base sm:!text-sm transition-all"
                  {...a11yProps}
                />
              </div>
            )}
          </FormField>

          {mode === 'forgot' && (
            <FormField
              label="Kode Verifikasi WhatsApp (6 Digit)"
              required
              error={fieldErrors.otpCode}
              hint="Kode berlaku 5 menit dan dikirim ke nomor WhatsApp yang terdaftar pada akun Anda."
            >
              {({ id, ...a11yProps }) => (
                <div className="flex items-stretch gap-2">
                  <div className="relative flex-1 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <Input
                      id={id}
                      ref={otpRef}
                      name="otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      mono
                      required
                      value={otpCode}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setOtpCode(digitsOnly);
                        if (fieldErrors.otpCode) {
                          setFieldErrors((prev) => ({ ...prev, otpCode: undefined }));
                        }
                      }}
                      placeholder="000000"
                      className="!pl-10 !pr-4 !py-2.5 tracking-[0.25em] !text-base sm:!text-sm transition-all"
                      {...a11yProps}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    loading={isRequestingOtp}
                    disabled={isRequestingOtp || otpCooldown > 0}
                    onClick={handleRequestOtp}
                    leftIcon={!isRequestingOtp ? <Send className="w-3.5 h-3.5" /> : undefined}
                    className="shrink-0 whitespace-nowrap !px-3.5"
                  >
                    {otpCooldown > 0 ? `${otpCooldown} dtk` : 'Kirim Kode'}
                  </Button>
                </div>
              )}
            </FormField>
          )}

          <FormField
            label={mode === 'forgot' ? 'Kata Sandi Baru' : 'Kata Sandi'}
            required
            error={fieldErrors.password}
            rightLabelSlot={
              mode === 'login' ? (
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  onClick={() => {
                    setMode('forgot');
                    setErrorMsg('');
                    setSuccessMsg('');
                    setFieldErrors({});
                  }}
                >
                  Lupa Kata Sandi?
                </Button>
              ) : undefined
            }
          >
            {({ id, ...a11yProps }) => (
              <div className="relative">
                <Lock className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" aria-hidden="true" />
                <PasswordInput
                  id={id}
                  ref={passwordRef}
                  name="password"
                  autoComplete={mode === 'forgot' ? 'new-password' : 'current-password'}
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  placeholder={mode === 'forgot' ? 'Masukkan kata sandi baru...' : 'Masukkan kata sandi...'}
                  className="!pl-10 !py-2.5 !text-base sm:!text-sm transition-all"
                  {...a11yProps}
                />
              </div>
            )}
          </FormField>

          {mode === 'forgot' && (
            <FormField
              label="Konfirmasi Kata Sandi Baru"
              required
              error={fieldErrors.confirmPassword}
            >
              {({ id, ...a11yProps }) => (
                <div className="relative">
                  <Lock className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" aria-hidden="true" />
                  <PasswordInput
                    id={id}
                    ref={confirmPasswordRef}
                    name="confirm-password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                      }
                    }}
                    placeholder="Ulangi kata sandi baru..."
                    className="!pl-10 !py-2.5 !text-base sm:!text-sm transition-all"
                    {...a11yProps}
                  />
                </div>
              )}
            </FormField>
          )}

          <Button
            type="submit"
            variant="accent"
            size="lg"
            fullWidth
            loading={isLoading}
            leftIcon={mode === 'forgot' ? <KeyRound className="w-4 h-4" /> : undefined}
            rightIcon={mode === 'login' ? <ArrowRight className="w-4 h-4" /> : undefined}
            className="mt-3"
          >
            {mode === 'login' ? 'Masuk ke Sistem' : 'Simpan Kata Sandi Baru'}
          </Button>
        </form>

        {/* Footer Security Notice */}
        <div className="border-t border-line/60 pt-4 text-center space-y-1.5">
          <p className="text-xs text-fg-muted">
            Akun dibuat oleh Admin. Hubungi administrator jika Anda belum memiliki akun.
          </p>
          <p className="text-xs text-fg-muted">FieldOps IT</p>
        </div>
      </motion.div>
    </main>
  );
};
