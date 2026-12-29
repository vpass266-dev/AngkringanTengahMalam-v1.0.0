# Panduan Publikasi, Google AdSense & Pembelian (IAP)
## Game: **Angkringan Tengah Malam**

Proyek ini sudah disusun agar siap langsung di-deploy sebagai aplikasi web & PWA (bisa di-install ke layar utama HP Android/iOS) serta siap didaftarkan ke **Google AdSense** dan **Midtrans / Stripe**.

---

## 1. Cara Publikasi ke Internet (Gratis & Cepat)

### Opsi A — Vercel (Paling Mudah + Mendukung `/api/create-transaction.js`)
1. Unggah folder `angkringan-tengah-malam` ke repositori GitHub Anda.
2. Buka [vercel.com](https://vercel.com), klik **Add New Project**, lalu pilih repositori tersebut.
3. Klik **Deploy** (tidak perlu build command karena berbasis HTML/CSS/ES Modules murni).
4. Sambungkan domain kustom Anda (misalnya `angkringanmalam.com`) di menu **Settings → Domains**.

### Opsi B — Netlify / Cloudflare Pages
- Drag-and-drop folder `angkringan-tengah-malam` ke Netlify Drop atau sambungkan via GitHub.
- File konfigurasi `netlify.toml` sudah tersedia.

---

## 2. Cara Mengaktifkan Google AdSense

Semua syarat dasar kelayakan AdSense sudah disiapkan di proyek ini:
- Halaman editorial & panduan (`about.html`)
- Kebijakan Privasi dengan klausul Cookie Google AdSense (`privacy.html`)
- Syarat & Ketentuan (`terms.html`)
- File `ads.txt`, `robots.txt`, dan `sitemap.xml`
- Posisi banner non-intrusif (di bawah area gameplay agar tidak melanggar kebijakan *accidental clicks*)

### Langkah Aktivasi:
1. Daftarkan domain situs Anda di [Google AdSense](https://www.google.com/adsense/).
2. Setelah mendapatkan **Publisher ID** (contoh: `ca-pub-1234567890123456`):
   - Edit file `ads.txt`, ganti `pub-0000000000000000` dengan ID Anda.
   - Edit file `src/config.js`:
     ```js
     adsense: {
       enabled: true,
       clientId: 'ca-pub-1234567890123456',
       slots: {
         bottomBanner: 'ID_UNIT_IKLAN_BANNER_ANDA',
         recapBanner: 'ID_UNIT_IKLAN_REKAP_ANDA',
       },
       useH5GamesAds: true,
     }
     ```
3. Untuk iklan berhadiah (*Restok Darurat* & *2x Omzet Malam*), daftar juga ke program **Google AdSense H5 Games Ads** dari dashboard AdSense Anda. Modul `src/ads.js` sudah memakai standar resmi `window.adBreak({ type: 'reward', ... })`.

---

## 3. Cara Mengaktifkan Pembelian Sungguhan (QRIS / GoPay / DANA / VA)

Saat ini game berjalan di **mode `sandbox`** sehingga Anda bisa langsung menguji seluruh alur checkout, pembayaran, struk, dan membuka **VIP Bebas Iklan** tanpa memotong saldo asli.

Untuk mengaktifkan pembayaran uang asli di Indonesia dengan **Midtrans Snap**:
1. Buat akun di [midtrans.com](https://midtrans.com) dan ambil **Client Key** & **Server Key** Anda.
2. Di dashboard hosting (misalnya Vercel → **Settings → Environment Variables**), tambahkan:
   - `MIDTRANS_SERVER_KEY` = `Mid-server-...` (atau `SB-Mid-server-...` untuk uji coba)
   - `MIDTRANS_IS_PRODUCTION` = `true` (atau `false` saat testing Midtrans Sandbox)
3. Tambahkan script Midtrans Snap di `<head>` pada `index.html`:
   ```html
   <script src="https://app.midtrans.com/snap/snap.js" data-client-key="CLIENT_KEY_ANDA"></script>
   ```
4. Ubah `src/config.js`:
   ```js
   payment: {
     mode: 'midtrans',
     apiEndpoint: '/api/create-transaction',
     midtransClientKey: 'CLIENT_KEY_ANDA',
     midtransIsProduction: true,
     currency: 'IDR',
   }
   ```
5. Deploy ulang! Kini tombol **Beli Sekarang** di *Toko Bara Emas & VIP* akan memunculkan pop-up pembayaran QRIS, GoPay, OVO, DANA, dan Virtual Account sungguhan.

> **Tips Keamanan Produksi:** Harga katalog sudah divalidasi di sisi server (`SERVER_CATALOG` di `api/create-transaction.js`). Untuk versi skala besar dengan login multi-perangkat, tambahkan webhook Midtrans + database akun (misalnya Firestore / Supabase) untuk menyimpan kepemilikan VIP di cloud.
