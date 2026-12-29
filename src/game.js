/**
 * CORE GAMEPLAY ENGINE — ANGKRINGAN TENGAH MALAM
 * Mengatur siklus malam (18:00–01:00), pelanggan, panggangan arang,
 * peracikan wedang/Kopi Joss, event malam, asisten, dan pembukuan.
 */

import {
  CHARACTERS,
  MENU_ITEMS,
  STORY_CHAPTERS,
  VISUAL_THEMES,
  WEATHER_FORECASTS,
} from './data.js';
import {
  formatRp,
  getGrillSlotsCount,
  getTipMultiplier,
  isItemUnlocked,
  saveState,
} from './state.js';
import { audio } from './audio.js';

const NIGHT_DURATION_SEC = 90; // 18:00 -> 01:00 (7 jam in-game)

export class AngkringanGame {
  constructor(state, callbacks) {
    this.state = state;
    this.cb = callbacks;

    this.phase = 'prep'; // 'prep' | 'live' | 'recap'
    this.paused = false;
    this.elapsed = 0;
    this.weather = this.pickWeatherForDay(state.day);
    this.seats = [null, null, null];
    this.grillSlots = [];
    this.cupIngredients = [];
    this.warmerTray = []; // [{ itemId, quality }]

    this.spawnTimer = 1.8;
    this.assistantTimer = 4.5;
    this.eventTriggered = false;
    this.storyTriggeredTonight = false;
    this.activeEvent = null;
    this.nightStats = this.createNightStats();

    this.lastFrame = null;
    this.rafId = null;

    this.initGrillSlots();
  }

  createNightStats() {
    return {
      servedCount: 0,
      missedCount: 0,
      grossRevenue: 0,
      perfectBonus: 0,
      tipBonus: 0,
      storyBonus: 0,
      doubledByAd: false,
    };
  }

  pickWeatherForDay(day) {
    return WEATHER_FORECASTS[(day - 1) % WEATHER_FORECASTS.length];
  }

  initGrillSlots() {
    const count = getGrillSlotsCount(this.state);
    this.grillSlots = Array.from({ length: count }, () => null);
  }

  setPaused(flag) {
    this.paused = Boolean(flag);
    if (!this.paused) {
      this.lastFrame = performance.now();
    }
  }

  startNight() {
    this.phase = 'live';
    this.paused = false;
    this.elapsed = 0;
    this.seats = [null, null, null];
    this.cupIngredients = [];
    this.warmerTray = [];
    this.initGrillSlots();
    this.spawnTimer = 1.2;
    this.assistantTimer = 4.0;
    this.eventTriggered = false;
    this.storyTriggeredTonight = false;
    this.activeEvent = null;
    this.nightStats = this.createNightStats();

    if (this.weather.id === 'gerimis' && this.state.settings.rainSoundEnabled) {
      audio.startRain();
    } else {
      audio.stopRain();
    }

    this.lastFrame = performance.now();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    const loop = (now) => {
      this.tick(now);
      if (this.phase === 'live') {
        this.rafId = requestAnimationFrame(loop);
      }
    };
    this.rafId = requestAnimationFrame(loop);
    this.cb.onRender();
  }

  endNightEarly() {
    if (this.phase !== 'live') return;
    this.finishNight();
  }

  finishNight() {
    this.phase = 'recap';
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    audio.stopRain();
    saveState(this.state);
    this.cb.onNightEnd(this.nightStats);
  }

  prepareNextDay() {
    this.state.day += 1;
    this.weather = this.pickWeatherForDay(this.state.day);
    this.phase = 'prep';
    this.seats = [null, null, null];
    this.cupIngredients = [];
    this.warmerTray = [];
    this.initGrillSlots();
    saveState(this.state);
    this.cb.onRender();
    this.cb.onOpenPrep();
  }

  getFormattedClock() {
    if (this.phase === 'prep') return '17:30';
    if (this.phase === 'recap') return '01:00';
    const progress = Math.min(1, this.elapsed / NIGHT_DURATION_SEC);
    const totalMinutes = Math.floor(progress * 7 * 60); // 18:00 -> 01:00
    const hourRaw = 18 + Math.floor(totalMinutes / 60);
    const hour = hourRaw >= 24 ? hourRaw - 24 : hourRaw;
    const min = Math.floor((totalMinutes % 60) / 5) * 5;
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  getNightProgressPct() {
    if (this.phase === 'prep') return 0;
    if (this.phase === 'recap') return 100;
    return Math.min(100, (this.elapsed / NIGHT_DURATION_SEC) * 100);
  }

  getGrillSweetZone() {
    if (this.state.upgrades.grill_cast_iron >= 2) {
      return { min: 58, max: 90 };
    }
    return { min: 62, max: 86 };
  }

  tick(now) {
    if (this.phase !== 'live') return;
    const dt = Math.min(0.15, (now - (this.lastFrame || now)) / 1000);
    this.lastFrame = now;
    if (this.paused) return;

    this.elapsed += dt;
    if (this.elapsed >= NIGHT_DURATION_SEC) {
      this.finishNight();
      return;
    }

    // Dynamic mid-night event around 36s
    if (!this.eventTriggered && this.elapsed > 36) {
      this.eventTriggered = true;
      this.triggerRandomEvent();
    }

    // Update grill slots
    const speedMult = 1 + (this.state.upgrades.bamboo_blower || 0) * 0.28;
    const burnSlowMult = this.state.upgrades.grill_cast_iron >= 2 ? 0.72 : 1;
    let grillChanged = false;

    for (let i = 0; i < this.grillSlots.length; i++) {
      const slot = this.grillSlots[i];
      if (!slot || slot.burnt) continue;
      const item = MENU_ITEMS[slot.itemId];
      const baseRate = 100 / (item.cookTime || 5.5);
      const rate = slot.progress > 86 ? baseRate * 0.65 * burnSlowMult : baseRate * speedMult;
      slot.progress = Math.min(100, slot.progress + rate * dt);
      if (slot.progress >= 100 && !slot.burnt) {
        slot.burnt = true;
        audio.playBurn();
        this.cb.onToast(`⚠️ ${item.name} gosong! Klik slot untuk bersihkan.`, 'warn');
      }
      grillChanged = true;
    }

    // Update customers patience
    const patienceUpgrade = 1 + (this.state.upgrades.rain_canopy || 0) * 0.22;
    const weatherPatience = this.weather.patienceMod || 1;
    for (let i = 0; i < this.seats.length; i++) {
      const guest = this.seats[i];
      if (!guest) continue;
      const drain = (100 / guest.maxPatience) / (patienceUpgrade * weatherPatience);
      guest.patience -= drain * dt;
      if (guest.patience <= 0) {
        this.seats[i] = null;
        this.nightStats.missedCount += 1;
        this.state.reputation = Math.max(0, this.state.reputation - 2);
        audio.playBurn();
        this.cb.onToast(`😔 ${guest.char.name} menunggu terlalu lama dan pergi.`, 'warn');
      }
    }

    // Spawn new customer
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const emptyIdx = this.seats.findIndex((s) => s === null);
      if (emptyIdx !== -1) {
        this.spawnCustomerAt(emptyIdx);
        this.tryAutoServeFromWarmer();
      }
      const eventSpeed = this.activeEvent?.id === 'rush' ? 0.68 : 1;
      const baseDelay = Math.max(4.0, 7.2 - this.state.day * 0.35);
      this.spawnTimer = (baseDelay / (this.weather.spawnMod || 1)) * eventSpeed;
    }

    // Assistant Mas Tono helps auto-serve Etalase items
    if (this.state.upgrades.assistant_tono > 0) {
      this.assistantTimer -= dt;
      if (this.assistantTimer <= 0) {
        this.assistantTimer = 4.2;
        this.runAssistantHelper();
      }
    }

    // Trigger Night Story smoothly after serving 2+ guests
    if (!this.storyTriggeredTonight && this.nightStats.servedCount >= 2) {
      const nextStory = this.findAvailableStory();
      if (nextStory) {
        this.storyTriggeredTonight = true;
        this.setPaused(true);
        audio.playStoryChime();
        this.cb.onOpenStory(nextStory);
      }
    }

    this.renderAccum = (this.renderAccum || 0) + dt;
    if (this.renderAccum >= 0.2) {
      this.renderAccum = 0;
      this.cb.onTickRender();
    }
  }

  triggerRandomEvent() {
    const events = [
      {
        id: 'rush',
        label: '🔥 Rombongan Nongkrong Datang! (Pelanggan +Cepat & Tip +20%)',
        tipBonus: 0.2,
      },
      {
        id: 'cozy_wind',
        label: '🍃 Angin Malam Syahdu — Pelanggan Betah & Lebih Sabar!',
        tipBonus: 0.1,
      },
    ];
    this.activeEvent = events[Math.floor(Math.random() * events.length)];
    this.cb.onToast(this.activeEvent.label, 'good');
  }

  findAvailableStory() {
    return STORY_CHAPTERS.find(
      (s) => s.minDay <= this.state.day && !this.state.completedStories.includes(s.id)
    );
  }

  spawnCustomerAt(seatIdx) {
    const charList = Object.values(CHARACTERS);
    const activeCharIds = this.seats.filter(Boolean).map((s) => s.char.id);
    const pool = charList.filter((c) => !activeCharIds.includes(c.id));
    const char = (pool.length ? pool : charList)[Math.floor(Math.random() * (pool.length || charList.length))];

    const unlockedMenus = Object.values(MENU_ITEMS).filter((m) => isItemUnlocked(this.state, m));
    const grillMenus = unlockedMenus.filter((m) => m.station === 'grill');
    const drinkMenus = unlockedMenus.filter((m) => m.station === 'brew');
    const etalaseMenus = unlockedMenus.filter((m) => m.station === 'etalase');

    const pickWeightedItem = () => {
      const r = Math.random();
      if (r < this.weather.drinkBias && drinkMenus.length) {
        return drinkMenus[Math.floor(Math.random() * drinkMenus.length)];
      }
      if (r < this.weather.drinkBias + this.weather.grillBias && grillMenus.length) {
        return grillMenus[Math.floor(Math.random() * grillMenus.length)];
      }
      return etalaseMenus[Math.floor(Math.random() * etalaseMenus.length)];
    };

    const orderCount = this.state.day >= 2 && Math.random() < 0.62 ? 2 : 1;
    const orders = [];
    for (let i = 0; i < orderCount; i++) {
      const chosen = pickWeightedItem();
      orders.push({ itemId: chosen.id, done: false, quality: 'normal' });
    }

    const maxPatience = 36 + Math.min(10, (this.state.hearts[char.id] || 0) * 2);
    this.seats[seatIdx] = {
      id: `${Date.now()}_${seatIdx}`,
      char,
      orders,
      patience: 100,
      maxPatience,
      isVipGuest: char.id === 'rara' || (this.state.hearts[char.id] || 0) >= 3,
    };
  }

  runAssistantHelper() {
    for (let i = 0; i < this.seats.length; i++) {
      const guest = this.seats[i];
      if (!guest) continue;
      const pendingEtalase = guest.orders.find(
        (o) => !o.done && MENU_ITEMS[o.itemId].station === 'etalase'
      );
      if (pendingEtalase) {
        const stockKey = MENU_ITEMS[pendingEtalase.itemId].stockKey;
        if ((this.state.stock[stockKey] || 0) > 0) {
          this.state.stock[stockKey] -= 1;
          this.deliverItemToGuest(i, pendingEtalase, 'normal', true);
          this.cb.onToast(`👨‍🍳 Mas Tono menyajikan ${MENU_ITEMS[pendingEtalase.itemId].name}!`, 'good');
          return;
        }
      }
    }
  }

  // === STATION 1: ETALASE QUICK SERVE ===
  serveEtalaseItem(itemId) {
    if (this.phase !== 'live' || this.paused) return;
    const item = MENU_ITEMS[itemId];
    if (!item) return;

    if ((this.state.stock[item.stockKey] || 0) <= 0) {
      audio.playBurn();
      this.cb.onToast(`Stok ${item.name} habis! Gunakan Restok Darurat gratis.`, 'warn');
      return;
    }

    const match = this.findMostUrgentOrder(itemId);
    if (!match) {
      audio.playClick();
      this.cb.onToast(`Belum ada pembeli yang memesan ${item.name}.`);
      return;
    }

    this.state.stock[item.stockKey] -= 1;
    audio.playClick();
    this.deliverItemToGuest(match.seatIdx, match.order, 'normal');
    this.cb.onRender();
  }

  // === STATION 2: CHARCOAL GRILL ===
  placeOnGrill(itemId) {
    if (this.phase !== 'live' || this.paused) return;
    const item = MENU_ITEMS[itemId];
    if (!item) return;

    if ((this.state.stock[item.stockKey] || 0) <= 0) {
      audio.playBurn();
      this.cb.onToast(`Stok ${item.name} habis! Klik Restok Darurat.`, 'warn');
      return;
    }

    const emptySlot = this.grillSlots.findIndex((s) => s === null);
    if (emptySlot === -1) {
      this.cb.onToast('Panggangan penuh! Angkat sate yang matang dulu.', 'warn');
      return;
    }

    this.state.stock[item.stockKey] -= 1;
    this.grillSlots[emptySlot] = {
      itemId,
      progress: 4,
      burnt: false,
    };
    audio.playSizzle(0.26);
    this.cb.onRender();
  }

  fanCharcoal() {
    if (this.phase !== 'live' || this.paused) return;
    let boosted = false;
    for (const slot of this.grillSlots) {
      if (slot && !slot.burnt) {
        slot.progress = Math.min(99, slot.progress + 11);
        boosted = true;
      }
    }
    if (boosted) {
      audio.playSizzle(0.18);
      this.cb.onTickRender();
    } else {
      audio.playClick();
      this.cb.onToast('Taruh tusukan sate ke panggangan dulu ya!');
    }
  }

  clickGrillSlot(slotIdx) {
    if (this.phase !== 'live' || this.paused) return;
    const slot = this.grillSlots[slotIdx];
    if (!slot) return;

    const item = MENU_ITEMS[slot.itemId];
    if (slot.burnt) {
      this.grillSlots[slotIdx] = null;
      audio.playClick();
      this.cb.onToast(`Arang bekas ${item.name} dibersihkan.`);
      this.cb.onRender();
      return;
    }

    if (slot.progress < 42) {
      this.cb.onToast(`⏳ ${item.name} masih mentah! Tunggu sampai zona hijau emas.`);
      return;
    }

    const zone = this.getGrillSweetZone();
    let quality = 'normal';
    if (slot.progress >= zone.min && slot.progress <= zone.max) {
      quality = 'perfect';
    } else if (slot.progress < zone.min) {
      quality = 'under';
    }

    this.grillSlots[slotIdx] = null;
    const match = this.findMostUrgentOrder(slot.itemId);
    if (match) {
      if (quality === 'perfect') {
        audio.playPerfect();
        this.state.perfectGrills += 1;
        this.cb.onToast(`✨ ${item.name} MATANG SEMPURNA! (+35% Tip)`, 'good');
      } else {
        audio.playClick();
      }
      this.deliverItemToGuest(match.seatIdx, match.order, quality);
    } else if (this.warmerTray.length < 3) {
      this.warmerTray.push({ itemId: slot.itemId, quality });
      if (quality === 'perfect') audio.playPerfect();
      else audio.playClick();
      this.cb.onToast(`🍽️ ${item.name} disimpan di Piring Hangat.`);
    } else {
      this.cb.onToast('Piring Hangat penuh & belum ada pemesan item ini.', 'warn');
    }

    this.cb.onRender();
  }

  // === STATION 3: BREW WEDANG & KOPI JOSS ===
  addBrewIngredient(ingId) {
    if (this.phase !== 'live' || this.paused) return;
    if ((this.state.stock.minuman_dasar || 0) <= 0) {
      audio.playBurn();
      this.cb.onToast('Stok Bahan Wedang & Kopi habis! Klik Restok Darurat.', 'warn');
      return;
    }
    if (this.cupIngredients.length >= 4) {
      this.cb.onToast('Cangkir penuh! Seduh atau klik Bilas.', 'warn');
      return;
    }
    if (this.cupIngredients.includes(ingId)) {
      this.cb.onToast('Bahan ini sudah masuk cangkir.');
      return;
    }
    this.cupIngredients.push(ingId);
    if (ingId === 'arang') {
      audio.playSizzle(0.32);
      this.cb.onToast('🔥 CESSS! Bara arang dicelupkan ke cangkir!', 'good');
    } else {
      audio.playBrewStep(this.cupIngredients.length - 1);
    }
    this.cb.onRender();
  }

  clearBrewCup() {
    this.cupIngredients = [];
    audio.playClick();
    this.cb.onRender();
  }

  getMatchedBrewItem() {
    if (!this.cupIngredients.length) return null;
    const sortedCup = [...this.cupIngredients].sort().join(',');
    const drinks = Object.values(MENU_ITEMS).filter(
      (m) => m.station === 'brew' && isItemUnlocked(this.state, m)
    );
    return (
      drinks.find((d) => [...d.recipe].sort().join(',') === sortedCup) || null
    );
  }

  serveBrewedDrink() {
    if (this.phase !== 'live' || this.paused) return;
    const matched = this.getMatchedBrewItem();
    if (!matched) {
      audio.playBurn();
      this.cb.onToast('Racikan belum cocok resep! Cek panduan resep atau klik Bilas.', 'warn');
      return;
    }
    if ((this.state.stock.minuman_dasar || 0) <= 0) {
      this.cb.onToast('Stok Bahan Minuman habis!', 'warn');
      return;
    }

    const match = this.findMostUrgentOrder(matched.id);
    this.state.stock.minuman_dasar -= 1;
    this.cupIngredients = [];

    if (match) {
      audio.playPerfect();
      this.deliverItemToGuest(match.seatIdx, match.order, 'perfect_drink');
    } else if (this.warmerTray.length < 3) {
      this.warmerTray.push({ itemId: matched.id, quality: 'perfect_drink' });
      audio.playClick();
      this.cb.onToast(`🫖 ${matched.name} ditaruh di Piring Hangat.`);
    } else {
      this.cb.onToast('Belum ada pemesan minuman ini & Piring Hangat penuh.', 'warn');
    }
    this.cb.onRender();
  }

  serveFromWarmer(index) {
    if (this.phase !== 'live' || this.paused) return;
    const entry = this.warmerTray[index];
    if (!entry) return;
    const match = this.findMostUrgentOrder(entry.itemId);
    if (!match) {
      this.cb.onToast(`Belum ada pembeli yang memesan ${MENU_ITEMS[entry.itemId].name}.`);
      return;
    }
    this.warmerTray.splice(index, 1);
    this.deliverItemToGuest(match.seatIdx, match.order, entry.quality);
    this.cb.onRender();
  }

  tryAutoServeFromWarmer() {
    for (let i = this.warmerTray.length - 1; i >= 0; i--) {
      const entry = this.warmerTray[i];
      const match = this.findMostUrgentOrder(entry.itemId);
      if (match) {
        this.warmerTray.splice(i, 1);
        this.deliverItemToGuest(match.seatIdx, match.order, entry.quality);
      }
    }
  }

  findMostUrgentOrder(itemId) {
    let best = null;
    for (let i = 0; i < this.seats.length; i++) {
      const guest = this.seats[i];
      if (!guest) continue;
      const order = guest.orders.find((o) => !o.done && o.itemId === itemId);
      if (order) {
        if (!best || guest.patience < best.patience) {
          best = { seatIdx: i, order, patience: guest.patience };
        }
      }
    }
    return best;
  }

  deliverItemToGuest(seatIdx, order, quality, silentToast = false) {
    const guest = this.seats[seatIdx];
    if (!guest) return;
    order.done = true;
    order.quality = quality;
    guest.patience = Math.min(100, guest.patience + 18);

    const allDone = guest.orders.every((o) => o.done);
    if (!allDone) return;

    // Calculate payment + bonuses
    let basePay = 0;
    let perfectBonus = 0;
    const drinkUpgradeMult = 1 + (this.state.upgrades.copper_kettle || 0) * 0.2;

    for (const o of guest.orders) {
      const item = MENU_ITEMS[o.itemId];
      let price = item.sellPrice;
      if (item.station === 'brew') {
        price = Math.round(price * drinkUpgradeMult);
      }
      if (o.quality === 'under') {
        price = Math.round(price * 0.8);
      } else if (o.quality === 'perfect') {
        perfectBonus += Math.round(price * 0.35);
      }
      basePay += price;
    }

    const globalTipMult = getTipMultiplier(this.state, VISUAL_THEMES);
    const eventTip = this.activeEvent?.tipBonus || 0;
    const patienceTip = guest.patience >= 65 ? 0.15 : 0.05;
    const totalTip = Math.round(basePay * (globalTipMult - 1 + eventTip + patienceTip));
    const totalEarned = basePay + perfectBonus + totalTip;

    this.state.cash += totalEarned;
    this.state.totalEarnings += totalEarned;
    this.state.totalServed += 1;
    this.state.reputation += guest.isVipGuest ? 4 : 2;
    this.state.hearts[guest.char.id] = Math.min(10, (this.state.hearts[guest.char.id] || 0) + 0.25);

    this.nightStats.servedCount += 1;
    this.nightStats.grossRevenue += basePay;
    this.nightStats.perfectBonus += perfectBonus;
    this.nightStats.tipBonus += totalTip;

    this.seats[seatIdx] = null;
    audio.playCoin();

    if (!silentToast) {
      this.cb.onToast(
        `💰 ${guest.char.name} puas! +${formatRp(totalEarned)}${
          perfectBonus > 0 ? ' (Bonus Bakar Sempurna!)' : ''
        }`,
        'good'
      );
    }

    saveState(this.state);
  }

  applyEmergencyRestock() {
    Object.keys(this.state.stock).forEach((key) => {
      if (key === 'sate_taichan' && !this.state.unlockedRecipes.includes('recipe_taichan')) return;
      this.state.stock[key] = (this.state.stock[key] || 0) + 5;
    });
    saveState(this.state);
    audio.playPerfect();
    this.cb.onToast('📦 Restok Darurat +5 semua bahan berhasil diterima!', 'good');
    this.cb.onRender();
  }
}
