/**
 * KONFIGURASI TERPUSAT — ANGKRINGAN TENGAH MALAM
 * ---------------------------------------------
 * Ubah file ini sebelum publikasi ke domain produksi untuk mengaktifkan:
 * 1. Google AdSense (Banner & Rewarded H5 Games Ads)
 * 2. Payment Gateway (Midtrans Snap / Stripe / Sandbox Uji Coba)
 */

export const APP_CONFIG = {
  gameName: 'Angkringan Tengah Malam',
  version: '1.0.0',
  siteUrl: 'https://angkringan-tengah-malam.example.com',
  supportEmail: 'halo@angkringan-tengah-malam.example.com',

  /**
   * GOOGLE ADSENSE CONFIGURATION
   * - Ganti `enabled: true` dan masukkan Publisher ID (`ca-pub-...`) dari dashboard AdSense Anda.
   * - Saat `clientId` kosong atau masih placeholder, game berjalan dalam mode "Preview Slot AdSense"
   *   agar Anda bisa melihat posisi iklan dan menguji alur Rewarded Ad tanpa melanggar kebijakan AdSense.
   */
  adsense: {
    enabled: false, // Ubah ke true saat sudah punya akun Google AdSense yang disetujui
    clientId: 'ca-pub-XXXXXXXXXXXXXXXX',
    slots: {
      bottomBanner: '1234567890', // Ad Unit ID untuk banner bawah non-intrusif
      recapBanner: '0987654321',  // Ad Unit ID untuk layar Rekap Tutup Malam
    },
    useH5GamesAds: true, // Gunakan Google AdSense H5 Games Ads (adBreak) untuk iklan reward
    demoRewardDurationSec: 5, // Durasi simulasi iklan reward pada mode preview/sandbox
  },

  /**
   * PAYMENT / IN-APP PURCHASE CONFIGURATION
   * - 'sandbox'  : Mode uji coba langsung (simulasi QRIS / e-Wallet / VA dengan struk otomatis)
   * - 'midtrans' : Hubungkan ke serverless endpoint `/api/create-transaction` (Midtrans Snap)
   * - 'stripe'   : Hubungkan ke serverless endpoint `/api/create-transaction` (Stripe Checkout)
   */
  payment: {
    mode: 'sandbox', // 'sandbox' | 'midtrans' | 'stripe'
    apiEndpoint: '/api/create-transaction',
    midtransClientKey: '', // Isi Midtrans Client Key jika memakai mode 'midtrans'
    midtransIsProduction: false,
    currency: 'IDR',
  },
};

export function isAdSenseLive() {
  return (
    APP_CONFIG.adsense.enabled &&
    Boolean(APP_CONFIG.adsense.clientId) &&
    !APP_CONFIG.adsense.clientId.includes('XXXX')
  );
}
