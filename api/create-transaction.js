/**
 * SERVERLESS PAYMENT ENDPOINT (Vercel / Node.js)
 * ----------------------------------------------
 * Jalur: POST /api/create-transaction
 * Mendukung Midtrans Snap (QRIS, GoPay, OVO, DANA, VA) dan Stripe Checkout.
 *
 * Environment Variables yang dibutuhkan di Vercel / Hosting:
 * - Untuk Midtrans:
 *   MIDTRANS_SERVER_KEY=SB-Mid-server-xxxx (atau Mid-server-xxxx untuk produksi)
 *   MIDTRANS_IS_PRODUCTION=false (ubah ke true saat produksi)
 * - Untuk Stripe:
 *   STRIPE_SECRET_KEY=sk_live_xxxx
 *   PUBLIC_SITE_URL=https://domain-anda.com
 */

const SERVER_CATALOG = {
  vip_no_ads: { name: 'Paket VIP Bebas Iklan', priceIdr: 29000 },
  starter_pack: { name: 'Paket Modal Juragan Baru', priceIdr: 15000 },
  gems_50: { name: 'Kantong 50 Bara Emas', priceIdr: 9000 },
  gems_180: { name: 'Peti 180 Bara Emas', priceIdr: 25000 },
  gems_450: { name: 'Harta Karun 450 Bara Emas', priceIdr: 55000 },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { orderId, productId, provider = 'midtrans' } = req.body || {};
    const product = SERVER_CATALOG[productId];

    if (!product || !orderId) {
      return res.status(400).json({ error: 'Produk atau orderId tidak valid.' });
    }

    // === 1. MIDTRANS SNAP (Rekomendasi untuk Indonesia: QRIS, GoPay, DANA, VA) ===
    if (provider === 'midtrans') {
      const serverKey = process.env.MIDTRANS_SERVER_KEY;
      if (!serverKey) {
        return res.status(500).json({
          error: 'MIDTRANS_SERVER_KEY belum diatur di Environment Variables server.',
        });
      }

      const isProd = process.env.MIDTRANS_IS_PRODUCTION === 'true';
      const endpoint = isProd
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

      const authHeader = 'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');
      const midtransRes = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: orderId,
            gross_amount: product.priceIdr,
          },
          item_details: [
            {
              id: productId,
              price: product.priceIdr,
              quantity: 1,
              name: product.name,
            },
          ],
        }),
      });

      const data = await midtransRes.json();
      if (!midtransRes.ok) {
        return res.status(midtransRes.status).json({ error: data });
      }

      return res.status(200).json({
        orderId,
        snapToken: data.token,
        redirectUrl: data.redirect_url,
      });
    }

    // === 2. STRIPE CHECKOUT (Internasional / Kartu Kredit) ===
    if (provider === 'stripe') {
      const stripeKey = process.env.STRIPE_SECRET_KEY;
      const siteUrl = process.env.PUBLIC_SITE_URL || 'http://localhost:3000';
      if (!stripeKey) {
        return res.status(500).json({
          error: 'STRIPE_SECRET_KEY belum diatur di Environment Variables server.',
        });
      }

      const params = new URLSearchParams();
      params.append('mode', 'payment');
      params.append('success_url', `${siteUrl}/index.html?paid=${encodeURIComponent(productId)}&order=${encodeURIComponent(orderId)}`);
      params.append('cancel_url', `${siteUrl}/index.html?canceled=1`);
      params.append('line_items[0][price_data][currency]', 'idr');
      params.append('line_items[0][price_data][unit_amount]', String(product.priceIdr * 100));
      params.append('line_items[0][price_data][product_data][name]', product.name);
      params.append('line_items[0][quantity]', '1');

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const session = await stripeRes.json();
      if (!stripeRes.ok) {
        return res.status(stripeRes.status).json({ error: session });
      }

      return res.status(200).json({
        orderId,
        checkoutUrl: session.url,
      });
    }

    return res.status(400).json({ error: 'Provider pembayaran tidak dikenal.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal Server Error' });
  }
}
