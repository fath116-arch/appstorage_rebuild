/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Pembungkus konten halaman: fade + naik tipis saat halaman baru muncul.
 * Pakai `key` berbeda per halaman agar animasi berulang tiap pindah halaman.
 * Dilewati bila pengguna memilih "kurangi gerakan" atau saat halaman datang
 * lewat transisi lingkaran melebar (agar tidak menumpuk).
 */
export const PageEnter: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const reduceMotion = useReducedMotion();
  const revealing =
    typeof document !== 'undefined' && document.documentElement.hasAttribute('data-page-reveal');
  const skip = reduceMotion || revealing;

  return (
    <motion.div
      initial={skip ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
};
