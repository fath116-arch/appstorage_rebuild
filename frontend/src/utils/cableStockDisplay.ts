import { Produk, Tipe } from '../services/catalogApi';

export interface ProductCableAggregate {
  hasCable: boolean;
  totalRolls: number;
  totalMeters: number;
  rollUtuh: number;
  rollTerbuka: number;
  rollHabis: number;
  rollLengthLabel: string | null;
  subInfoText: string | null;
}

export function getProductCableAggregate(prod: Produk): ProductCableAggregate {
  const cableTipes = (prod.tipes || []).filter((t) => t.mode_stok === 'roll_meter');
  if (cableTipes.length === 0) {
    return {
      hasCable: false,
      totalRolls: 0,
      totalMeters: 0,
      rollUtuh: 0,
      rollTerbuka: 0,
      rollHabis: 0,
      rollLengthLabel: null,
      subInfoText: null,
    };
  }

  let totalMetersCm = 0;
  let rollUtuh = 0;
  let rollTerbuka = 0;
  let rollHabis = 0;
  const distinctLengths = new Set<number>();

  for (const t of cableTipes) {
    const cs = t.cable_summary;
    if (cs) {
      totalMetersCm += Math.round(Number(cs.total_meter || 0) * 100);
      rollUtuh += Number(cs.roll_utuh || 0);
      rollTerbuka += Number(cs.roll_terbuka || 0);
      rollHabis += Number(cs.roll_habis || 0);
      if (cs.roll_length_default && cs.roll_length_default > 0) {
        distinctLengths.add(Number(cs.roll_length_default));
      }
    } else if (t.roll_length_default && t.roll_length_default > 0) {
      distinctLengths.add(Number(t.roll_length_default));
    }
  }

  const totalMeters = Number((totalMetersCm / 100).toFixed(2));
  const totalRolls = rollUtuh + rollTerbuka;
  const lengths = Array.from(distinctLengths);
  const rollLengthLabel =
    lengths.length === 1
      ? `${lengths[0].toLocaleString('id-ID')} m/roll`
      : lengths.length > 1
      ? `${lengths.map((l) => l.toLocaleString('id-ID')).join('/')} m/roll`
      : null;

  const subInfoText = `${totalMeters.toLocaleString('id-ID')} m${rollLengthLabel ? ` · ${rollLengthLabel}` : ''}`;

  return {
    hasCable: true,
    totalRolls,
    totalMeters,
    rollUtuh,
    rollTerbuka,
    rollHabis,
    rollLengthLabel,
    subInfoText,
  };
}

export function getTipeCableDisplay(t: Tipe, fallbackUnit?: string): {
  isCable: boolean;
  activeRolls: number;
  totalMeters: number;
  rollLength: number | null;
  mainText: string;
  meterSubText: string | null;
  rollBreakdownText: string | null;
} {
  if (t.mode_stok !== 'roll_meter') {
    const qty = Number(t.stok_tersedia ?? t.stok_total ?? 0);
    return {
      isCable: false,
      activeRolls: qty,
      totalMeters: 0,
      rollLength: null,
      mainText: `${qty.toLocaleString('id-ID')} ${fallbackUnit || 'unit'}`,
      meterSubText: null,
      rollBreakdownText: null,
    };
  }

  const cs = t.cable_summary;
  const activeRolls = cs ? Number(cs.roll_utuh || 0) + Number(cs.roll_terbuka || 0) : Number(t.stok_tersedia ?? 0);
  const totalMeters = cs ? Number(cs.total_meter || 0) : 0;
  const rollLength = cs?.roll_length_default ?? t.roll_length_default ?? null;
  const unitLabel = fallbackUnit || 'roll';

  const meterSubText = `${totalMeters.toLocaleString('id-ID')} m${rollLength ? ` · ${Number(rollLength).toLocaleString('id-ID')} m/roll` : ''}`;
  const rollBreakdownText = cs
    ? `${cs.roll_utuh} utuh · ${cs.roll_terbuka} terbuka`
    : null;

  return {
    isCable: true,
    activeRolls,
    totalMeters,
    rollLength: rollLength ? Number(rollLength) : null,
    mainText: `${activeRolls.toLocaleString('id-ID')} ${unitLabel}`,
    meterSubText,
    rollBreakdownText,
  };
}
