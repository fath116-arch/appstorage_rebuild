/**
 * Batch Label Printing Modal (FieldOps Inventory v2 - Tahap 7)
 * Presisi Cetak A4: 190 x 89 mm, 2 Tabel 5x3 per Label, SVG QR Tajam, Titik Potong 195 x 94 mm
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Printer, Grid } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { Button } from './common/Button';
import { StatusPill } from './common/CardKit';
import { Checkbox } from './common/Checkbox';
import { EmptyState } from './common/EmptyState';
import { Input, Select } from './common/FormControls';
import { Modal, ModalBody, ModalFooter, ModalHeader } from './common/Modal';
import { Segmented } from './common/Tabs';

interface LabelItem {
  id: string;
  nama: string;
  p: Array<[string, string]>; // [Nama Produk, Kode / Satuan]
}

interface BatchLabelPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultJenisId?: number;
}

export const BatchLabelPrintModal: React.FC<BatchLabelPrintModalProps> = ({
  isOpen,
  onClose,
  defaultJenisId
}) => {
  const [data, setData] = useState<LabelItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [perSheet, setPerSheet] = useState<number>(3); // 1, 2, or 3
  const [startSlot, setStartSlot] = useState<number>(1); // 1, 2, or 3
  const [showDots, setShowDots] = useState<boolean>(true);
  const [baseUrl, setBaseUrl] = useState<string>('https://fieldops.local/katalog/');
  const [loading, setLoading] = useState<boolean>(true);

  // Fetch data dari backend
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setLoading(true);

    fetch('/api/catalog/labels')
      .then(res => res.json())
      .then(resData => {
        if (isMounted && resData.success && Array.isArray(resData.labels)) {
          setData(resData.labels);
          const initialSet = new Set<string>();
          if (defaultJenisId) {
            initialSet.add(`jenis-${defaultJenisId}`);
          } else {
            resData.labels.forEach((it: LabelItem) => initialSet.add(it.id));
          }
          setSelectedIds(initialSet);
        }
      })
      .catch(() => {
        // Fallback default sample data jika MariaDB offline
        const sampleData: LabelItem[] = [
          {
            id: 'adaptor',
            nama: 'Adaptor',
            p: [
              ['Adaptor 12V Standar', '12V / 1A'],
              ['Adaptor 12V Standar', '12V / 2A'],
              ['Adaptor 12V Standar', '12V / 3A / Jack 5.5mm'],
              ['Adaptor 5V', '5V / 2A'],
              ['Adaptor 9V', '9V / 1A'],
              ['Adaptor 24V PoE', '24V / 1A / Injector']
            ]
          },
          {
            id: 'kabel',
            nama: 'Kabel UTP LAN',
            p: [
              ['Kabel UTP LAN', 'Cat6 / 305m'],
              ['Kabel Dropcore', '1 Core / 150m'],
              ['Patchcord UTP', 'Cat6 / 1m']
            ]
          },
          {
            id: 'modem',
            nama: 'ONU FiberHome Dualband',
            p: [
              ['ONU FiberHome Dualband', 'XPON / 4Port'],
              ['Modem EPON', 'EPON / 1Port'],
              ['Router Wi-Fi', 'Dualband AC1200']
            ]
          }
        ];
        if (isMounted) {
          setData(sampleData);
          setSelectedIds(new Set(sampleData.map(d => d.id)));
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, defaultJenisId]);

  // SVG QR Code Generator (Crisp High-Res Vector SVG Data)
  const buildQrSvgData = (text: string): { count: number; pathD: string } | null => {
    try {
      const q = qrcode(0, 'M');
      q.addData(text);
      q.make();
      const count = q.getModuleCount();
      let pathD = '';

      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (q.isDark(r, c)) {
            pathD += `M${c} ${r}h1v1h-1z`;
          }
        }
      }

      return { count, pathD };
    } catch {
      return null;
    }
  };

  // Process label cards & pagination logic
  const ROWS_PER_TABLE = 5;
  const ITEMS_PER_LABEL = ROWS_PER_TABLE * 2; // 10 items max per card

  const labelCards = useMemo(() => {
    const list: Array<{ d: LabelItem; idx: number; totalPages: number; rows: Array<[string, string]>; offset: number }> = [];

    data.filter(d => selectedIds.has(d.id)).forEach(d => {
      const numPages = Math.max(1, Math.ceil(d.p.length / ITEMS_PER_LABEL));
      for (let i = 0; i < numPages; i++) {
        list.push({
          d,
          idx: i,
          totalPages: numPages,
          rows: d.p.slice(i * ITEMS_PER_LABEL, (i + 1) * ITEMS_PER_LABEL),
          offset: i * ITEMS_PER_LABEL
        });
      }
    });

    return list;
  }, [data, selectedIds]);

  // Paginate to A4 sheets
  const pages = useMemo(() => {
    const paginated: Array<Array<{ slot: number; label: typeof labelCards[0] }>> = [];
    let i = 0;
    let isFirstPage = true;

    while (i < labelCards.length) {
      const startIdx = isFirstPage ? startSlot - 1 : 0;
      const capacity = Math.min(3 - startIdx, perSheet);
      const slots: Array<{ slot: number; label: typeof labelCards[0] }> = [];

      for (let k = 0; k < capacity && i < labelCards.length; k++) {
        slots.push({ slot: startIdx + k, label: labelCards[i++] });
      }

      paginated.push(slots);
      isFirstPage = false;
    }

    return paginated;
  }, [labelCards, startSlot, perSheet]);

  if (!isOpen) return null;

  const toggleSelectAll = () => {
    if (selectedIds.size === data.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(data.map(d => d.id)));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      closeOnBackdrop={false}
      closeOnEsc={false}
      labelledBy="batch-label-modal-title"
      className="batch-label-modal-box print-modal-panel !max-w-6xl"
    >
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            overflow: visible !important;
            height: auto !important;
            min-height: 0 !important;
          }
          body > #root > div > *:not(:has(.batch-label-modal-box)),
          header, nav, footer, .no-print {
            display: none !important;
          }
          :is(.fixed.inset-0):has(> .batch-label-modal-box) {
            position: static !important;
            padding: 0 !important;
            margin: 0 !important;
            background: transparent !important;
            backdrop-filter: none !important;
            overflow: visible !important;
            display: block !important;
            width: 210mm !important;
            max-width: 210mm !important;
            height: auto !important;
            max-height: none !important;
            border: none !important;
            box-shadow: none !important;
            inset: auto !important;
          }
          .batch-label-modal-box {
            position: static !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: transparent !important;
            width: 210mm !important;
            max-width: 210mm !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            display: block !important;
            transform: none !important;
            animation: none !important;
          }
          .batch-label-content-body {
            display: block !important;
            padding: 0 !important;
            margin: 0 !important;
            border: none !important;
            overflow: visible !important;
            width: 210mm !important;
            max-height: none !important;
            height: auto !important;
          }
          .batch-label-preview-container {
            display: block !important;
            padding: 0 !important;
            margin: 0 !important;
            background: transparent !important;
            min-height: 0 !important;
            overflow: visible !important;
            width: 210mm !important;
          }
          .print-area {
            display: block !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 210mm !important;
          }
          .print-sheet {
            width: 210mm !important;
            height: 296mm !important; /* Sisakan 1mm agar tidak meluap ke halaman kedua */
            box-sizing: border-box !important;
            overflow: hidden !important;
            position: relative !important;
            background: #fff !important;
            color: #111 !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            transform: none !important;
            break-after: page !important;
            page-break-after: page !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .print-sheet:last-child {
            break-after: auto !important;
            page-break-after: auto !important;
          }
          .label-slot-empty {
            position: absolute !important;
            left: 10mm !important;
            width: 190mm !important;
            height: 89mm !important;
            box-sizing: border-box !important;
            visibility: hidden !important;
            pointer-events: none !important;
          }
        }
      `}</style>

      {/* Header Modal */}
      <ModalHeader onClose={onClose} closeAriaLabel="Tutup" className="no-print !p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[var(--radius-inner)] bg-emerald-700 text-white flex items-center justify-center font-semibold ui-shadow-1 shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="batch-label-modal-title" className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white font-display">
                  Cetak Label Batch A4 Presisi
                </h2>
                <StatusPill tone="emerald" size="xs" mono bordered>
                  190 × 89 mm
                </StatusPill>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
                Layout 2 tabel 5×3 per label, SVG QR tajam, &amp; titik potong celah 195 × 94 mm.
              </p>
            </div>
          </div>

          <Button
            variant="emerald"
            onClick={handlePrint}
            disabled={pages.length === 0}
            leftIcon={<Printer className="w-4 h-4" />}
            className="no-print shrink-0"
          >
            Cetak Sekarang (Ctrl+P)
          </Button>
        </div>
      </ModalHeader>

      {/* Content Body */}
      <ModalBody className="batch-label-content-body !p-0 grid grid-cols-1 lg:grid-cols-12 gap-0">
        {/* Controls Sidebar (no-print) */}
        <div className="no-print lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-[var(--color-border-subtle)] bg-[var(--color-surface-inset)] space-y-5 text-xs lg:overflow-y-auto">
          {/* Catalog Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 dark:text-slate-200 text-xs">
                Pilih Katalog Barang
              </span>
              <Button variant="link" size="xs" onClick={toggleSelectAll} className="no-print">
                {selectedIds.size === data.length ? 'Kosongkan' : 'Pilih Semua'}
              </Button>
            </div>

            {loading ? (
              <div className="p-4 text-center text-slate-500 dark:text-slate-300">Memuat katalog...</div>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {data.map(item => {
                  const isChecked = selectedIds.has(item.id);
                  return (
                    <Checkbox
                      key={item.id}
                      size="sm"
                      checked={isChecked}
                      onChange={() => {
                        const next = new Set(selectedIds);
                        if (isChecked) next.delete(item.id);
                        else next.add(item.id);
                        setSelectedIds(next);
                      }}
                      label={
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="truncate">{item.nama}</span>
                          <StatusPill tone="slate" size="xs" mono bordered className="!font-normal shrink-0">
                            {item.p.length} produk
                          </StatusPill>
                        </div>
                      }
                      labelClassName="flex-1 min-w-0"
                      wrapperClassName={`w-full p-2.5 rounded-[var(--radius-inner)] border transition-colors ${
                        isChecked
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500/40 text-emerald-800 dark:text-emerald-300 font-semibold'
                          : 'ui-surface-modal-sub text-slate-700 dark:text-slate-300 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-slate-100 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-[var(--color-surface-hover)]'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Labels per sheet */}
          <div className="space-y-2">
            <span className="block font-semibold text-slate-700 dark:text-slate-200 text-xs">
              Jumlah Label per Lembar A4
            </span>
            <Segmented<'1' | '2' | '3'>
              fullWidth
              surface="inset"
              size="sm"
              value={String(perSheet) as '1' | '2' | '3'}
              onChange={(val) => setPerSheet(Number(val))}
              ariaLabel="Jumlah Label per Lembar A4"
              items={[
                { value: '1', label: '1 Label' },
                { value: '2', label: '2 Label' },
                { value: '3', label: '3 Label' },
              ]}
            />
          </div>

          {/* Starting slot */}
          <div className="space-y-1.5">
            <label htmlFor="batch-start-slot" className="block font-semibold text-slate-700 dark:text-slate-200 text-xs">
              Mulai Dari Slot A4
            </label>
            <Select
              id="batch-start-slot"
              value={startSlot}
              onChange={e => setStartSlot(Number(e.target.value))}
              className="font-medium"
            >
              <option value={1}>Slot 1 (Atas)</option>
              <option value={2}>Slot 2 (Tengah)</option>
              <option value={3}>Slot 3 (Bawah)</option>
            </Select>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              Gunakan untuk mencetak ulang di kertas A4 stiker yang sudah terpakai sebagian.
            </p>
          </div>

          {/* Cut lines toggle */}
          <Checkbox
            size="md"
            checked={showDots}
            onChange={e => setShowDots(e.target.checked)}
            label="Tampilkan Titik Potong Celah"
            labelClassName="font-medium text-slate-800 dark:text-slate-200 text-xs"
            wrapperClassName="w-full flex-row-reverse justify-between p-3 rounded-[var(--radius-inner)] border ui-surface-modal-sub"
          />

          {/* QR Base URL */}
          <div className="space-y-1.5">
            <label htmlFor="batch-qr-base-url" className="block font-semibold text-slate-700 dark:text-slate-200 text-xs">
              URL Alamat QR Code
            </label>
            <Input
              id="batch-qr-base-url"
              type="text"
              value={baseUrl}
              onChange={e => setBaseUrl(e.target.value)}
              mono
            />
          </div>

          {/* Summary */}
          <div className="p-3.5 rounded-[var(--radius-inner)] border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 space-y-1">
            <div className="font-semibold flex items-center justify-between">
              <span>Total Label Dihasilkan:</span>
              <span className="font-mono text-sm">{labelCards.length} Kartu</span>
            </div>
            <div className="text-xs text-emerald-700 dark:text-emerald-300/90 flex items-center justify-between">
              <span>Total Lembar Kertas A4:</span>
              <span className="font-mono text-sm font-semibold">{pages.length} Lembar</span>
            </div>
          </div>
        </div>

        {/* Print Preview Area */}
        <div className="batch-label-preview-container lg:col-span-8 p-4 bg-slate-100 dark:bg-[var(--color-bg-page)] flex flex-col items-center justify-start overflow-auto min-h-[420px] sm:min-h-[500px]">
          {pages.length === 0 ? (
            <EmptyState
              size="md"
              className="my-auto p-8"
              icon={<Grid className="w-12 h-12" />}
              description={<span className="text-sm font-medium">Pilih minimal 1 katalog di panel sebelah kiri untuk melihat pratinjau cetak.</span>}
            />
          ) : (
              <div className="print-area space-y-6 print:space-y-0 w-full flex flex-col items-center">
                {pages.map((slList, pageIdx) => {
                  const filledMap = new Map(slList.map(item => [item.slot, item.label]));

                  return (
                    <div
                      key={pageIdx}
                      className="print-sheet pw relative bg-white shadow-2xl border border-slate-300 rounded-sm overflow-hidden shrink-0 print:border-none print:shadow-none"
                      style={{
                        width: '210mm',
                        height: '296mm',
                        transform: 'scale(0.85)',
                        transformOrigin: 'top center',
                        color: '#111'
                      }}
                    >
                      <div className="page relative w-[210mm] h-[296mm] bg-white text-slate-900 box-border overflow-hidden">
                        {[0, 1, 2].map(slot => {
                          const label = filledMap.get(slot);
                          if (!label) {
                            return (
                              <div
                                key={`empty-${slot}`}
                                className="label-slot-empty absolute left-[10mm] w-[190mm] h-[89mm] invisible pointer-events-none"
                                style={{ top: `${10 + 94 * slot}mm` }}
                              />
                            );
                          }

                          const topMm = 10 + 94 * slot;
                          const labelTitle = `${label.d.nama.toUpperCase()}${label.totalPages > 1 ? ` (${label.idx + 1}/${label.totalPages})` : ''}`;
                          const titleFontSize = label.d.nama.length <= 16 ? '22pt' : label.d.nama.length <= 24 ? '17pt' : '13pt';

                          const renderTable = (startRow: number) => {
                            const cells: React.ReactNode[] = [
                              <div key="h1" className="c h font-black bg-slate-200 border-r border-b border-slate-700 text-[6.5pt] flex items-center justify-center">NO</div>,
                              <div key="h2" className="c h font-black bg-slate-200 border-r border-b border-slate-700 text-[6.5pt] flex items-center justify-center">NAMA PRODUK</div>,
                              <div key="h3" className="c h font-black bg-slate-200 border-b border-slate-700 text-[6.5pt] flex items-center justify-center">KODE / SATUAN</div>
                            ];

                            for (let r = startRow; r < startRow + ROWS_PER_TABLE; r++) {
                              const pair = label.rows[r];
                              cells.push(
                                <div key={`n-${r}`} className="c n border-r border-b border-slate-400 text-[7.5pt] flex items-center justify-center">{pair ? label.offset + r + 1 : ''}</div>,
                                <div key={`p-${r}`} className="c border-r border-b border-slate-400 text-[7.5pt] px-1 flex items-center truncate">{pair ? pair[0] : ''}</div>,
                                <div key={`t-${r}`} className="c border-b border-slate-400 text-[7.5pt] px-1 flex items-center truncate">{pair ? pair[1] : ''}</div>
                              );
                            }

                            return (
                              <div className="tb grid grid-cols-[7mm_1fr_1fr] grid-rows-[6mm_repeat(5,1fr)] border border-slate-900 rounded-lg overflow-hidden min-h-0 min-w-0">
                                {cells}
                              </div>
                            );
                          };

                          const qrData = buildQrSvgData(`${baseUrl}${label.d.id}`);

                          return (
                            <div
                              key={slot}
                              className="label absolute left-[10mm] w-[190mm] h-[89mm] border-[0.5mm] border-slate-900 rounded-[6mm] p-[3.5mm_4mm] flex flex-col gap-[2.5mm] bg-white text-slate-900"
                              style={{ top: `${topMm}mm` }}
                            >
                              {/* Label Header */}
                              <div className="lh flex items-center gap-[3mm] h-[19mm] shrink-0">
                                <img 
                                  src="/logo.png" 
                                  alt="FieldOps IT Logo" 
                                  className="w-[11mm] h-[11mm] object-contain shrink-0" 
                                  style={{ width: '11mm', height: '11mm', objectFit: 'contain' }} 
                                />
                                <div className="brand flex flex-col justify-center h-[14mm] pr-[3mm] border-r-[0.4mm] border-slate-900 shrink-0">
                                  <b className="text-[15pt] font-extrabold leading-none">
                                    Field<i className="not-italic text-emerald-600">Ops</i>
                                  </b>
                                  <small className="text-[4.6pt] tracking-widest mt-1 font-semibold text-slate-700">
                                    INVENTORY MANAGEMENT SYSTEM
                                  </small>
                                </div>
                                <div className="ttl flex-1 min-w-0">
                                  <h3 className="m-0 font-extrabold leading-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontSize: titleFontSize }}>
                                    {labelTitle}
                                  </h3>
                                  <small className="block text-[5.4pt] tracking-widest mt-1 font-semibold text-slate-700">
                                    DATA BARANG • LEBIH TERTIB • LEBIH MUDAH
                                  </small>
                                </div>
                                <div className="ico w-[16mm] h-[16mm] bg-emerald-600 rounded-[3.5mm] grid place-items-center shrink-0">
                                  <svg
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="#fff"
                                    strokeWidth={1.8}
                                    strokeLinejoin="round"
                                    strokeLinecap="round"
                                    style={{ width: '9.5mm' }}
                                    aria-hidden="true"
                                  >
                                    <path d="M12 2.500 20.500 7v10L12 21.500 3.500 17V7z" />
                                    <path d="M3.500 7 12 11.500 20.500 7M12 11.500v10" />
                                  </svg>
                                </div>
                              </div>

                              {/* Label Body (2 Tables + QR Code) */}
                              <div className="lb flex-1 min-h-0 grid grid-cols-[1fr_44mm] gap-[3mm]">
                                <div className="tbs grid grid-cols-2 gap-[2mm] min-h-0 min-w-0">
                                  {renderTable(0)}
                                  {renderTable(5)}
                                </div>
                                <div className="qr border-l-[0.5mm] border-slate-900 pl-[3mm] flex flex-col items-center justify-center">
                                  <div className="qb w-[31mm] h-[31mm] p-[2mm] border-[0.6mm] border-emerald-600 rounded-[3mm]">
                                    {qrData ? (
                                      <svg
                                        viewBox={`0 0 ${qrData.count} ${qrData.count}`}
                                        shapeRendering="crispEdges"
                                        className="w-full h-full block"
                                        role="img"
                                        aria-label={`QR Code ${label.d.nama}`}
                                      >
                                        <path d={qrData.pathD} fill="#000" />
                                      </svg>
                                    ) : (
                                      <svg viewBox="0 0 10 10" className="w-full h-full block" aria-hidden="true">
                                        <text x="5" y="6" textAnchor="middle" fontSize="3">
                                          QR
                                        </text>
                                      </svg>
                                    )}
                                  </div>
                                  <span className="text-[6pt] font-extrabold text-center mt-2 leading-tight text-slate-900">
                                    SCAN UNTUK<br />LIHAT DETAIL
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* Cut line dots */}
                        {showDots && (() => {
                          const seen = new Set<string>();
                          const dotElements: React.ReactNode[] = [];
                          slList.forEach(({ slot }) => {
                            const topMm = 7.5 + 94 * slot;
                            const coords: Array<[number, number]> = [
                              [7.5, topMm],
                              [202.5, topMm],
                              [7.5, topMm + 94],
                              [202.5, topMm + 94]
                            ];
                            coords.forEach(([x, y]) => {
                              const key = `${x},${y}`;
                              if (!seen.has(key)) {
                                seen.add(key);
                                dotElements.push(
                                  <i
                                    key={key}
                                    className="dot absolute w-[1mm] h-[1mm] rounded-full bg-slate-900 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                                    style={{ left: `${x}mm`, top: `${y}mm` }}
                                  />
                                );
                              }
                            });
                          });
                          return dotElements;
                        })()}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      </ModalBody>

      {/* Footer */}
      <ModalFooter className="no-print !justify-between text-xs text-slate-500 dark:text-slate-300">
        <span>Skala Cetak: 100% (A4 Portrait) · Celah antar titik potong: 195 × 94 mm</span>
        <Button variant="secondary" onClick={onClose} className="no-print">
          Tutup
        </Button>
      </ModalFooter>
    </Modal>
  );
};
