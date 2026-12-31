// Cloudflare Pages Function: GET /feeds/meta-products.xml
// Dynamic Meta Commerce Manager (Facebook & Instagram Shops / Advantage+ Catalog Ads)
// RSS 2.0 XML Product Feed with variant-level items grouped by g:item_group_id.
//
// ID alignment contract:
// - g:id = variant.id (or product.id if product has no active variants)
// - g:item_group_id = product.id
// - Matches Meta Pixel content_ids and OpenGraph product:retailer_item_id 1:1.

interface Env {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
}

const DEFAULT_SUPABASE_URL = 'https://udbwhvszzocltandpgoy.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVkYndodnN6em9jbHRhbmRwZ295Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgzNTk4MjUsImV4cCI6MjEwMzkzNTgyNX0.3MwB_CqrelAkQZv1pYG-4c059dqMAK8g036QAkprK-E';
const DOMAIN = 'https://tanoah.com';

function escapeXml(unsafe: string | number | null | undefined): string {
  if (unsafe === null || unsafe === undefined) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function toAbsoluteUrl(url: string | null | undefined, fallback: string): string {
  if (!url) return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `${DOMAIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function normalizeGender(gender?: string | null): 'female' | 'male' | 'unisex' {
  const g = (gender || '').toLowerCase();
  if (g === 'men' || g === 'male') return 'male';
  if (g === 'unisex') return 'unisex';
  return 'female';
}

function isStandardValue(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim().toLowerCase();
  return v !== '' && v !== 'standard' && v !== 'default' && v !== 'one size' && v !== 'none';
}

function pickVariantImage(product: any, variant: any, fallbackImg: string): string {
  const images: any[] = Array.isArray(product.images) ? product.images : [];
  if (variant) {
    if (variant.color_image_url) {
      return toAbsoluteUrl(variant.color_image_url, fallbackImg);
    }
    const byVariantId = images.find((img) => img.variant_id && img.variant_id === variant.id);
    if (byVariantId?.image_url) {
      return toAbsoluteUrl(byVariantId.image_url, fallbackImg);
    }
    if (variant.color_name) {
      const colorLower = String(variant.color_name).trim().toLowerCase();
      const byColor = images.find(
        (img) => img.color_name && String(img.color_name).trim().toLowerCase() === colorLower
      );
      if (byColor?.image_url) {
        return toAbsoluteUrl(byColor.image_url, fallbackImg);
      }
    }
  }
  const primary = images.find((img) => img.is_primary)?.image_url || images[0]?.image_url;
  return toAbsoluteUrl(primary, fallbackImg);
}

function formatPriceAmount(value: number): string {
  return Number.isFinite(value) && value >= 0 ? value.toFixed(2) : '0.00';
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const supabaseUrl = context.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseKey = context.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
  const defaultFallbackImg = `${DOMAIN}/Assets/brand/tanoah-social-share.jpg`;

  let itemsXml = '';

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/products?status=eq.active&select=*,images:product_images(*),variants:product_variants(*)&order=updated_at.desc`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      }
    );

    if (res.ok) {
      const products = (await res.json()) as any[];
      products.forEach((p) => {
        const link = `${DOMAIN}/products/${p.slug}`;
        const baseTitle = p.title || p.seo_title || 'TANOAH Garment';
        const rawDesc =
          p.seo_description ||
          p.short_description ||
          p.description ||
          `Shop ${baseTitle} by TANOAH. Luxury handcrafted women's designer wear.`;
        const description = stripHtml(rawDesc).substring(0, 5000);
        const brand = p.brand || 'TANOAH';
        const gender = normalizeGender(p.gender);
        const material = p.structured_attributes?.fabric || '';
        const productImages: any[] = Array.isArray(p.images) ? p.images : [];
        const fallbackImg = toAbsoluteUrl(
          productImages.find((img) => img.is_primary)?.image_url || productImages[0]?.image_url,
          defaultFallbackImg
        );

        const activeVariants = (Array.isArray(p.variants) ? p.variants : []).filter(
          (v: any) => v.is_active !== false
        );

        // Emit one <item> per active variant; fallback to product-level if none exist
        const entries = activeVariants.length > 0 ? activeVariants : [null];

        entries.forEach((variant: any) => {
          const itemId = variant?.id || p.id;
          const groupId = p.id;
          const imgUrl = pickVariantImage(p, variant, fallbackImg);

          const additionalImgs = productImages
            .map((img) => toAbsoluteUrl(img.image_url, ''))
            .filter((u) => u && u !== imgUrl)
            .filter((u, idx, arr) => arr.indexOf(u) === idx)
            .slice(0, 5);

          const additionalImagesXml = additionalImgs
            .map((addUrl) => `\n      <g:additional_image_link>${escapeXml(addUrl)}</g:additional_image_link>`)
            .join('');

          const titleParts: string[] = [baseTitle];
          if (variant) {
            const detailParts: string[] = [];
            if (isStandardValue(variant.color_name)) detailParts.push(variant.color_name.trim());
            if (isStandardValue(variant.size)) detailParts.push(variant.size.trim());
            if (detailParts.length > 0) titleParts.push(`- ${detailParts.join(' / ')}`);
          }
          const title = titleParts.join(' ').substring(0, 200);

          const regularPriceNum = Number(
            variant?.compare_at_price ??
              p.compare_at_price ??
              variant?.price ??
              p.base_price ??
              0
          );
          const candidateCurrentNum = Number(
            variant?.sale_price ??
              variant?.price ??
              p.sale_price ??
              p.base_price ??
              0
          );

          const hasDiscount =
            Number.isFinite(candidateCurrentNum) &&
            candidateCurrentNum > 0 &&
            Number.isFinite(regularPriceNum) &&
            regularPriceNum > candidateCurrentNum;

          const priceValue = hasDiscount ? regularPriceNum : candidateCurrentNum;
          const salePriceValue = hasDiscount ? candidateCurrentNum : null;

          const inStock = variant
            ? (variant.stock_quantity ?? 0) > 0
            : false;
          const availability = inStock ? 'in stock' : 'out of stock';
          const sku = variant?.sku || `TAN-${String(p.slug || p.id).toUpperCase()}`;
          const gtin = variant?.barcode ? String(variant.barcode).trim() : '';
          const identifierExists = gtin ? 'yes' : 'no';

          itemsXml += `
    <item>
      <g:id>${escapeXml(itemId)}</g:id>
      <g:item_group_id>${escapeXml(groupId)}</g:item_group_id>
      <g:title>${escapeXml(title)}</g:title>
      <g:description>${escapeXml(description)}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(imgUrl)}</g:image_link>${additionalImagesXml}
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      <g:price>${formatPriceAmount(priceValue)} INR</g:price>${
        salePriceValue !== null ? `\n      <g:sale_price>${formatPriceAmount(salePriceValue)} INR</g:sale_price>` : ''
      }
      <g:brand>${escapeXml(brand)}</g:brand>
      <g:mpn>${escapeXml(sku)}</g:mpn>${
        gtin ? `\n      <g:gtin>${escapeXml(gtin)}</g:gtin>` : ''
      }
      <g:identifier_exists>${identifierExists}</g:identifier_exists>
      <g:gender>${gender}</g:gender>
      <g:age_group>adult</g:age_group>${
        variant?.color_name ? `\n      <g:color>${escapeXml(variant.color_name)}</g:color>` : ''
      }${
        variant?.size ? `\n      <g:size>${escapeXml(variant.size)}</g:size>` : ''
      }${
        material ? `\n      <g:material>${escapeXml(material)}</g:material>` : ''
      }
      <g:google_product_category>Apparel &amp; Accessories &gt; Clothing</g:google_product_category>
      <g:shipping>
        <g:country>IN</g:country>
        <g:service>Standard</g:service>
        <g:price>0.00 INR</g:price>
      </g:shipping>
    </item>`;
        });
      });
    }
  } catch (err) {
    console.error('Error generating Meta Product Feed:', err);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>TANOAH Meta Commerce Manager Product Feed</title>
    <link>${DOMAIN}</link>
    <description>Variant-level handcrafted luxury clothing catalog for Meta Commerce Manager, Facebook &amp; Instagram Shops, and Advantage+ Catalog Ads.</description>${itemsXml}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=7200',
    },
  });
};
