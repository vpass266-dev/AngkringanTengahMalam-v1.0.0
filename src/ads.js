/**
 * GOOGLE ADSENSE & H5 GAMES REWARDED ADS MANAGER
 * ----------------------------------------------
 * - Memuat script Google AdSense otomatis saat `APP_CONFIG.adsense.enabled = true` & clientId valid.
 * - Menyediakan Preview Slot AdSense yang rapi & jujur saat masih mode pengembangan.
 * - Mendukung Google AdSense H5 Games Ads (`window.adBreak`) untuk Rewarded Ads,
 *   dengan simulator 5 detik otomatis saat belum live di domain terverifikasi.
 * - Menghormati status VIP Bebas Iklan (`state.vipNoAds === true`).
 */

import { APP_CONFIG, isAdSenseLive } from './config.js';

let scriptLoaded = false;

export function initAdSense(isVip) {
  updateBannerVisibility(isVip);

  if (isVip) return;

  if (isAdSenseLive() && !scriptLoaded) {
    scriptLoaded = true;
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      APP_CONFIG.adsense.clientId
    )}`;
    if (APP_CONFIG.adsense.useH5GamesAds) {
      script.setAttribute('data-ad-frequency-hint', '45s');
    }
    document.head.appendChild(script);

    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak = window.adConfig = function (o) {
      window.adsbygoogle.push(o);
    };
    window.adConfig({ preloadAdBreaks: 'on' });

    mountLiveAdSlot('adsense-bottom-slot', APP_CONFIG.adsense.slots.bottomBanner);
  } else {
    renderPreviewBanner('adsense-bottom-slot', 'Slot Banner Google AdSense (728×90 / Responsif Mobile)');
  }
}

export function updateBannerVisibility(isVip) {
  const dock = document.getElementById('ad-banner-dock');
  if (!dock) return;
  if (isVip) {
    dock.classList.add('hidden');
  } else {
    dock.classList.remove('hidden');
  }
}

function mountLiveAdSlot(containerId, slotId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = `
    <ins class="adsbygoogle"
      style="display:block;width:100%;min-height:60px;"
      data-ad-client="${APP_CONFIG.adsense.clientId}"
      data-ad-slot="${slotId}"
      data-ad-format="horizontal"
      data-full-width-responsive="true"></ins>
  `;
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch (e) {
    console.warn('AdSense push tertunda:', e);
  }
}

function renderPreviewBanner(containerId, label) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = `
    <div class="ad-preview-box">
      <div class="ad-preview-left">
        <span class="ad-tag">IKLAN • ADSENSE</span>
        <span class="ad-copy">${label} — Aktifkan di <code>src/config.js</code> saat publikasi</span>
      </div>
      <button type="button" class="ad-remove-link" data-open-shop="vip_no_ads">Hapus Iklan (VIP)</button>
    </div>
  `;
}

/**
 * Menampilkan Rewarded Ad (Iklan Berhadiah Opsional).
 * - Jika pengguna VIP Bebas Iklan -> Hadiah langsung cair instan tanpa menunggu!
 * - Jika AdSense H5 Games Ads aktif -> Memanggil `window.adBreak({ type: 'reward', ... })`.
 * - Jika mode Preview/Development -> Membuka modal simulator iklan 5 detik.
 */
export function showRewardedAd({ isVip, rewardTitle, rewardDesc, onReward, onCancel }) {
  if (isVip) {
    onReward?.({ instantVip: true });
    return;
  }

  if (isAdSenseLive() && typeof window.adBreak === 'function') {
    window.adBreak({
      type: 'reward',
      name: rewardTitle || 'angkringan_reward',
      beforeReward: (showAdFn) => showAdFn(),
      adDismissed: () => onCancel?.(),
      adViewed: () => onReward?.({ fromAdSense: true }),
    });
    return;
  }

  // Fallback Simulator Iklan Reward (Mode Development / Sebelum Domain Live)
  openSimulatedRewardModal({ rewardTitle, rewardDesc, onReward, onCancel });
}

function openSimulatedRewardModal({ rewardTitle, rewardDesc, onReward, onCancel }) {
  const existing = document.getElementById('reward-ad-modal');
  if (existing) existing.remove();

  const duration = APP_CONFIG.adsense.demoRewardDurationSec || 5;
  let remaining = duration;

  const modal = document.createElement('div');
  modal.id = 'reward-ad-modal';
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-card ad-sim-card" role="dialog" aria-modal="true" aria-label="Simulasi Iklan Rewarded">
      <div class="ad-sim-header">
        <span class="ad-tag">ADSENSE H5 REWARDED PREVIEW</span>
        <span id="ad-sim-timer" class="ad-sim-timer">Tunggu ${remaining} dtk...</span>
      </div>
      <div class="ad-sim-body">
        <div class="ad-sim-art">🏮</div>
        <h3>${rewardTitle}</h3>
        <p>${rewardDesc}</p>
        <div class="ad-sim-progress-track">
          <div id="ad-sim-bar" class="ad-sim-progress-bar" style="width:0%"></div>
        </div>
        <p class="ad-sim-note">
          Mode pratinjau lokal. Saat dipublikasikan dengan Google AdSense H5 Games Ads aktif,
          iklan video sponsor asli akan tampil di sini.
        </p>
      </div>
      <div class="ad-sim-actions">
        <button id="ad-sim-cancel" type="button" class="btn btn-ghost">Batal</button>
        <button id="ad-sim-claim" type="button" class="btn btn-primary" disabled>
          Klaim Hadiah (${remaining}s)
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const timerEl = modal.querySelector('#ad-sim-timer');
  const barEl = modal.querySelector('#ad-sim-bar');
  const claimBtn = modal.querySelector('#ad-sim-claim');
  const cancelBtn = modal.querySelector('#ad-sim-cancel');

  const interval = setInterval(() => {
    remaining -= 1;
    const pct = Math.min(100, ((duration - remaining) / duration) * 100);
    barEl.style.width = `${pct}%`;

    if (remaining <= 0) {
      clearInterval(interval);
      timerEl.textContent = 'Hadiah Siap Diklaim!';
      claimBtn.disabled = false;
      claimBtn.textContent = 'Klaim Hadiah Sekarang';
    } else {
      timerEl.textContent = `Tunggu ${remaining} dtk...`;
      claimBtn.textContent = `Klaim Hadiah (${remaining}s)`;
    }
  }, 1000);

  cancelBtn.addEventListener('click', () => {
    clearInterval(interval);
    modal.remove();
    onCancel?.();
  });

  claimBtn.addEventListener('click', () => {
    clearInterval(interval);
    modal.remove();
    onReward?.({ simulated: true });
  });
}
