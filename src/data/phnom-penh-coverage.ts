export interface PhnomPenhTargetDistrict {
  en: string;
  km: string;
  communeCount: number;
  activeCommunes: readonly string[];
}

export const PHNOM_PENH_DISTRICTS: readonly PhnomPenhTargetDistrict[] = [
  {
    en: 'Chbar Ampov',
    km: 'ច្បារអំពៅ',
    communeCount: 8,
    activeCommunes: ['Chbar Ampov 1', 'Chbar Ampov 2', 'Prek Pra', 'Prek Thmei'],
  },
  {
    en: 'Mean Chey',
    km: 'មានជ័យ',
    communeCount: 7,
    activeCommunes: ['Chak Angre Leu'],
  },
  {
    en: 'Prek Pnov',
    km: 'ព្រែកព្នៅ',
    communeCount: 5,
    activeCommunes: ['Kouk Roka'],
  },
  {
    en: 'Dangkao',
    km: 'ដង្កោ',
    communeCount: 4,
    activeCommunes: ['Dangkao', 'Prey Sar', 'Prey Veng'],
  },
  {
    en: 'Sen Sok',
    km: 'សែនសុខ',
    communeCount: 1,
    activeCommunes: ['Khmuonh'],
  },
];
