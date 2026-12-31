/**
 * Unified Analytics Engine for TANOAH
 * - Google Analytics 4 (GA4): G-532HY0E88B
 * - Meta (Facebook) Pixel: 1773333861029478
 *
 * Provides production-grade, type-safe tracking for SPA route changes,
 * custom interactions, GA4 Enhanced E-commerce, and Meta Commerce Manager
 * catalog-matched events.
 *
 * Catalog ID Contract:
 * - Meta content_ids use variant.id (falling back to product.id), matching
 *   /feeds/meta-products.xml <g:id> and OpenGraph product:retailer_item_id 1:1.
 */

import { Product, ProductVariant, CartItem } from '@/types';

export const GA_MEASUREMENT_ID = 'G-532HY0E88B';
export const META_PIXEL_ID = '1773333861029478';

// Type definitions for Google's gtag and Meta's fbq interfaces
declare global {
  interface Window {
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
    fbq?: (...args: any[]) => void;
    _fbq?: any;
    __metaInitialPageViewTracked?: boolean;
  }
}

/**
 * Checks whether gtag is loaded and available on the window object
 */
export function isGtagAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.gtag === 'function';
}

/**
 * Checks whether Meta Pixel (fbq) is loaded and available on the window object
 */
export function isFbqAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.fbq === 'function';
}

/**
 * Resolves the effective unit price for a product/variant
 */
function resolveItemPrice(product: any, variant?: any): number {
  const raw =
    variant?.sale_price ??
    variant?.price ??
    variant?.price_override ??
    product?.sale_price ??
    product?.base_price ??
    0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Resolves the canonical catalog content ID for Meta Commerce Manager matching.
 * Matches <g:id> in /feeds/meta-products.xml and product:retailer_item_id.
 */
export function getMetaContentId(product: any, variant?: any): string {
  return String(
    variant?.id ||
      product?.variant_id ||
      product?.id ||
      product?.product_id ||
      variant?.sku ||
      'ITEM'
  );
}

/**
 * Resolves product category name safely
 */
function resolveCategoryName(product: any): string {
  if (typeof product?.category === 'object' && product?.category?.name) {
    return product.category.name;
  }
  if (typeof product?.category === 'string') {
    return product.category;
  }
  return product?.category_name || 'Apparel';
}

/**
 * Formats a catalog product and variant into a Google Analytics item payload
 */
function formatGAItem(product: Product, variant?: ProductVariant, quantity: number = 1) {
  const price = resolveItemPrice(product, variant);
  return {
    item_id: variant?.sku || product.id,
    item_name: product.title,
    item_brand: product.brand || 'TANOAH',
    item_category: resolveCategoryName(product),
    item_variant: variant ? `${variant.color_name} / ${variant.size}` : undefined,
    price,
    quantity: Number(quantity),
  };
}

export interface TrackPageViewOptions {
  /** Skip Meta Pixel PageView when index.html already fired the initial load event */
  skipMeta?: boolean;
}

/**
 * Track virtual page views in React Router SPA
 * Captures dynamic page titles and complete route paths with query parameters
 */
export function trackPageView(path: string, title?: string, options?: TrackPageViewOptions) {
  if (isGtagAvailable()) {
    try {
      const pageTitle = title || document.title || 'TANOAH';
      const pageLocation = window.location.href;

      window.gtag!('event', 'page_view', {
        page_title: pageTitle,
        page_location: pageLocation,
        page_path: path,
        send_to: GA_MEASUREMENT_ID,
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[GA4] trackPageView error:', error);
      }
    }
  }

  if (!options?.skipMeta && isFbqAvailable()) {
    try {
      window.fbq!('track', 'PageView');
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[Meta Pixel] trackPageView error:', error);
      }
    }
  }
}

/**
 * Track custom user engagement events
 */
export function trackEvent(eventName: string, params: Record<string, any> = {}) {
  if (isGtagAvailable()) {
    try {
      window.gtag!('event', eventName, params);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn(`[GA4] trackEvent (${eventName}) error:`, error);
      }
    }
  }
}

/**
 * E-commerce: Product detail view (GA4 view_item + Meta ViewContent)
 */
export function trackViewItem(product: Product, variant?: ProductVariant) {
  if (!product) return;

  const price = resolveItemPrice(product, variant);
  const categoryName = resolveCategoryName(product);

  if (isGtagAvailable()) {
    try {
      const gaItem = formatGAItem(product, variant, 1);
      window.gtag!('event', 'view_item', {
        currency: 'INR',
        value: price,
        items: [gaItem],
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[GA4] trackViewItem error:', error);
      }
    }
  }

  if (isFbqAvailable()) {
    try {
      const contentId = getMetaContentId(product, variant);
      window.fbq!('track', 'ViewContent', {
        content_ids: [contentId],
        contents: [{ id: contentId, quantity: 1, item_price: price }],
        content_name: product.title,
        content_category: categoryName,
        content_type: 'product',
        value: price,
        currency: 'INR',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[Meta Pixel] ViewContent error:', error);
      }
    }
  }
}

/**
 * E-commerce: Item added to shopping bag (GA4 add_to_cart + Meta AddToCart)
 */
export function trackAddToCart(product: Product, variant: ProductVariant, quantity: number = 1) {
  if (!product || !variant) return;

  const qty = Number(quantity) || 1;
  const unitPrice = resolveItemPrice(product, variant);
  const totalValue = unitPrice * qty;

  if (isGtagAvailable()) {
    try {
      const gaItem = formatGAItem(product, variant, qty);
      window.gtag!('event', 'add_to_cart', {
        currency: 'INR',
        value: totalValue,
        items: [gaItem],
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[GA4] trackAddToCart error:', error);
      }
    }
  }

  if (isFbqAvailable()) {
    try {
      const contentId = getMetaContentId(product, variant);
      window.fbq!('track', 'AddToCart', {
        content_ids: [contentId],
        contents: [{ id: contentId, quantity: qty, item_price: unitPrice }],
        content_name: product.title,
        content_category: resolveCategoryName(product),
        content_type: 'product',
        value: totalValue,
        currency: 'INR',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[Meta Pixel] AddToCart error:', error);
      }
    }
  }
}

/**
 * GA4 Enhanced E-commerce: Item removed from bag (remove_from_cart)
 * (No Meta standard equivalent event.)
 */
export function trackRemoveFromCart(product: Product, variant?: ProductVariant, quantity: number = 1) {
  if (!isGtagAvailable() || !product) return;

  try {
    const gaItem = formatGAItem(product, variant, quantity);
    window.gtag!('event', 'remove_from_cart', {
      currency: 'INR',
      items: [gaItem],
    });
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn('[GA4] trackRemoveFromCart error:', error);
    }
  }
}

/**
 * E-commerce: Initiated checkout flow (GA4 begin_checkout + Meta InitiateCheckout)
 */
export function trackBeginCheckout(items: CartItem[], totalAmount: number) {
  if (!items || items.length === 0) return;

  const value = Number(totalAmount) || 0;

  if (isGtagAvailable()) {
    try {
      const gaItems = items.map((item) => formatGAItem(item.product, item.variant, item.quantity));
      window.gtag!('event', 'begin_checkout', {
        currency: 'INR',
        value,
        items: gaItems,
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[GA4] trackBeginCheckout error:', error);
      }
    }
  }

  if (isFbqAvailable()) {
    try {
      const contents = items.map((item) => ({
        id: getMetaContentId(item.product, item.variant),
        quantity: Number(item.quantity) || 1,
        item_price: resolveItemPrice(item.product, item.variant),
      }));
      const numItems = contents.reduce((sum, entry) => sum + entry.quantity, 0);

      window.fbq!('track', 'InitiateCheckout', {
        content_ids: contents.map((entry) => entry.id),
        contents,
        content_type: 'product',
        num_items: numItems,
        value,
        currency: 'INR',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[Meta Pixel] InitiateCheckout error:', error);
      }
    }
  }
}

/**
 * E-commerce: Completed purchase transaction (GA4 purchase + Meta Purchase)
 * Includes sessionStorage deduplication and Meta eventID = orderId to prevent
 * duplicate conversions on page refresh and stay ready for future CAPI parity.
 */
export function trackPurchase(
  orderId: string,
  totalAmount: number,
  items: any[],
  taxAmount: number = 0,
  shippingAmount: number = 0
) {
  if (!orderId) return;

  const dedupKey = `tanoah_tracked_purchase_${orderId}`;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage?.getItem(dedupKey)) {
      return;
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }

  const value = Number(totalAmount) || 0;
  let dispatched = false;

  if (isGtagAvailable()) {
    try {
      const gaItems = (items || []).map((item) => {
        const product = item.product || item;
        const variant = item.variant;
        const price = item.price ?? resolveItemPrice(product, variant);

        return {
          item_id: variant?.sku || product?.sku || item.product_id || item.id || 'ITEM',
          item_name: product?.title || item.title || 'Apparel Item',
          item_brand: product?.brand || 'TANOAH',
          item_category: resolveCategoryName(product),
          item_variant: variant ? `${variant.color_name} / ${variant.size}` : undefined,
          price: Number(price),
          quantity: Number(item.quantity || 1),
        };
      });

      window.gtag!('event', 'purchase', {
        transaction_id: orderId,
        value,
        currency: 'INR',
        tax: Number(taxAmount),
        shipping: Number(shippingAmount),
        items: gaItems,
      });
      dispatched = true;
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[GA4] trackPurchase error:', error);
      }
    }
  }

  if (isFbqAvailable()) {
    try {
      const contents = (items || []).map((item) => {
        const product = item.product || item;
        const variant = item.variant;
        const qty = Number(item.quantity || 1);
        const unitPrice = Number(item.price ?? resolveItemPrice(product, variant));
        const id = getMetaContentId(
          item.product || { id: item.product_id || item.id },
          variant || (item.variant_id ? { id: item.variant_id } : undefined)
        );
        return {
          id,
          quantity: qty,
          item_price: unitPrice,
        };
      });
      const numItems = contents.reduce((sum, entry) => sum + entry.quantity, 0);

      window.fbq!(
        'track',
        'Purchase',
        {
          content_ids: contents.map((entry) => entry.id),
          contents,
          content_type: 'product',
          num_items: numItems,
          value,
          currency: 'INR',
        },
        { eventID: orderId }
      );
      dispatched = true;
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[Meta Pixel] Purchase error:', error);
      }
    }
  }

  if (dispatched) {
    try {
      window.sessionStorage?.setItem(dedupKey, '1');
    } catch {
      // Ignore storage access errors
    }
  }
}

/**
 * Site Search Event (GA4 search + Meta Search)
 */
export function trackSearch(searchTerm: string) {
  const trimmed = searchTerm?.trim();
  if (!trimmed) return;

  if (isGtagAvailable()) {
    try {
      window.gtag!('event', 'search', {
        search_term: trimmed,
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[GA4] trackSearch error:', error);
      }
    }
  }

  if (isFbqAvailable()) {
    try {
      window.fbq!('track', 'Search', {
        search_string: trimmed,
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('[Meta Pixel] Search error:', error);
      }
    }
  }
}
