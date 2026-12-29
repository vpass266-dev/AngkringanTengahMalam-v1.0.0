/**
 * MAIN APP CONTROLLER — ANGKRINGAN TENGAH MALAM
 * Menghubungkan Game Engine, UI Modals (Pasar Sore, Cerita Warga, Rekap Malam,
 * Upgrade, Toko Pembelian/IAP, Checkout, Pengaturan Save), Audio, dan AdSense.
 */

import { APP_CONFIG } from './config.js';
import {
  BREW_INGREDIENTS,
  CHARACTERS,
  MENU_ITEMS,
  SHOP_PRODUCTS,
  STOCK_MARKET,
  STORY_CHAPTERS,
  UPGRADES,
  VISUAL_THEMES,
} from './data.js';
import {
  formatRp,
  getUpgradeCost,
  isItemUnlocked,
  loadState,
  resetState,
  saveState,
} from './state.js';
import { audio } from './audio.js';
import { initAdSense, showRewardedAd, updateBannerVisibility } from './ads.js';
import {
  PAYMENT_METHODS,
  VOUCHER_CODES,
  applyProductRewards,
  formatReceiptSummary,
  processPurchase,
} from './payment.js';
import { AngkringanGame } from './game.js';

let state = loadState();
let game = null;
let currentModal = null;

// DOM refs
const elDay = document.getElementById('hud-day');
const elClock = document.getElementById('hud-clock');
const elVipBadge = document.getElementById('hud-vip-badge');
const elCash = document.getElementById('hud-cash');
const elGems = document.getElementById('hud-gems');
const elRep = document.getElementById('hud-rep');
const elStageCard = document.getElementById('stage-card');
const elStageWeather = document.getElementById('stage-weather');
const elStageEvent = document.getElementById('stage-event');
const elProgressFill = document.getElementById('night-progress-fill');
const elSeatsRow = document.getElementById('seats-row');
const elWarmerList = document.getElementById('warmer-tray-list');
const elEtalaseList = document.getElementById('etalase-list');
const elGrillPicker = document.getElementById('grill-picker');
const elGrillBed = document.getElementById('grill-bed');
const elBrewRecipes = document.getElementById('brew-recipes');
const elDrinkStock = document.getElementById('drink-stock-label');
const elCupContents = document.getElementById('cup-contents');
const elIngredientGrid = document.getElementById('ingredient-grid');
const elBtnServeBrew = document.getElementById('btn-serve-brew');
const elBtnEndEarly = document.getElementById('btn-end-night-early');
const elBtnEmergency = document.getElementById('btn-emergency-restock');
const elBtnSound = document.getElementById('btn-toggle-sound');
const elModalRoot = document.getElementById('modal-root');
const elFeedback = document.getElementById('floating-feedback');

function showToast(message, variant = '') {
  const pill = document.createElement('div');
  pill.className = `toast-pill ${variant}`;
  pill.textContent = message;
  elFeedback.appendChild(pill);
  setTimeout(() => {
    pill.style.opacity = '0';
    pill.style.transition = 'opacity 0.25s ease';
    setTimeout(() => pill.remove(), 260);
  }, 2600);
}

function applyThemeClass() {
  document.body.classList.remove('theme-klasik', 'theme-malioboro', 'theme-lentera');
  const found = VISUAL_THEMES.find((t) => t.id === state.activeTheme) || VISUAL_THEMES[0];
  document.body.classList.add(found.cssClass);
}

function closeModal(resumeIfLive = true) {
  elModalRoot.innerHTML = '';
  currentModal = null;
  if (resumeIfLive && game && game.phase === 'live') {
    game.setPaused(false);
  }
}

function renderHud() {
  elDay.textContent = `Malam ke-${state.day}`;
  elClock.textContent = game.getFormattedClock();
  elCash.textContent = formatRp(state.cash);
  elGems.textContent = String(state.gems);
  elRep.textContent = String(state.reputation);
  elVipBadge.classList.toggle('hidden', !state.vipNoAds);
  elBtnSound.textContent = state.settings.soundEnabled ? '🔊' : '🔇';
  elBtnEmergency.textContent = state.vipNoAds
    ? '👑 Restok Instan (VIP)'
    : '📺 Restok Darurat Gratis';
  elBtnEndEarly.classList.toggle('hidden', game.phase !== 'live');
}

function renderStageAndTick() {
  elClock.textContent = game.getFormattedClock();
  elProgressFill.style.width = `${game.getNightProgressPct()}%`;

  elStageWeather.textContent = `${game.weather.icon} ${game.weather.name}`;
  elStageCard.classList.toggle('is-raining', game.weather.id === 'gerimis' && game.phase === 'live');

  if (game.activeEvent) {
    elStageEvent.textContent = game.activeEvent.label;
    elStageEvent.classList.remove('hidden');
  } else {
    elStageEvent.classList.add('hidden');
  }

  // Seats
  elSeatsRow.innerHTML = game.seats
    .map((guest, idx) => {
      if (!guest) {
        return `<div class="seat-slot"><div class="seat-empty">Bangku Kayu ${idx + 1} — Menunggu pembeli...</div></div>`;
      }
      const mood = guest.patience > 60 ? '😊' : guest.patience > 30 ? '🙂' : '😰';
      const barColor =
        guest.patience > 55 ? '#499b6a' : guest.patience > 28 ? '#e69f28' : '#d94f4f';
      const ordersHtml = guest.orders
        .map((o) => {
          const m = MENU_ITEMS[o.itemId];
          const tag = m.station === 'grill' ? 'Bakar' : m.station === 'brew' ? 'Racik' : 'Etalase';
          return `
            <div class="order-pill ${o.done ? 'is-done' : ''}">
              <span>${m.icon} ${m.name}</span>
              <span class="order-station-tag">${o.done ? '✓' : tag}</span>
            </div>
          `;
        })
        .join('');

      return `
        <div class="seat-slot">
          <div class="customer-card ${guest.isVipGuest ? 'is-vip-guest' : ''}">
            <div class="customer-header">
              <img class="customer-avatar" src="${guest.char.avatar}" alt="${guest.char.name}" />
              <div class="customer-info">
                <div class="customer-name">${guest.char.name}</div>
                <div class="customer-role">${guest.char.role}</div>
              </div>
              <div class="customer-mood">${mood}</div>
            </div>
            <div class="order-list">${ordersHtml}</div>
            <div class="patience-track">
              <div class="patience-fill" style="width:${Math.max(0, guest.patience)}%;background:${barColor};"></div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  // Grill bed live progress bars
  const zone = game.getGrillSweetZone();
  elGrillBed.innerHTML = game.grillSlots
    .map((slot, idx) => {
      if (!slot) {
        return `
          <div class="grill-slot">
            <div class="grill-slot-top">
              <span style="color:var(--text-dim);">Slot Bara ${idx + 1}</span>
              <span style="font-size:0.7rem;color:var(--text-dim);">Kosong</span>
            </div>
            <div style="font-size:0.72rem;color:var(--text-dim);">Pilih sate di atas untuk dibakar</div>
          </div>
        `;
      }
      const item = MENU_ITEMS[slot.itemId];
      const isPerfect = !slot.burnt && slot.progress >= zone.min && slot.progress <= zone.max;
      const statusText = slot.burnt
        ? 'GOSONG! (Buang)'
        : isPerfect
        ? 'ANGKAT! SEMPURNA'
        : slot.progress > zone.max
        ? 'Hampir Gosong!'
        : 'Membakar...';
      const statusCls = slot.burnt ? 'burnt' : isPerfect ? 'perfect' : 'cooking';

      return `
        <button type="button" class="grill-slot has-item ${isPerfect ? 'is-perfect' : ''} ${
        slot.burnt ? 'is-burnt' : ''
      }" data-grill-slot="${idx}">
          <div class="grill-slot-top">
            <span>${item.icon} ${item.name}</span>
            <span class="grill-status-label ${statusCls}">${statusText}</span>
          </div>
          <div class="grill-meter">
            <div class="grill-sweet-zone" style="left:${zone.min}%;width:${zone.max - zone.min}%;"></div>
            <div class="grill-fill" style="width:${Math.min(100, slot.progress)}%;"></div>
          </div>
        </button>
      `;
    })
    .join('');
}

function renderStations() {
  renderHud();
  renderStageAndTick();

  // Warmer tray
  if (!game.warmerTray.length) {
    elWarmerList.innerHTML =
      '<span class="station-sub">Kosong (sate/minuman matang tanpa pemesan tersimpan di sini)</span>';
  } else {
    elWarmerList.innerHTML = game.warmerTray
      .map((entry, idx) => {
        const m = MENU_ITEMS[entry.itemId];
        return `<button type="button" class="warmer-chip" data-warmer-idx="${idx}">${m.icon} ${m.name} (Sajikan)</button>`;
      })
      .join('');
  }

  // Station 1: Etalase
  const etalaseItems = Object.values(MENU_ITEMS).filter(
    (m) => m.station === 'etalase' && isItemUnlocked(state, m)
  );
  elEtalaseList.innerHTML = etalaseItems
    .map((m) => {
      const qty = state.stock[m.stockKey] || 0;
      return `
        <button type="button" class="serve-tile" data-serve-etalase="${m.id}" ${qty <= 0 ? 'disabled' : ''}>
          <div class="serve-tile-left">
            <span class="tile-icon">${m.icon}</span>
            <div>
              <div class="tile-name">${m.name}</div>
              <div class="tile-price">${formatRp(m.sellPrice)}</div>
            </div>
          </div>
          <span class="stock-pill ${qty <= 2 ? 'low' : ''}">Stok: ${qty}</span>
        </button>
      `;
    })
    .join('');

  // Station 2: Grill picker
  const grillItems = Object.values(MENU_ITEMS).filter(
    (m) => m.station === 'grill' && isItemUnlocked(state, m)
  );
  elGrillPicker.innerHTML = grillItems
    .map((m) => {
      const qty = state.stock[m.stockKey] || 0;
      return `
        <button type="button" class="mini-pick-btn" data-place-grill="${m.id}" ${qty <= 0 ? 'disabled' : ''}>
          <span>${m.icon} ${m.name.replace('Sate ', '')}</span>
          <span class="stock-pill ${qty <= 2 ? 'low' : ''}">${qty}</span>
        </button>
      `;
    })
    .join('');

  // Station 3: Brew recipes & cup
  const drinkStock = state.stock.minuman_dasar || 0;
  elDrinkStock.textContent = `Stok: ${drinkStock}`;
  elDrinkStock.classList.toggle('low', drinkStock <= 2);

  const drinks = Object.values(MENU_ITEMS).filter(
    (m) => m.station === 'brew' && isItemUnlocked(state, m)
  );
  const ingMap = Object.fromEntries(BREW_INGREDIENTS.map((i) => [i.id, i]));
  elBrewRecipes.innerHTML = drinks
    .map(
      (d) => `
      <div class="recipe-chip">
        <strong>${d.icon} ${d.name}</strong>
        <span>${d.recipe.map((r) => ingMap[r]?.icon || r).join(' + ')}</span>
      </div>
    `
    )
    .join('');

  if (!game.cupIngredients.length) {
    elCupContents.textContent = 'Cangkir kosong — klik bahan di bawah';
  } else {
    elCupContents.innerHTML = game.cupIngredients
      .map((id) => `<span>${ingMap[id].icon} ${ingMap[id].label}</span>`)
      .join(' + ');
  }

  elIngredientGrid.innerHTML = BREW_INGREDIENTS.map(
    (ing) => `
      <button type="button" class="ing-btn" data-add-ing="${ing.id}" ${drinkStock <= 0 ? 'disabled' : ''}>
        <span class="ing-ico">${ing.icon}</span>
        <span>${ing.label}</span>
      </button>
    `
  ).join('');

  const matchedDrink = game.getMatchedBrewItem();
  if (matchedDrink) {
    elBtnServeBrew.disabled = false;
    elBtnServeBrew.textContent = `${matchedDrink.icon} Seduh & Sajikan ${matchedDrink.name}`;
  } else {
    elBtnServeBrew.disabled = true;
    elBtnServeBrew.textContent = '☕ Pilih Bahan Sesuai Resep';
  }
}

/* ==========================================================================
   MODAL 1: PERSIAPAN SORE & PASAR STOK (17:30)
   ========================================================================== */
function openPrepModal() {
  currentModal = 'prep';
  const availableMarket = STOCK_MARKET.filter((s) => isItemUnlocked(state, s));

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Persiapan Sore Angkringan">
        <div class="modal-header">
          <div>
            <h2>🌇 Persiapan Sore — Malam ke-${state.day}</h2>
            <p class="station-sub" style="margin:4px 0 0;">Belanja bahan secukupnya sebelum gerobak dibuka pukul 18:00.</p>
          </div>
          <div class="stat-chip cash"><span>💵</span><strong>${formatRp(state.cash)}</strong></div>
        </div>

        <div class="forecast-box">
          <div class="forecast-icon">${game.weather.icon}</div>
          <div>
            <div style="font-weight:800;color:var(--amber-soft);">Ramalan Cuaca: ${game.weather.name}</div>
            <div style="font-size:0.84rem;color:var(--cream);">${game.weather.tip}</div>
          </div>
        </div>

        <div class="market-grid">
          ${availableMarket
            .map((item) => {
              const qty = state.stock[item.key] || 0;
              const canAfford = state.cash >= item.bundlePrice;
              return `
                <div class="market-item">
                  <div class="market-top">
                    <span class="market-name">${item.icon} ${item.name}</span>
                    <span class="stock-pill ${qty <= 3 ? 'low' : ''}">Stok: ${qty}</span>
                  </div>
                  <div class="market-hint">${item.hint}</div>
                  <div class="market-foot">
                    <span class="price-tag">${formatRp(item.bundlePrice)} / +${item.bundleQty}</span>
                    <button type="button" class="btn btn-secondary btn-sm" data-buy-stock="${item.key}" ${
                !canAfford ? 'disabled' : ''
              }>Beli +${item.bundleQty}</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <button type="button" class="btn btn-secondary" id="prep-open-upgrades">🛠️ Upgrade Gerobak</button>
          <button type="button" class="btn btn-primary" id="prep-start-night" style="min-width:230px;">
            🔥 Nyalakan Bara &amp; Buka (18:00)
          </button>
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelectorAll('[data-buy-stock]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-buy-stock');
      const item = STOCK_MARKET.find((s) => s.key === key);
      if (!item || state.cash < item.bundlePrice) return;
      state.cash -= item.bundlePrice;
      state.stock[key] = (state.stock[key] || 0) + item.bundleQty;
      audio.playCoin();
      saveState(state);
      renderHud();
      openPrepModal();
    });
  });

  elModalRoot.querySelector('#prep-open-upgrades')?.addEventListener('click', () => {
    openUpgradesModal(true);
  });

  elModalRoot.querySelector('#prep-start-night')?.addEventListener('click', () => {
    audio.playSizzle(0.3);
    closeModal(false);
    game.startNight();
    showToast(`🏮 Malam ke-${state.day} dimulai! Angkat sate di zona hijau emas!`, 'good');
  });
}

/* ==========================================================================
   MODAL 2: CERITA TENGAH MALAM (BRANCHING VISUAL NOVEL)
   ========================================================================== */
function openStoryModal(story) {
  currentModal = 'story';
  const char = CHARACTERS[story.charId];

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card paper-card" role="dialog" aria-modal="true" aria-label="Cerita Tengah Malam">
        <div class="modal-header">
          <div>
            <span class="shop-badge" style="background:#7b4e2d;color:#fff7e8;">CERITA MALAM</span>
            <h2 style="margin-top:4px;">${story.title}</h2>
          </div>
        </div>

        <div class="story-portrait-row">
          <img class="story-avatar" src="${char.avatar}" alt="${char.name}" />
          <div>
            <div style="font-weight:800;font-size:1.05rem;">${char.name}</div>
            <div style="font-size:0.84rem;color:var(--ink-muted);">${char.role}</div>
          </div>
        </div>

        <div class="story-lines" id="story-lines-box">
          ${story.lines.map((l) => `<p>${l}</p>`).join('')}
        </div>

        <div class="story-choices" id="story-choices-box">
          ${story.choices
            .map(
              (c, idx) => `
              <button type="button" class="choice-btn" data-story-choice="${idx}">
                💬 ${c.text}
              </button>
            `
            )
            .join('')}
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelectorAll('[data-story-choice]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-story-choice'));
      const choice = story.choices[idx];
      if (!choice) return;

      state.completedStories.push(story.id);
      state.hearts[story.charId] = Math.min(10, (state.hearts[story.charId] || 0) + choice.hearts);
      state.reputation += choice.reputation;
      state.cash += choice.bonusCash;
      game.nightStats.storyBonus += choice.bonusCash;

      let unlockNote = '';
      if (choice.unlockRecipe && !state.unlockedRecipes.includes(choice.unlockRecipe)) {
        state.unlockedRecipes.push(choice.unlockRecipe);
        if (choice.unlockRecipe === 'recipe_taichan') {
          state.stock.sate_taichan = (state.stock.sate_taichan || 0) + 4;
          unlockNote = '🔥 RESEP RAHASIA TERBUKA: Sate Taichan Matah (+4 stok gratis)!';
        } else if (choice.unlockRecipe === 'recipe_uwuh') {
          unlockNote = '🌺 RESEP RAHASIA TERBUKA: Wedang Uwuh Keraton!';
        }
      }

      saveState(state);
      audio.playPerfect();

      const linesBox = elModalRoot.querySelector('#story-lines-box');
      const choicesBox = elModalRoot.querySelector('#story-choices-box');
      linesBox.innerHTML = `
        <p>${choice.reply}</p>
        <p style="font-weight:800;color:#215e38;margin-top:10px;">
          ❤️ Kedekatan +${choice.hearts} • ⭐ Reputasi +${choice.reputation} • 💵 Tip +${formatRp(choice.bonusCash)}
        </p>
        ${unlockNote ? `<p style="font-weight:800;color:#b84514;">${unlockNote}</p>` : ''}
      `;
      choicesBox.innerHTML = `
        <button type="button" class="btn btn-primary" id="story-continue-btn">Lanjut Melayani Angkringan</button>
      `;

      elModalRoot.querySelector('#story-continue-btn').addEventListener('click', () => {
        closeModal(true);
        renderStations();
      });
    });
  });
}

/* ==========================================================================
   MODAL 3: REKAP TUTUP MALAM (01:00 NOTA PEMBUKUAN + 2X REWARDED AD)
   ========================================================================== */
function openRecapModal(stats) {
  currentModal = 'recap';
  const totalNet = stats.grossRevenue + stats.perfectBonus + stats.tipBonus + stats.storyBonus;

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card paper-card" role="dialog" aria-modal="true" aria-label="Rekap Tutup Malam">
        <div class="modal-header">
          <div>
            <span class="shop-badge" style="background:#4f2c14;color:#fff7e8;">NOTA TUTUP 01:00</span>
            <h2 style="margin-top:4px;">Rekap Malam ke-${state.day}</h2>
          </div>
        </div>

        <table class="ledger-table">
          <tbody>
            <tr><td>Pelanggan Terlayani</td><td>${stats.servedCount} orang</td></tr>
            <tr><td>Pelanggan Terlewat</td><td>${stats.missedCount} orang</td></tr>
            <tr><td>Penjualan Menu</td><td>${formatRp(stats.grossRevenue)}</td></tr>
            <tr><td>Bonus Bakar Sempurna</td><td>+${formatRp(stats.perfectBonus)}</td></tr>
            <tr><td>Tip Suasana &amp; VIP</td><td>+${formatRp(stats.tipBonus)}</td></tr>
            <tr><td>Apresiasi Cerita Warga</td><td>+${formatRp(stats.storyBonus)}</td></tr>
            <tr class="ledger-total"><td><strong>Total Pemasukan Malam Ini</strong></td><td><strong>${formatRp(totalNet)}</strong></td></tr>
          </tbody>
        </table>

        ${
          !stats.doubledByAd && totalNet > 0
            ? `
            <div style="padding:11px 13px;border-radius:12px;background:#f3e1bc;border:1px solid #c99a5b;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div style="font-size:0.84rem;">
                <strong>${state.vipNoAds ? '👑 Bonus VIP 2x Omzet' : '📺 Bonus Iklan 2x Omzet'}</strong>
                <div>Tambah <strong>+${formatRp(totalNet)}</strong> langsung ke kas usaha!</div>
              </div>
              <button type="button" class="btn btn-success btn-sm" id="btn-double-recap">
                ${state.vipNoAds ? 'Klaim Instan (VIP)' : 'Tonton Iklan (5 dtk)'}
              </button>
            </div>
          `
            : ''
        }

        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <button type="button" class="btn btn-secondary" style="color:var(--ink);border-color:#9e7850;" id="recap-open-upgrades">
            🛠️ Beli Upgrade
          </button>
          <button type="button" class="btn btn-primary" id="recap-next-day" style="min-width:210px;">
            🌇 Lanjut Malam ke-${state.day + 1}
          </button>
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelector('#btn-double-recap')?.addEventListener('click', () => {
    showRewardedAd({
      isVip: state.vipNoAds,
      rewardTitle: 'Gandakan Pemasukan Malam Ini!',
      rewardDesc: `Tambahkan bonus +${formatRp(totalNet)} langsung ke kas angkringanmu.`,
      onReward: () => {
        stats.doubledByAd = true;
        state.cash += totalNet;
        state.totalEarnings += totalNet;
        saveState(state);
        audio.playPurchaseSuccess();
        showToast(`🎉 Bonus 2x Omzet +${formatRp(totalNet)} masuk ke kas!`, 'good');
        renderHud();
        openRecapModal(stats);
      },
    });
  });

  elModalRoot.querySelector('#recap-open-upgrades')?.addEventListener('click', () => {
    openUpgradesModal(false, true);
  });

  elModalRoot.querySelector('#recap-next-day')?.addEventListener('click', () => {
    audio.playClick();
    closeModal(false);
    game.prepareNextDay();
  });
}

/* ==========================================================================
   MODAL 4: UPGRADE GEROBAK
   ========================================================================== */
function openUpgradesModal(returnToPrep = false, returnToRecap = false) {
  if (game.phase === 'live') game.setPaused(true);
  currentModal = 'upgrades';

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Upgrade Gerobak Angkringan">
        <div class="modal-header">
          <div>
            <h2>🛠️ Upgrade Gerobak &amp; Peralatan</h2>
            <p class="station-sub" style="margin:3px 0 0;">Kas tersedia: <strong style="color:#9be0b1;">${formatRp(state.cash)}</strong></p>
          </div>
          <button type="button" class="modal-close" id="close-upgrades">✕</button>
        </div>

        <div class="shop-grid">
          ${UPGRADES.map((up) => {
            const lvl = state.upgrades[up.id] || 0;
            const maxed = lvl >= up.maxLevel;
            const cost = getUpgradeCost(up, lvl);
            const canBuy = !maxed && state.cash >= cost;
            return `
              <div class="shop-card">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <span style="font-size:1.45rem;">${up.icon}</span>
                    <span class="stock-pill">Lv ${lvl}/${up.maxLevel}</span>
                  </div>
                  <h4>${up.name}</h4>
                  <p>${up.desc}</p>
                  <p style="color:var(--amber-soft);margin-top:4px;font-weight:600;">${
                    maxed ? '✓ Sudah Maksimal' : up.effectText(lvl)
                  }</p>
                </div>
                <div class="shop-price-row">
                  <span class="price-tag">${maxed ? 'MAX' : formatRp(cost)}</span>
                  <button type="button" class="btn btn-primary btn-sm" data-buy-upgrade="${up.id}" ${
              !canBuy ? 'disabled' : ''
            }>${maxed ? 'Selesai' : 'Upgrade'}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelector('#close-upgrades').addEventListener('click', () => {
    if (returnToPrep) openPrepModal();
    else if (returnToRecap) openRecapModal(game.nightStats);
    else closeModal(true);
  });

  elModalRoot.querySelectorAll('[data-buy-upgrade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-buy-upgrade');
      const up = UPGRADES.find((u) => u.id === id);
      if (!up) return;
      const lvl = state.upgrades[id] || 0;
      const cost = getUpgradeCost(up, lvl);
      if (lvl >= up.maxLevel || state.cash < cost) return;

      state.cash -= cost;
      state.upgrades[id] = lvl + 1;
      if (id === 'grill_cast_iron' && game.phase !== 'live') {
        game.initGrillSlots();
      }
      saveState(state);
      audio.playPurchaseSuccess();
      showToast(`🛠️ ${up.name} naik ke Level ${lvl + 1}!`, 'good');
      renderStations();
      openUpgradesModal(returnToPrep, returnToRecap);
    });
  });
}

/* ==========================================================================
   MODAL 5: JURNAL CERITA WARGA & RESEP RAHASIA
   ========================================================================== */
function openStoriesJournalModal() {
  if (game.phase === 'live') game.setPaused(true);
  currentModal = 'journal';

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Jurnal Warga Malam">
        <div class="modal-header">
          <div>
            <h2>📖 Buku Cerita Warga Malam</h2>
            <p class="station-sub" style="margin:3px 0 0;">Bangun kedekatan pelanggan untuk membuka resep rahasia &amp; kesabaran ekstra.</p>
          </div>
          <button type="button" class="modal-close" id="close-journal">✕</button>
        </div>

        <div class="shop-grid">
          ${Object.values(CHARACTERS)
            .map((c) => {
              const hearts = Math.floor(state.hearts[c.id] || 0);
              const storyCount = STORY_CHAPTERS.filter(
                (s) => s.charId === c.id && state.completedStories.includes(s.id)
              ).length;
              return `
                <div class="shop-card">
                  <div style="display:flex;gap:10px;align-items:center;">
                    <img src="${c.avatar}" alt="${c.name}" style="width:56px;height:56px;border-radius:12px;object-fit:cover;border:2px solid var(--amber);" />
                    <div>
                      <h4 style="margin:0;">${c.name}</h4>
                      <div class="station-sub">${c.role}</div>
                      <div style="font-size:0.8rem;color:#ff9494;margin-top:2px;">❤️ Kedekatan Lv ${hearts}</div>
                    </div>
                  </div>
                  <p>${c.bio}</p>
                  <div class="station-sub">Bab cerita selesai: <strong>${storyCount}</strong></div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelector('#close-journal').addEventListener('click', () => closeModal(true));
}

/* ==========================================================================
   MODAL 6: TOKO PEMBELIAN (IAP), TEMA BARA EMAS, VOUCHER & RIWAYAT STRUK
   ========================================================================== */
function openShopModal(activeTab = 'iap', highlightId = null) {
  if (game.phase === 'live') game.setPaused(true);
  currentModal = 'shop';

  const modeBadge =
    APP_CONFIG.payment.mode === 'sandbox'
      ? 'MODE SANDBOX UJI COBA (Siap dihubungkan ke Midtrans / Stripe)'
      : `PAYMENT GATEWAY AKTIF: ${APP_CONFIG.payment.mode.toUpperCase()}`;

  let tabBody = '';

  if (activeTab === 'iap') {
    tabBody = `
      <div style="padding:8px 11px;border-radius:10px;background:rgba(245,166,35,0.12);border:1px solid rgba(245,166,35,0.28);font-size:0.77rem;color:var(--amber-soft);margin-bottom:12px;">
        🔒 ${modeBadge}
      </div>
      <div class="shop-grid">
        ${SHOP_PRODUCTS.map((p) => {
          const owned = p.oneTime && state.purchasedOneTime.includes(p.id);
          const isFocus = p.highlight || p.id === highlightId;
          return `
            <div class="shop-card ${isFocus ? 'highlight' : ''}">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:1.55rem;">${p.icon}</span>
                  ${p.badge ? `<span class="shop-badge">${p.badge}</span>` : ''}
                </div>
                <h4>${p.name}</h4>
                <p>${p.desc}</p>
              </div>
              <div class="shop-price-row">
                <span class="price-tag">${formatRp(p.priceIdr)}</span>
                <button type="button" class="btn btn-primary btn-sm" data-checkout-product="${p.id}" ${
            owned ? 'disabled' : ''
          }>${owned ? '✓ Dimiliki' : 'Beli Sekarang'}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (activeTab === 'gems') {
    tabBody = `
      <div style="margin-bottom:12px;font-size:0.86rem;">
        Saldo Bara Emas Anda: <strong style="color:var(--amber-soft);">💎 ${state.gems} Bara Emas</strong>
      </div>
      <div class="shop-grid">
        ${VISUAL_THEMES.map((t) => {
          const owned = state.unlockedThemes.includes(t.id);
          const active = state.activeTheme === t.id;
          return `
            <div class="shop-card ${active ? 'highlight' : ''}">
              <div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span style="width:16px;height:16px;border-radius:50%;background:${t.previewColor};display:inline-block;"></span>
                  <h4 style="margin:0;">Tema: ${t.name}</h4>
                </div>
                <p style="margin-top:5px;">${t.desc}</p>
              </div>
              <div class="shop-price-row">
                <span class="price-tag">${owned ? 'Dimiliki' : `💎 ${t.gemPrice}`}</span>
                <button type="button" class="btn ${active ? 'btn-success' : 'btn-primary'} btn-sm" data-theme-action="${
            t.id
          }" ${!owned && state.gems < t.gemPrice ? 'disabled' : ''}>
                  ${active ? '✓ Aktif' : owned ? 'Pakai Tema' : 'Beli Tema'}
                </button>
              </div>
            </div>
          `;
        }).join('')}

        <div class="shop-card">
          <div>
            <h4>💵 Tukar Modal Cepat</h4>
            <p>Tukar 15 Bara Emas menjadi <strong>Rp 65.000</strong> modal kas usaha angkringan.</p>
          </div>
          <div class="shop-price-row">
            <span class="price-tag">💎 15</span>
            <button type="button" class="btn btn-primary btn-sm" id="btn-gem-to-cash" ${
              state.gems < 15 ? 'disabled' : ''
            }>Tukar Kas</button>
          </div>
        </div>
      </div>
    `;
  } else {
    tabBody = `
      <div style="margin-bottom:14px;">
        <h4 style="margin:0 0 6px;color:var(--amber-soft);">🎁 Tukar Kode Voucher Promo</h4>
        <div class="voucher-row">
          <input id="voucher-input" type="text" class="text-input" placeholder="Coba kode: ANGKRINGAN2026" />
          <button type="button" class="btn btn-primary btn-sm" id="btn-claim-voucher">Klaim</button>
        </div>
        <div class="station-sub">Kode uji coba tersedia: <code>ANGKRINGAN2026</code> dan <code>KOPIJOSS</code>.</div>
      </div>

      <h4 style="margin:0 0 8px;color:var(--amber-soft);">🧾 Riwayat Transaksi Pembelian</h4>
      ${
        !state.transactions.length
          ? '<p class="station-sub">Belum ada riwayat pembelian. Semua struk pembelian digital tersimpan di sini.</p>'
          : `<div style="display:flex;flex-direction:column;gap:7px;">
              ${state.transactions
                .map(
                  (tx) => `
                <div style="padding:9px 11px;border-radius:10px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,224,175,0.14);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:0.8rem;">
                  <div>
                    <strong>${tx.productName}</strong>
                    <div class="station-sub">${tx.orderId} • ${tx.method.toUpperCase()} (${tx.mode})</div>
                  </div>
                  <div style="text-align:right;">
                    <strong style="color:var(--amber-soft);">${formatRp(tx.amountIdr)}</strong>
                    <div class="station-sub">${tx.date}</div>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>`
      }
    `;
  }

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Toko Pembelian dan VIP">
        <div class="modal-header">
          <div>
            <h2>🛍️ Toko Bara Emas &amp; VIP</h2>
            <p class="station-sub" style="margin:3px 0 0;">Dukung pengembangan game &amp; nikmati fitur bebas iklan atau tema eksklusif.</p>
          </div>
          <button type="button" class="modal-close" id="close-shop">✕</button>
        </div>

        <div class="tabs-row">
          <button type="button" class="tab-btn ${activeTab === 'iap' ? 'active' : ''}" data-shop-tab="iap">💳 Paket &amp; Top-Up</button>
          <button type="button" class="tab-btn ${activeTab === 'gems' ? 'active' : ''}" data-shop-tab="gems">🏮 Tema &amp; Tukar Bara</button>
          <button type="button" class="tab-btn ${activeTab === 'history' ? 'active' : ''}" data-shop-tab="history">🧾 Voucher &amp; Struk</button>
        </div>

        <div>${tabBody}</div>
      </div>
    </div>
  `;

  elModalRoot.querySelector('#close-shop').addEventListener('click', () => closeModal(true));

  elModalRoot.querySelectorAll('[data-shop-tab]').forEach((btn) => {
    btn.addEventListener('click', () => openShopModal(btn.getAttribute('data-shop-tab')));
  });

  elModalRoot.querySelectorAll('[data-checkout-product]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const prod = SHOP_PRODUCTS.find((p) => p.id === btn.getAttribute('data-checkout-product'));
      if (prod) openCheckoutModal(prod);
    });
  });

  elModalRoot.querySelectorAll('[data-theme-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const themeId = btn.getAttribute('data-theme-action');
      const theme = VISUAL_THEMES.find((t) => t.id === themeId);
      if (!theme) return;
      if (state.unlockedThemes.includes(themeId)) {
        state.activeTheme = themeId;
        applyThemeClass();
        saveState(state);
        audio.playClick();
        showToast(`🏮 Tema ${theme.name} diaktifkan!`, 'good');
      } else if (state.gems >= theme.gemPrice) {
        state.gems -= theme.gemPrice;
        state.unlockedThemes.push(themeId);
        state.activeTheme = themeId;
        applyThemeClass();
        saveState(state);
        audio.playPurchaseSuccess();
        showToast(`✨ Tema ${theme.name} berhasil dibeli & dipakai!`, 'good');
      }
      renderHud();
      openShopModal('gems');
    });
  });

  elModalRoot.querySelector('#btn-gem-to-cash')?.addEventListener('click', () => {
    if (state.gems < 15) return;
    state.gems -= 15;
    state.cash += 65000;
    saveState(state);
    audio.playCoin();
    showToast('💵 15 Bara Emas ditukar menjadi Rp 65.000!', 'good');
    renderHud();
    openShopModal('gems');
  });

  elModalRoot.querySelector('#btn-claim-voucher')?.addEventListener('click', () => {
    const input = elModalRoot.querySelector('#voucher-input');
    const code = (input?.value || '').trim().toUpperCase();
    const v = VOUCHER_CODES[code];
    if (!v) {
      showToast('Kode voucher tidak ditemukan.', 'warn');
      return;
    }
    if (state.claimedVouchers.includes(code)) {
      showToast('Kode voucher ini sudah pernah diklaim.', 'warn');
      return;
    }
    state.claimedVouchers.push(code);
    state.cash += v.cash;
    state.gems += v.gems;
    saveState(state);
    audio.playPurchaseSuccess();
    showToast(`🎁 ${v.label}: +${formatRp(v.cash)} & +${v.gems} Bara Emas!`, 'good');
    renderHud();
    openShopModal('history');
  });
}

function openCheckoutModal(product) {
  let selectedMethod = 'qris';

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" style="max-width:500px;" role="dialog" aria-modal="true" aria-label="Checkout Pembelian">
        <div class="modal-header">
          <div>
            <h2>💳 Konfirmasi Pembelian</h2>
            <p class="station-sub" style="margin:3px 0 0;">Pilih metode pembayaran yang Anda inginkan.</p>
          </div>
          <button type="button" class="modal-close" id="checkout-back">✕</button>
        </div>

        <div style="padding:12px 14px;border-radius:12px;background:rgba(255,245,224,0.06);border:1px solid rgba(245,166,35,0.3);display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-weight:800;">${product.icon} ${product.name}</div>
            <div class="station-sub">${product.desc}</div>
          </div>
          <div class="price-tag" style="white-space:nowrap;">${formatRp(product.priceIdr)}</div>
        </div>

        <div class="method-list" id="checkout-methods">
          ${PAYMENT_METHODS.map(
            (m, i) => `
            <button type="button" class="method-option ${i === 0 ? 'selected' : ''}" data-pay-method="${m.id}">
              <span>${m.icon}</span>
              <span>${m.label}</span>
            </button>
          `
          ).join('')}
        </div>

        <p class="station-sub" style="margin-bottom:14px;">
          ${
            APP_CONFIG.payment.mode === 'sandbox'
              ? 'Mode Sandbox: Transaksi ini adalah simulasi lokal tanpa memotong saldo asli. Ikuti PUBLISH_GUIDE.md untuk mengaktifkan Midtrans/Stripe produksi.'
              : 'Anda akan diarahkan ke jendela pembayaran aman terenkripsi.'
          }
        </p>

        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-ghost" id="checkout-cancel">Kembali</button>
          <button type="button" class="btn btn-primary" id="checkout-pay-now">
            Bayar ${formatRp(product.priceIdr)}
          </button>
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelector('#checkout-back').addEventListener('click', () => openShopModal('iap'));
  elModalRoot.querySelector('#checkout-cancel').addEventListener('click', () => openShopModal('iap'));

  elModalRoot.querySelectorAll('[data-pay-method]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMethod = btn.getAttribute('data-pay-method');
      elModalRoot.querySelectorAll('[data-pay-method]').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  const payBtn = elModalRoot.querySelector('#checkout-pay-now');
  payBtn.addEventListener('click', async () => {
    payBtn.disabled = true;
    payBtn.textContent = 'Memproses Pembayaran...';
    try {
      const receipt = await processPurchase(product, selectedMethod);
      if (receipt.ok) {
        applyProductRewards(state, product, receipt);
        applyThemeClass();
        saveState(state);
        updateBannerVisibility(state.vipNoAds);
        renderHud();
        audio.playPurchaseSuccess();
        showToast(formatReceiptSummary(product, receipt), 'good');
        openShopModal('history');
      }
    } catch (err) {
      payBtn.disabled = false;
      payBtn.textContent = `Bayar ${formatRp(product.priceIdr)}`;
      showToast(err.message || 'Pembayaran dibatalkan.', 'warn');
    }
  });
}

/* ==========================================================================
   MODAL 7: PENGATURAN, EXPORT/IMPORT SAVE & RESET
   ========================================================================== */
function openSettingsModal() {
  if (game.phase === 'live') game.setPaused(true);
  currentModal = 'settings';

  elModalRoot.innerHTML = `
    <div class="modal-backdrop">
      <div class="modal-card" style="max-width:480px;" role="dialog" aria-modal="true" aria-label="Pengaturan Game">
        <div class="modal-header">
          <h2>⚙️ Pengaturan &amp; Data Save</h2>
          <button type="button" class="modal-close" id="close-settings">✕</button>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:11px;background:rgba(255,255,255,0.05);">
            <span>Efek Suara &amp; Hujan</span>
            <button type="button" class="btn btn-secondary btn-sm" id="set-toggle-audio">
              ${state.settings.soundEnabled ? '🔊 Aktif' : '🔇 Nonaktif'}
            </button>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:11px;background:rgba(255,255,255,0.05);">
            <span>Cadangkan Progres (JSON)</span>
            <button type="button" class="btn btn-secondary btn-sm" id="set-export-save">⬇️ Unduh Save</button>
          </div>

          <div style="padding:10px 12px;border-radius:11px;background:rgba(217,79,79,0.12);border:1px solid rgba(217,79,79,0.3);display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:0.84rem;">Mulai ulang dari Malam ke-1</span>
            <button type="button" class="btn btn-ghost btn-sm" style="color:#ffb5b5;border-color:#d94f4f;" id="set-reset-save">Reset Progres</button>
          </div>

          <div class="station-sub" style="margin-top:4px;">
            Versi ${APP_CONFIG.version} • Status AdSense: <strong>${
    APP_CONFIG.adsense.enabled ? 'Aktif' : 'Mode Pratinjau'
  }</strong> • Pembayaran: <strong>${APP_CONFIG.payment.mode.toUpperCase()}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  elModalRoot.querySelector('#close-settings').addEventListener('click', () => closeModal(true));

  elModalRoot.querySelector('#set-toggle-audio').addEventListener('click', () => {
    state.settings.soundEnabled = !state.settings.soundEnabled;
    audio.setEnabled(state.settings.soundEnabled);
    saveState(state);
    renderHud();
    openSettingsModal();
  });

  elModalRoot.querySelector('#set-export-save').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `angkringan-save-malam-${state.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('💾 File cadangan save berhasil diunduh!', 'good');
  });

  elModalRoot.querySelector('#set-reset-save').addEventListener('click', () => {
    state = resetState();
    applyThemeClass();
    updateBannerVisibility(state.vipNoAds);
    initGameInstance();
    showToast('Progres direset ke Malam ke-1.');
    openPrepModal();
  });
}

/* ==========================================================================
   EVENT WIRING & BOOTSTRAP
   ========================================================================== */
function initGameInstance() {
  game = new AngkringanGame(state, {
    onRender: () => renderStations(),
    onTickRender: () => renderStageAndTick(),
    onToast: (msg, variant) => showToast(msg, variant),
    onOpenStory: (story) => openStoryModal(story),
    onNightEnd: (stats) => {
      renderStations();
      openRecapModal(stats);
    },
    onOpenPrep: () => openPrepModal(),
  });
  renderStations();
}

function wireEvents() {
  // Delegated clicks for kitchen stations
  elEtalaseList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-serve-etalase]');
    if (btn) game.serveEtalaseItem(btn.getAttribute('data-serve-etalase'));
  });

  elGrillPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-place-grill]');
    if (btn) game.placeOnGrill(btn.getAttribute('data-place-grill'));
  });

  elGrillBed.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-grill-slot]');
    if (btn) game.clickGrillSlot(Number(btn.getAttribute('data-grill-slot')));
  });

  document.getElementById('btn-fan-charcoal').addEventListener('click', () => game.fanCharcoal());

  elIngredientGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add-ing]');
    if (btn) game.addBrewIngredient(btn.getAttribute('data-add-ing'));
  });

  document.getElementById('btn-clear-cup').addEventListener('click', () => game.clearBrewCup());
  elBtnServeBrew.addEventListener('click', () => game.serveBrewedDrink());

  elWarmerList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-warmer-idx]');
    if (btn) game.serveFromWarmer(Number(btn.getAttribute('data-warmer-idx')));
  });

  // Emergency Restock (Rewarded Ad / VIP Instant)
  elBtnEmergency.addEventListener('click', () => {
    if (game.phase === 'live') game.setPaused(true);
    showRewardedAd({
      isVip: state.vipNoAds,
      rewardTitle: 'Restok Darurat Semua Bahan (+5)',
      rewardDesc: 'Dapatkan tambahan +5 stok untuk seluruh menu yang terbuka agar tidak kehabisan di tengah malam!',
      onReward: () => {
        game.applyEmergencyRestock();
        if (game.phase === 'live' && !currentModal) game.setPaused(false);
      },
      onCancel: () => {
        if (game.phase === 'live' && !currentModal) game.setPaused(false);
      },
    });
  });

  elBtnEndEarly.addEventListener('click', () => game.endNightEarly());

  // Top HUD buttons
  document.getElementById('btn-open-shop').addEventListener('click', () => openShopModal('iap'));
  document.getElementById('btn-open-upgrades').addEventListener('click', () => openUpgradesModal());
  document.getElementById('btn-open-stories').addEventListener('click', () => openStoriesJournalModal());
  document.getElementById('btn-open-settings').addEventListener('click', () => openSettingsModal());

  elBtnSound.addEventListener('click', () => {
    state.settings.soundEnabled = !state.settings.soundEnabled;
    audio.setEnabled(state.settings.soundEnabled);
    saveState(state);
    renderHud();
  });

  // Click on "Hapus Iklan (VIP)" inside AdSense preview dock
  document.getElementById('ad-banner-dock').addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-shop]');
    if (trigger) {
      openShopModal('iap', trigger.getAttribute('data-open-shop'));
    }
  });
}

// Boot app
audio.setEnabled(state.settings.soundEnabled);
applyThemeClass();
initAdSense(state.vipNoAds);
initGameInstance();
wireEvents();
openPrepModal();
