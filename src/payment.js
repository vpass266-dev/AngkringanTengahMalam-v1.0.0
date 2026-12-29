/**
 * PAYMENT & IN-APP PURCHASE ENGINE — ANGKRINGAN TENGAH MALAM
 * ---------------------------------------------------------
 * Mendukung 3 mode pembayaran lewat `APP_CONFIG.payment.mode`:
 * 1. 'sandbox'  : Checkout simulasi langsung (QRIS, GoPay, OVO, DANA, VA BCA/Mandiri) dengan struk lokal.
 * 2. 'midtrans' : Memanggil backend `/api/create-transaction` untuk membuat Midtrans Snap token.
 * 3. 'stripe'   : Memanggil backend `/api/create-transaction` untuk redirect Stripe Checkout.
 */

import { APP_CONFIG } from './config.js';
import { formatRp } from './state.js';

export const PAYMENT_METHODS = [
  { id: 'qris', label: 'QRIS (Semua E-Wallet & Bank)', icon: '📱' },
  { id: 'gopay', label: 'GoPay / ShopeePay', icon: '💚' },
  { id: 'dana', label: 'DANA / OVO', icon: '💙' },
  { id: 'va_bca', label: 'Virtual Account BCA / Mandiri', icon: '🏦' },
];

export const VOUCHER_CODES = {
  ANGKRINGAN2026: {
    code: 'ANGKRINGAN2026',
    label: 'Bonus Pembukaan Juragan',
    cash: 45000,
    gems: 25,
  },
  KOPIJOSS: {
    code: 'KOPIJOSS',
    label: 'Traktiran Bara Arang',
    cash: 25000,
    gems: 15,
  },
};

function generateOrderId(productId) {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ATM-${productId.slice(0, 4).toUpperCase()}-${ts}-${rnd}`;
}

/**
 * Menjalankan alur checkout produk IAP.
 * Mengembalikan Promise<{ ok, orderId, product, method, mode, message }>
 */
export async function processPurchase(product, methodId = 'qris') {
  const orderId = generateOrderId(product.id);
  const mode = APP_CONFIG.payment.mode;

  if (mode === 'midtrans' || mode === 'stripe') {
    const response = await fetch(APP_CONFIG.payment.apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId,
        productId: product.id,
        productName: product.name,
        amount: product.priceIdr,
        currency: APP_CONFIG.payment.currency,
        method: methodId,
        provider: mode,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gateway pembayaran gagal merespons (${response.status}): ${errText}`);
    }

    const payload = await response.json();

    if (mode === 'midtrans' && payload.snapToken && window.snap) {
      return new Promise((resolve, reject) => {
        window.snap.pay(payload.snapToken, {
          onSuccess: (res) =>
            resolve({
              ok: true,
              orderId: res.order_id || orderId,
              product,
              method: methodId,
              mode: 'midtrans',
            }),
          onPending: () => reject(new Error('Pembayaran menunggu penyelesaian di aplikasi Anda.')),
          onError: () => reject(new Error('Pembayaran gagal diproses oleh Midtrans.')),
          onClose: () => reject(new Error('Jendela pembayaran ditutup sebelum selesai.')),
        });
      });
    }

    if (mode === 'stripe' && payload.checkoutUrl) {
      window.location.href = payload.checkoutUrl;
      return { ok: false, redirecting: true, orderId };
    }

    throw new Error('Konfigurasi payment gateway belum lengkap. Periksa PUBLISH_GUIDE.md.');
  }

  // === MODE SANDBOX (Uji Coba Checkout Realistis) ===
  await new Promise((r) => setTimeout(r, 900));
  return {
    ok: true,
    orderId,
    product,
    method: methodId,
    mode: 'sandbox',
    timestamp: new Date().toISOString(),
  };
}

/**
 * Menerapkan hadiah produk yang telah dibeli ke state pemain.
 */
export function applyProductRewards(state, product, receipt) {
  const r = product.rewards || {};
  if (r.cash) state.cash += r.cash;
  if (r.gems) state.gems += r.gems;
  if (r.vipNoAds) state.vipNoAds = true;
  if (r.unlockTheme && !state.unlockedThemes.includes(r.unlockTheme)) {
    state.unlockedThemes.push(r.unlockTheme);
    state.activeTheme = r.unlockTheme;
  }
  if (product.oneTime && !state.purchasedOneTime.includes(product.id)) {
    state.purchasedOneTime.push(product.id);
  }
  state.transactions.unshift({
    orderId: receipt.orderId,
    productId: product.id,
    productName: product.name,
    amountIdr: product.priceIdr,
    method: receipt.method,
    mode: receipt.mode,
    date: new Date().toLocaleString('id-ID'),
  });
  if (state.transactions.length > 25) {
    state.transactions.length = 25;
  }
}

export function formatReceiptSummary(product, receipt) {
  return `Pembelian ${product.name} (${formatRp(product.priceIdr)}) berhasil! ID Struk: ${receipt.orderId}`;
}
