/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { PAGE_REVEAL_DELAY_S, PAGE_TRANSITION_MS } from '../../utils/pageTransition';

interface RevealContextValue {
  insideReveal: boolean;
  visible: boolean;
}

const RevealContext = createContext<RevealContextValue>({
  insideReveal: false,
  visible: true,
});

/**
 * Status visibilitas dari pembungkus `Reveal` terdekat.
 * Di luar `Reveal`, `insideReveal` bernilai `false` dan `visible` selalu `true`
 * sehingga komponen lain (seperti `CountUp` & `SegmentBar`) tidak berubah perilaku.
 */
export function useRevealState(): RevealContextValue {
  return useContext(RevealContext);
}

export interface RevealProps {
  children: ReactNode;
  className?: string;
  /**
   * Proporsi tinggi elemen yang harus masuk viewport sebelum animasi berjalan (0–1).
   * Turunkan nilainya (mis. 0.08–0.1) untuk kartu yang tinggi di layar sempit.
   */
  amount?: number;
}

function isPageRevealActive(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute('data-page-reveal');
}

/**
 * Animasi kartu muncul halus saat di-scroll ke dalam layar (sekali saja).
 * Jangan dipakai untuk baris tabel, daftar panjang, atau pembungkus modal `position: fixed`.
 */
export function Reveal({ children, className, amount = 0.2 }: RevealProps) {
  const reduce = useReducedMotion();
  const [entered, setEntered] = useState<boolean>(false);
  const [waitingPageReveal, setWaitingPageReveal] = useState<boolean>(() => isPageRevealActive());

  useEffect(() => {
    if (!waitingPageReveal) return;
    const timer = window.setTimeout(() => {
      setWaitingPageReveal(false);
    }, PAGE_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [waitingPageReveal]);

  const isVisible = Boolean(reduce) || entered;
  const delay = !reduce && waitingPageReveal ? PAGE_REVEAL_DELAY_S : 0;

  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.35, ease: 'easeOut', delay }}
      onViewportEnter={() => setEntered(true)}
    >
      <RevealContext.Provider value={{ insideReveal: true, visible: isVisible }}>
        {children}
      </RevealContext.Provider>
    </motion.div>
  );
}
