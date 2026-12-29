/**
 * STATE & SAVE MANAGER — ANGKRINGAN TENGAH MALAM
 * Menyimpan progres pemain di localStorage + fitur Export/Import cadangan JSON.
 */

const SAVE_KEY = 'angkringan_tengah_malam_save_v1';

export function createInitialState() {
  return {
    day: 1,
    cash: 95000,
    gems: 20,
    reputation: 15,
    totalServed: 0,
    totalEarnings: 0,
    perfectGrills: 0,
    vipNoAds: false,
    activeTheme: 'klasik',
    unlockedThemes: ['klasik'],
    unlockedRecipes: [],
    completedStories: [],
    claimedVouchers: [],
    hearts: {
      bima: 1,
      nisa: 1,
      rara: 0,
      darto: 0,
      kevin: 0,
    },
    upgrades: {
      grill_cast_iron: 0,
      bamboo_blower: 0,
      copper_kettle: 0,
      rain_canopy: 0,
      assistant_tono: 0,
    },
    stock: {
      nasi_kucing: 8,
      gorengan: 8,
      sate_usus: 8,
      sate_puyuh: 6,
      tempe_bacem: 6,
      minuman_dasar: 10,
      sate_taichan: 0,
    },
    purchasedOneTime: [],
    transactions: [],
    settings: {
      soundEnabled: true,
      rainSoundEnabled: true,
    },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      hearts: { ...base.hearts, ...(parsed.hearts || {}) },
      upgrades: { ...base.upgrades, ...(parsed.upgrades || {}) },
      stock: { ...base.stock, ...(parsed.stock || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
    };
  } catch (err) {
    console.warn('Gagal memuat save, menggunakan data awal:', err);
    return createInitialState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Gagal menyimpan progres:', err);
  }
}

export function resetState() {
  const fresh = createInitialState();
  saveState(fresh);
  return fresh;
}

export function formatRp(amount) {
  const rounded = Math.round(Number(amount) || 0);
  return 'Rp ' + rounded.toLocaleString('id-ID');
}

export function getUpgradeCost(upgrade, currentLevel) {
  return Math.round(upgrade.price * Math.pow(1.65, currentLevel));
}

export function isItemUnlocked(state, item) {
  if (!item.unlockedBy) return true;
  return state.unlockedRecipes.includes(item.unlockedBy);
}

export function getGrillSlotsCount(state) {
  return 4 + (state.upgrades.grill_cast_iron || 0);
}

export function getTipMultiplier(state, themes) {
  let mult = 1;
  if (state.vipNoAds) mult += 0.2;
  if (state.upgrades.assistant_tono > 0) mult += 0.15;
  const activeTheme = themes.find((t) => t.id === state.activeTheme);
  if (activeTheme?.tipBonus) mult += activeTheme.tipBonus;
  return mult;
}
