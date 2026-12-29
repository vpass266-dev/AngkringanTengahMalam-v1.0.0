# Panduan Install File `.apk` (Android) & Build `.ipa` (iOS)

## 1. Install `.apk` di HP Android (Langsung Siap Pakai!)
File APK asli yang sudah dikompilasi dan ditandatangani (APK Signature v2 & v3) tersedia di:
- `dist/AngkringanTengahMalam-v1.0.0.apk`

**Cara install di HP Android:**
1. Salin file `AngkringanTengahMalam-v1.0.0.apk` ke HP Android Anda.
2. Tap file `.apk` tersebut → jika diminta, aktifkan **"Izinkan instalasi dari sumber ini / Unknown Sources"**.
3. Tap **Install** → Buka! Aplikasi otomatis berjalan **Landscape layar penuh**, **100% offline**, dengan **musik & efek suara aktif** serta menu **Toko VIP & Donasi**.

---

## 2. Cara Mendapatkan & Install `.ipa` di iPhone (Gratis Tanpa Mac!)
Karena Apple mewajibkan **macOS + Xcode** untuk mengompilasi binary native ARM64 iOS (tidak dapat dibuat langsung di server Linux), proyek iOS native Swift (`ios-app/`) dan skrip build otomatis macOS (`.github/workflows/build-ios-ipa.yml`) sudah disiapkan:

1. Upload folder `angkringan-tengah-malam` ke repositori **GitHub** Anda (gratis).
2. Buka tab **Actions** di GitHub → pilih workflow **Build iOS IPA (Angkringan Tengah Malam)** → klik **Run workflow**.
3. Tunggu ±2 menit hingga selesai, lalu unduh file **`AngkringanTengahMalam-v1.0.0.ipa`** di bagian *Artifacts*.
4. Install `.ipa` ke iPhone menggunakan salah satu cara berikut:
   - **Gratis (Sideload via PC/Mac):** Gunakan **Sideloadly** atau **AltStore / SideStore** (cukup login Apple ID gratis, bisa langsung install ke iPhone).
   - **Resmi App Store / TestFlight:** Buka proyek `ios-app/` di Xcode dengan akun Apple Developer, aktifkan Signing, lalu *Archive → Distribute*.

> **Alternatif Paling Praktis di iPhone (Tanpa Sideload 7 Hari):** Deploy versi web-nya gratis ke Vercel/Netlify, buka di **Safari iPhone**, lalu tap tombol **Share → Add to Home Screen** — langsung jadi ikon aplikasi layar penuh dengan suara lengkap dan tidak pernah kedaluwarsa!
