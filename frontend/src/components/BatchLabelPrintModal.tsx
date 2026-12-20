/**
 * Batch Label Printing Modal (FieldOps Inventory v2 - Tahap 7)
 * Presisi Cetak A4: 190 x 89 mm, 2 Tabel 5x3 per Label, SVG QR Tajam, Titik Potong 195 x 94 mm
 * Fixed: Isolasi Portal @media print, tinggi halaman 296mm, reset transform/margin @page
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, CheckSquare, Square, Grid } from 'lucide-react';
import qrcode from 'qrcode-generator';

interface LabelItem {
  id: string;
  nama: string;
  p: Array<[string, string]>; // [Nama Produk, Nama Tipe]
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
  const [previewScale, setPreviewScale] = useState<number>(0.85);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  // Aktifkan mode isolasi cetak label pada body selama modal terbuka
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('label-print-active');
    return () => {
      document.body.classList.remove('label-print-active');
    };
  }, [isOpen]);

  // Hitung skala preview agar pas di container tanpa overflow/celah berlebih
  useEffect(() => {
    if (!isOpen) return;
    const updateScale = () => {
      const el = previewContainerRef.current;
      if (!el) return;
      const availWidth = Math.max(280, el.clientWidth - 32);
      // 210mm at 96dpi ≈ 793.7px
      const fitScale = Math.min(0.85, availWidth / 793.7);
      setPreviewScale(Number(fitScale.toFixed(3)));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [isOpen]);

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

  // SVG QR Code Generator (Crisp High-Res Vector SVG)
  const generateQrSvg = (text: string) => {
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

      return `
        <svg viewBox="0 0 ${count} ${count}" shape-rendering="crispEdges" style="width:100%;height:100%;display:block">
          <path d="${pathD}" fill="#000" />
        </svg>
      `;
    } catch {
      return `<svg viewBox="0 0 10 10"><text x="5" y="6" text-anchor="middle" font-size="3">QR</text></svg>`;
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

  // Paginate to A4 sheets: jumlahLembar = Math.ceil(jumlahLabel / perSheet) when startSlot = 1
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

  // Pre-generate QR SVG per catalog id
  const qrCache = useMemo(() => {
    const map = new Map<string, string>();
    labelCards.forEach(c => {
      if (!map.has(c.d.id)) {
        map.set(c.d.id, generateQrSvg(`${baseUrl}${c.d.id}`));
      }
    });
    return map;
  }, [labelCards, baseUrl]);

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

  const cubeSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" style="width:9.5mm"><path d="M12 2.500 20.500 7v10L12 21.500 3.500 17V7z"/><path d="M3.500 7 12 11.500 20.500 7M12 11.500v10"/></svg>`;

  // Render satu lembar A4 (dipakai identik untuk Preview Layar dan Portal Cetak)
  const renderSheetInner = (slList: Array<{ slot: number; label: typeof labelCards[0] }>) => {
    // Deduplikasi titik potong agar titik tengah antar slot tidak bertumpuk
    const dotPoints: Array<{ x: number; y: number; key: string }> = [];
    if (showDots) {
      const seenDots = new Set<string>();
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
          if (!seenDots.has(key)) {
            seenDots.add(key);
            dotPoints.push({ x, y, key });
          }
        });
      });
    }

    return (
      <div className="page relative w-full h-full bg-white text-slate-900" style={{ width: '210mm', height: '296mm', boxSizing: 'border-box', overflow: 'hidden', position: 'relative' }}>
        {slList.map(({ slot, label }) => {
          const topMm = 10 + 94 * slot;
          const labelTitle = `${label.d.nama.toUpperCase()}${label.totalPages > 1 ? ` (${label.idx + 1}/${label.totalPages})` : ''}`;
          const titleFontSize = label.d.nama.length <= 16 ? '22pt' : label.d.nama.length <= 24 ? '17pt' : '13pt';

          const renderTable = (startRow: number) => {
            const cells: React.ReactNode[] = [
              <div key="h1" className="c h font-black bg-slate-200 border-r border-b border-slate-700 text-[6.5pt] flex items-center justify-center">NO</div>,
              <div key="h2" className="c h font-black bg-slate-200 border-r border-b border-slate-700 text-[6.5pt] flex items-center justify-center">NAMA PRODUK</div>,
              <div key="h3" className="c h font-black bg-slate-200 border-b border-slate-700 text-[6.5pt] flex items-center justify-center">TIPE</div>
            ];

            for (let r = startRow; r < startRow + ROWS_PER_TABLE; r++) {
              const pair = label.rows[r];
              const isLastRow = r === startRow + ROWS_PER_TABLE - 1;
              const rowBorderClass = isLastRow ? '' : 'border-b border-slate-400';
              cells.push(
                <div key={`n-${r}`} className={`c n border-r ${rowBorderClass} border-slate-400 text-[7.5pt] flex items-center justify-center min-w-0`}>{pair ? label.offset + r + 1 : ''}</div>,
                <div key={`p-${r}`} className={`c border-r ${rowBorderClass} border-slate-400 text-[7.5pt] px-1 flex items-center min-w-0 overflow-hidden whitespace-nowrap text-ellipsis`}><span className="truncate w-full">{pair ? pair[0] : ''}</span></div>,
                <div key={`t-${r}`} className={`c ${rowBorderClass} border-slate-400 text-[7.5pt] px-1 flex items-center min-w-0 overflow-hidden whitespace-nowrap text-ellipsis`}><span className="truncate w-full">{pair ? pair[1] : ''}</span></div>
              );
            }

            return (
              <div className="tb grid grid-cols-[7mm_1fr_1fr] grid-rows-[6mm_repeat(5,1fr)] border border-slate-900 rounded-lg overflow-hidden min-h-0 min-w-0">
                {cells}
              </div>
            );
          };

          const qrSvgContent = qrCache.get(label.d.id) || '';

          return (
            <div
              key={slot}
              className="label absolute left-[10mm] w-[190mm] h-[89mm] border-[0.5mm] border-slate-900 rounded-[6mm] p-[3.5mm_4mm] flex flex-col gap-[2.5mm] bg-white text-slate-900"
              style={{ top: `${topMm}mm`, width: '190mm', height: '89mm', boxSizing: 'border-box' }}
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
                  <h2 className="m-0 font-extrabold leading-tight whitespace-nowrap overflow-hidden text-ellipsis" style={{ fontSize: titleFontSize }}>
                    {labelTitle}
                  </h2>
                  <small className="block text-[5.4pt] tracking-widest mt-1 font-semibold text-slate-700">
                    DATA BARANG • LEBIH TERTIB • LEBIH MUDAH
                  </small>
                </div>
                <div className="ico w-[16mm] h-[16mm] bg-emerald-600 rounded-[3.5mm] grid place-items-center shrink-0" dangerouslySetInnerHTML={{ __html: cubeSvg }} />
              </div>

              {/* Label Body (2 Tables + QR Code) */}
              <div className="lb flex-1 min-h-0 grid grid-cols-[1fr_44mm] gap-[3mm]">
                <div className="tbs grid grid-cols-2 gap-[2mm] min-h-0 min-w-0">
                  {renderTable(0)}
                  {renderTable(5)}
                </div>
                <div className="qr border-l-[0.5mm] border-slate-900 pl-[3mm] flex flex-col items-center justify-center">
                  <div className="qb w-[31mm] h-[31mm] p-[2mm] border-[0.6mm] border-emerald-600 rounded-[3mm]" style={{ boxSizing: 'border-box' }}>
                    <div dangerouslySetInnerHTML={{ __html: qrSvgContent }} className="w-full h-full" />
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
        {dotPoints.map((pt) => (
          <i
            key={pt.key}
            className="dot absolute w-[1mm] h-[1mm] rounded-full bg-slate-900 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${pt.x}mm`, top: `${pt.y}mm` }}
          />
        ))}
      </div>
    );
  };

  return (
    <>
      {/* Override @page & Isolasi Portal Cetak khusus untuk Batch Label A4 */}
      <style>{`
        @page {
          size: A4 portrait;
          margin: 0;
        }
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 210mm !important;
            height: auto !important;
            background: #ffffff !important;
          }
          body.label-print-active > *:not(.label-print-portal) {
            display: none !important;
          }
          .no-print {
            display: none !important;
          }
          .label-print-portal {
            display: block !important;
            position: static !important;
            width: 210mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          .print-sheet {
            width: 210mm !important;
            height: 296mm !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            position: relative !important;
            background: #ffffff !important;
            transform: none !important;
            break-after: page;
            page-break-after: always;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .print-sheet:last-child {
            break-after: auto !important;
            page-break-after: auto !important;
          }
        }
      `}</style>

      {/* Modal UI (no-print: sepenuhnya tersembunyi saat print karena menggunakan portal) */}
      <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
        <div className="relative w-full max-w-6xl max-h-[92vh] flex flex-col bg-card border border-line rounded-2xl shadow-2xl overflow-hidden text-fg">
          
          {/* Header Modal */}
          <div className="no-print flex items-center justify-between p-4 border-b border-slate-800 dark:border-line bg-slate-900 dark:bg-inset">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 text-slate-200 dark:bg-elevated dark:border-line dark:text-fg-muted flex items-center justify-center font-bold shadow-md">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-white dark:text-fg font-display">
                    Cetak Label Batch A4 Presisi
                  </h2>
                  <span className="font-mono text-[10px] font-bold text-slate-200 bg-white/10 border border-white/15 dark:text-fg-sub dark:bg-elevated dark:border-line px-2 py-0.5 rounded-full">
                    190 × 89 mm
                  </span>
                </div>
                <p className="text-xs text-slate-300 dark:text-fg-muted mt-0.5">
                  Layout 2 tabel 5×3 per label, SVG QR tajam, &amp; titik potong celah 195 × 94 mm.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handlePrint}
                disabled={pages.length === 0}
                className="px-4 py-2 bg-accent-solid-hover hover:bg-accent-solid disabled:opacity-40 text-on-solid font-bold rounded-xl text-xs flex items-center gap-2 transition-colors shadow-md cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak Sekarang (Ctrl+P)</span>
              </button>
              <button
                onClick={onClose}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 dark:text-fg-muted dark:hover:text-fg dark:hover:bg-hover transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Content Body */}
          <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-0">
            
            {/* Controls Sidebar (no-print) */}
            <div className="no-print lg:col-span-4 p-5 border-r border-line bg-inset space-y-5 text-xs overflow-y-auto">
              
              {/* Catalog Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                    Pilih Katalog Barang
                  </label>
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className="text-accent-text hover:underline text-[11px] font-semibold"
                  >
                    {selectedIds.size === data.length ? 'Kosongkan' : 'Pilih Semua'}
                  </button>
                </div>

                {loading ? (
                  <div className="p-4 text-center text-fg-muted">Memuat katalog...</div>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {data.map(item => {
                      const isChecked = selectedIds.has(item.id);
                      return (
                        <div
                          key={item.id}
                          onClick={() => {
                            const next = new Set(selectedIds);
                            if (isChecked) next.delete(item.id);
                            else next.add(item.id);
                            setSelectedIds(next);
                          }}
                          className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-colors ${
                            isChecked
                              ? 'bg-accent-soft border-accent text-accent-text font-semibold'
                              : 'bg-card dark:bg-elevated border-line text-fg-sub hover:bg-hover'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-accent-text shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-fg-muted shrink-0" />
                            )}
                            <span className="truncate">{item.nama}</span>
                          </div>
                          <span className="font-mono text-[10px] text-fg-muted bg-inset px-2 py-0.5 rounded-full border border-line">
                            {item.p.length} varian
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Labels per sheet */}
              <div className="space-y-2">
                <label className="font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                  Jumlah Label per Lembar A4
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map(num => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPerSheet(num)}
                      className={`py-2 text-center font-bold rounded-xl border transition-all ${
                        perSheet === num
                          ? 'bg-accent-solid-hover border-accent-strong text-on-solid shadow-sm'
                          : 'bg-card dark:bg-elevated border-line text-fg-sub hover:bg-hover'
                      }`}
                    >
                      {num} Label
                    </button>
                  ))}
                </div>
              </div>

              {/* Starting slot */}
              <div className="space-y-1.5">
                <label className="font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                  Mulai Dari Slot A4
                </label>
                <select
                  value={startSlot}
                  onChange={e => setStartSlot(Number(e.target.value))}
                  className="w-full bg-card dark:bg-elevated border border-line text-fg rounded-xl px-3 py-2 font-medium focus:outline-none focus:border-accent"
                >
                  <option value={1}>Slot 1 (Atas)</option>
                  <option value={2}>Slot 2 (Tengah)</option>
                  <option value={3}>Slot 3 (Bawah)</option>
                </select>
                <p className="text-[10px] text-fg-muted">
                  Gunakan untuk mencetak ulang di kertas A4 stiker yang sudah terpakai sebagian.
                </p>
              </div>

              {/* Cut lines toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl border border-line bg-card dark:bg-elevated">
                <span className="font-medium text-fg-sub">Tampilkan Titik Potong Celah</span>
                <input
                  type="checkbox"
                  checked={showDots}
                  onChange={e => setShowDots(e.target.checked)}
                  className="w-4 h-4 accent-accent cursor-pointer"
                />
              </div>

              {/* QR Base URL */}
              <div className="space-y-1.5">
                <label className="font-extrabold text-fg-label uppercase tracking-wider text-[11px]">
                  URL Alamat QR Code
                </label>
                <input
                  type="text"
                  value={baseUrl}
                  onChange={e => setBaseUrl(e.target.value)}
                  className="w-full bg-card dark:bg-elevated border border-line text-fg rounded-xl px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-accent"
                />
              </div>

              {/* Summary */}
              <div className="p-3.5 rounded-xl border border-line bg-card dark:bg-elevated text-fg space-y-1">
                <div className="font-bold flex items-center justify-between">
                  <span>Total Label Dihasilkan:</span>
                  <span className="font-mono text-sm">{labelCards.length} Kartu</span>
                </div>
                <div className="text-[11px] text-fg-sub flex items-center justify-between">
                  <span>Total Lembar Kertas A4:</span>
                  <span className="font-mono text-sm font-bold">{pages.length} Lembar</span>
                </div>
              </div>

            </div>

            {/* Print Preview Area (On-screen Scaled Preview) */}
            <div
              ref={previewContainerRef}
              className="lg:col-span-8 p-4 bg-page flex flex-col items-center justify-start overflow-auto min-h-[500px]"
            >
              {pages.length === 0 ? (
                <div className="my-auto text-center space-y-3 p-8 text-fg-muted">
                  <Grid className="w-12 h-12 mx-auto text-fg-muted" />
                  <p className="text-sm font-medium">Pilih minimal 1 katalog di panel sebelah kiri untuk melihat pratinjau cetak.</p>
                </div>
              ) : (
                <div className="print-area space-y-6 w-full flex flex-col items-center">
                  {pages.map((slList, pageIdx) => (
                    <div
                      key={pageIdx}
                      className="relative shrink-0 overflow-hidden shadow-2xl border border-slate-700/60 bg-white"
                      style={{
                        width: `calc(210mm * ${previewScale})`,
                        height: `calc(296mm * ${previewScale})`
                      }}
                    >
                      <div
                        className="pw relative bg-white"
                        style={{
                          width: '210mm',
                          height: '296mm',
                          transform: `scale(${previewScale})`,
                          transformOrigin: 'top left',
                          color: '#111'
                        }}
                      >
                        {renderSheetInner(slList)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Footer */}
          <div className="no-print px-5 py-3 border-t border-line bg-card flex justify-between items-center text-xs text-fg-muted">
            <span>Skala Cetak: 100% (A4 Portrait) · Celah antar titik potong: 195 × 94 mm</span>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-elevated border border-line text-fg-label font-semibold hover:bg-hover transition-colors"
            >
              Tutup
            </button>
          </div>

        </div>
      </div>

      {/* Dedicated Print Portal directly under document.body (clean A4 output without modal wrappers or background page bleed) */}
      {pages.length > 0 && createPortal(
        <div className="label-print-portal hidden print:block">
          {pages.map((slList, pageIdx) => (
            <div key={pageIdx} className="print-sheet">
              {renderSheetInner(slList)}
            </div>
          ))}
        </div>,
        document.body
      )}
    </>
  );
};
