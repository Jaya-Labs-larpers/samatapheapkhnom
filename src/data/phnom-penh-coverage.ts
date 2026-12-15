export interface PhnomPenhTargetDistrict {
  en: string;
  km: string;
  communeCount: number;
  activeCommunes: readonly string[];
  activeCommunesKm: readonly string[];
}

export const PHNOM_PENH_DISTRICTS: readonly PhnomPenhTargetDistrict[] = [
  {
    en: 'Chbar Ampov',
    km: 'ច្បារអំពៅ',
    communeCount: 8,
    activeCommunes: ['Chbar Ampov 1', 'Chbar Ampov 2', 'Prek Pra', 'Prek Thmei'],
    activeCommunesKm: ['ច្បារអំពៅទី ១', 'ច្បារអំពៅទី ២', 'ព្រែកប្រា', 'ព្រែកថ្មី'],
  },
  {
    en: 'Mean Chey',
    km: 'មានជ័យ',
    communeCount: 7,
    activeCommunes: ['Chak Angre Leu'],
    activeCommunesKm: ['ចាក់អង្រែលើ'],
  },
  {
    en: 'Prek Pnov',
    km: 'ព្រែកព្នៅ',
    communeCount: 5,
    activeCommunes: ['Kouk Roka'],
    activeCommunesKm: ['គោករកា'],
  },
  {
    en: 'Dangkao',
    km: 'ដង្កោ',
    communeCount: 4,
    activeCommunes: ['Dangkao', 'Prey Sar', 'Prey Veng'],
    activeCommunesKm: ['ដង្កោ', 'ព្រៃស', 'ព្រៃវែង'],
  },
  {
    en: 'Sen Sok',
    km: 'សែនសុខ',
    communeCount: 1,
    activeCommunes: ['Khmuonh'],
    activeCommunesKm: ['ឃ្មួញ'],
  },
];
