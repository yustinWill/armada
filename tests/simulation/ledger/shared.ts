// What every simulation step agrees on: the three new companies, November's two periods, the people and trucks the steps
// refer to across companies. Each company's own entries are in ledger/<code>.ts; close.ts holds the period closing.

export const COMPANIES = {
  H2: { code: 'H2', name: 'Borneo Hauling', short: 'Borneo', kind: 'HL', kindLabel: 'Hauling' },
  W2: { code: 'W2', name: 'Bengkel Borneo', short: 'Bengkel B', kind: 'WS', kindLabel: 'Bengkel' },
  K2: { code: 'K2', name: 'Kantin Pelabuhan', short: 'Kantin P', kind: 'KT', kindLabel: 'Kantin' },
} as const

/** The period the new companies start from: they get it and every later one, the same dates as the others. */
export const START_PERIOD = '2026-11-P1'

export const PERIODS = {
  P1: { code: '2026-11-P1', name: 'Nov periode 1', from: '2026-11-01', to: '2026-11-14' },
  P2: { code: '2026-11-P2', name: 'Nov periode 2', from: '2026-11-15', to: '2026-11-30' },
} as const

/** Users the owner makes on Pengguna & peran (password `password`); the rest is entered as the owner. */
export const USERS = [
  { email: 'admin.h2@armada.test', name: 'Admin Borneo', company: 'H2', role: 'Admin' },
  { email: 'kepala.w2@armada.test', name: 'Kepala Bengkel Borneo', company: 'W2', role: 'Kepala' },
  { email: 'kasir.k2@armada.test', name: 'Kasir Pelabuhan', company: 'K2', role: 'Kasir' },
] as const

// ---- people (contacts are shared by every company; codes start with B so they never meet the sample's). Made in setup.
export const DRIVERS = [
  { code: 'BD-01', name: 'Agus Salim' },
  { code: 'BD-02', name: 'Budi Hartono' },
  { code: 'BD-03', name: 'Candra Wijaya' },
  { code: 'BD-04', name: 'Dedi Kurniawan' },
] as const

export const PARTNER = { code: 'BM-01', name: 'CV Mitra Sejahtera Borneo' } as const

export const CUSTOMERS = [
  { code: 'BC-01', name: 'PT Tambang Mahakam Jaya' },
  { code: 'BC-02', name: 'PT Batubara Kutai Lestari' },
] as const

/** Staff on each company's payroll (Gaji Karyawan), base pay per month. */
export const STAFF = [
  { code: 'BK-01', name: 'Eka Pratama', company: 'H2', basePay: 4_500_000 },
  { code: 'BK-02', name: 'Fajar Nugroho', company: 'H2', basePay: 4_000_000 },
  { code: 'BK-03', name: 'Gita Lestari', company: 'W2', basePay: 3_800_000 },
  { code: 'BK-04', name: 'Hana Putri', company: 'K2', basePay: 3_200_000 },
] as const

export const MECHANICS = [
  { code: 'BMK-01', name: 'Irfan Hakim' },
  { code: 'BMK-02', name: 'Joko Susilo' },
] as const

export const SUPPLIERS = [
  { code: 'BS-01', name: 'Toko Sparepart Samarinda', for: 'W2' },
  { code: 'BS-02', name: 'UD Sembako Balikpapan', for: 'K2' },
] as const

// ---- H2's trucks (a code is unique across every Hauling; W2 gets each as an internal vehicle)
export const TRUCKS = [
  // own trucks; one is on leasing (half the monthly instalment each period)
  { code: 'KT 8101 BR', plate: 'KT 8101 BR', model: 'Hino 500', partner: null, tank: 300, leasingPerMonth: 12_000_000, leasingLeft: 180_000_000 },
  { code: 'KT 8102 BR', plate: 'KT 8102 BR', model: 'Hino 500', partner: null, tank: 300, leasingPerMonth: 0, leasingLeft: 0 },
  { code: 'KT 8103 BR', plate: 'KT 8103 BR', model: 'Isuzu Giga', partner: null, tank: 400, leasingPerMonth: 0, leasingLeft: 0 },
  // the partner's truck: its laba is the partner's, settled each period
  { code: 'KT 8104 BR', plate: 'KT 8104 BR', model: 'Fuso Fighter', partner: PARTNER.code, tank: 300, leasingPerMonth: 0, leasingLeft: 0 },
] as const

/** Every day from `from` to `to`, as YYYY-MM-DD. */
export function days(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10))
  return out
}

/** 0 Sunday … 6 Saturday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay()

export const NOVEMBER = days('2026-11-01', '2026-11-30')

/** Every contact setup makes, with its roles as the Kontak form names them. */
export const CONTACTS: { code: string; name: string; roles: string[] }[] = [
  ...DRIVERS.map(d => ({ ...d, roles: ['Sopir'] })),
  { ...PARTNER, roles: ['Mitra truk'] },
  ...CUSTOMERS.map(c => ({ ...c, roles: ['Pelanggan'] })),
  ...STAFF.map(s => ({ code: s.code, name: s.name, roles: ['Karyawan'] })),
  ...MECHANICS.map(m => ({ ...m, roles: ['Mekanik'] })),
  ...SUPPLIERS.map(s => ({ code: s.code, name: s.name, roles: ['Pemasok'] })),
]
