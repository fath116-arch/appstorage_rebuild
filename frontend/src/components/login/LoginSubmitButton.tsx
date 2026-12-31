/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Loader2 } from 'lucide-react';

export type LoginButtonPhase = 'idle' | 'loading' | 'error' | 'success';

export const LOGIN_ANIM_EASE = [0.65, 0, 0.35, 1] as const;

const SPARKLE_COUNT = 12;
const SPARKLE_DURATION_S = 0.9;
const SPARKLE_REMOVE_MS = 1200; // maks jeda 240ms + durasi 900ms + margin aman

interface SparkleConfig {
  id: number;
  size: number;
  isGold: boolean;
  delayS: number;
  dx0: number;
  dy0: number;
  dx55: number;
  dy55: number;
  dx100: number;
  dy100: number;
}

const ARIA_LABELS: Record<LoginButtonPhase, string> = {
  idle: 'Masuk',
  loading: 'Memproses',
  success: 'Berhasil masuk',
  error: 'Gagal masuk',
};

interface LoginSubmitButtonProps {
  phase: LoginButtonPhase;
  reduceMotion: boolean;
  sparkleRunId: number;
  className?: string;
}

export const LoginSubmitButton: React.FC<LoginSubmitButtonProps> = ({
  phase,
  reduceMotion,
  sparkleRunId,
  className = '',
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [fullWidthPx, setFullWidthPx] = useState<number | null>(null);
  const [showSparkles, setShowSparkles] = useState(false);

  useLayoutEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setFullWidthPx(next);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (phase !== 'success' || reduceMotion || sparkleRunId === 0) {
      setShowSparkles(false);
      return;
    }

    setShowSparkles(true);
    const timer = window.setTimeout(() => {
      setShowSparkles(false);
    }, SPARKLE_REMOVE_MS);

    return () => window.clearTimeout(timer);
  }, [phase, reduceMotion, sparkleRunId]);

  const sparkles = useMemo<SparkleConfig[]>(() => {
    return Array.from({ length: SPARKLE_COUNT }, (_, idx) => {
      const isEven = idx % 2 === 0;
      const angleRad = ((-90 + idx * 30) * Math.PI) / 180;
      const distance = isEven ? 62 : 44;
      const cos = Math.cos(angleRad);
      const sin = Math.sin(angleRad);
      return {
        id: idx,
        size: isEven ? 15 : 9,
        isGold: idx % 3 === 0,
        delayS: isEven ? 0.15 : 0.24,
        dx0: cos * distance * 0.3,
        dy0: sin * distance * 0.3,
        dx55: cos * distance * 0.8,
        dy55: sin * distance * 0.8,
        dx100: cos * distance,
        dy100: sin * distance,
      };
    });
  }, []);

  const isCircle = phase === 'loading' || phase === 'success';
  const targetWidth: number | string = isCircle ? 48 : fullWidthPx ?? '100%';
  const isError = phase === 'error';
  const isBusy = phase !== 'idle';

  const bgClass = isError
    ? 'bg-danger-solid text-on-solid'
    : 'bg-accent-solid text-on-solid [@media(hover:hover)_and_(pointer:fine)]:hover:enabled:bg-accent-solid-hover';

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-12 flex items-center justify-center ${className}`.trim()}
    >
      {/* 12 sparkle metalik diletakkan di wrapper luar (di luar overflow: hidden tombol) */}
      {showSparkles && !reduceMotion && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-visible"
          aria-hidden="true"
        >
          {sparkles.map((sp) => (
            <motion.span
              key={`${sparkleRunId}-${sp.id}`}
              data-tone={sp.isGold ? 'gold' : 'silver'}
              className="login-sparkle-star"
              style={{
                width: sp.size,
                height: sp.size,
                marginLeft: -sp.size / 2,
                marginTop: -sp.size / 2,
              }}
              initial={{
                x: sp.dx0,
                y: sp.dy0,
                scale: 0,
                rotate: 27,
                opacity: 1,
                filter: 'brightness(1)',
              }}
              animate={{
                x: [sp.dx0, sp.dx55, sp.dx100],
                y: [sp.dy0, sp.dy55, sp.dy100],
                scale: [0, 1.2, 0],
                rotate: [27, 72, 90],
                opacity: [1, 1, 0],
                filter: [
                  'brightness(1)',
                  'brightness(1.8)',
                  'brightness(0.9)',
                  'brightness(1.6)',
                  'brightness(1)',
                ],
              }}
              transition={{
                duration: SPARKLE_DURATION_S,
                delay: sp.delayS,
                ease: 'easeOut',
                x: { duration: SPARKLE_DURATION_S, delay: sp.delayS, times: [0, 0.55, 1], ease: 'easeOut' },
                y: { duration: SPARKLE_DURATION_S, delay: sp.delayS, times: [0, 0.55, 1], ease: 'easeOut' },
                scale: { duration: SPARKLE_DURATION_S, delay: sp.delayS, times: [0, 0.55, 1], ease: 'easeOut' },
                rotate: { duration: SPARKLE_DURATION_S, delay: sp.delayS, times: [0, 0.55, 1], ease: 'easeOut' },
                opacity: { duration: SPARKLE_DURATION_S, delay: sp.delayS, times: [0, 0.55, 1], ease: 'easeOut' },
                filter: { duration: SPARKLE_DURATION_S, delay: sp.delayS, ease: 'easeOut' },
              }}
            />
          ))}
        </div>
      )}

      <motion.button
        type="submit"
        aria-label={ARIA_LABELS[phase]}
        aria-busy={phase === 'loading' || undefined}
        aria-disabled={isBusy || undefined}
        disabled={phase === 'loading' || phase === 'success'}
        initial={false}
        animate={{ width: targetWidth }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : { duration: 0.35, ease: LOGIN_ANIM_EASE }
        }
        onClick={(e) => {
          if (isBusy) e.preventDefault();
        }}
        className={`relative h-12 rounded-full overflow-hidden font-semibold text-sm ui-shadow-1 transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-page ${
          isBusy ? 'cursor-default' : 'cursor-pointer enabled:active:shadow-press-solid'
        } ${bgClass}`}
      >
        {/* Layer 1: Label normal */}
        <motion.span
          aria-hidden={phase !== 'idle'}
          initial={false}
          animate={{ opacity: phase === 'idle' ? 1 : 0, scale: phase === 'idle' ? 1 : 0.9 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: LOGIN_ANIM_EASE }}
          className="absolute inset-0 grid place-items-center pointer-events-none whitespace-nowrap"
        >
          <span className="inline-flex items-center gap-2">
            <span>Masuk ke Sistem</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </span>
        </motion.span>

        {/* Layer 2: Spinner 800 ms/putaran (tetap berputar di prefers-reduced-motion) */}
        <motion.span
          aria-hidden={phase !== 'loading'}
          initial={false}
          animate={{ opacity: phase === 'loading' ? 1 : 0, scale: phase === 'loading' ? 1 : 0.7 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: LOGIN_ANIM_EASE }}
          className="absolute inset-0 grid place-items-center pointer-events-none"
        >
          <Loader2 className="w-5 h-5 animate-spin login-spinner-800" />
        </motion.span>

        {/* Layer 3: Centang sukses tergambar */}
        <motion.span
          aria-hidden={phase !== 'success'}
          initial={false}
          animate={{ opacity: phase === 'success' ? 1 : 0, scale: phase === 'success' ? 1 : 0.8 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: LOGIN_ANIM_EASE }}
          className="absolute inset-0 grid place-items-center pointer-events-none"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {phase === 'success' && (
              <motion.path
                key={`check-${sparkleRunId}`}
                d="M5 13l4 4L19 7"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={
                  reduceMotion
                    ? { duration: 0.15, ease: 'easeOut' }
                    : { duration: 0.4, delay: 0.15, ease: LOGIN_ANIM_EASE }
                }
              />
            )}
          </svg>
        </motion.span>

        {/* Layer 4: Teks gagal masuk */}
        <motion.span
          aria-hidden={phase !== 'error'}
          initial={false}
          animate={{ opacity: phase === 'error' ? 1 : 0, scale: phase === 'error' ? 1 : 0.92 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.2, ease: LOGIN_ANIM_EASE }}
          className="absolute inset-0 grid place-items-center pointer-events-none whitespace-nowrap"
        >
          Gagal masuk
        </motion.span>
      </motion.button>
    </div>
  );
};
