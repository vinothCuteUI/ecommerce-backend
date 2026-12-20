/** Uppercase letters/digits only, cut to `length` characters. */
const codePart = (value: string, length: number) =>
    value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, length) || "X";

/** SKUs are uppercase letters, digits and dashes. */
export const SKU_PATTERN = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;

interface SkuSource {
    _id: { toString(): string };
    brand: string;
    category: string;
    color: string;
}

/**
 * Build a SKU as BRAND-CATEGORY-COLOR-ID-SIZE, e.g. URBA-VEST-BLAC-1A2B3C-XS.
 * The last 6 characters of the product id keep two similar products
 * (same brand, category and color) from getting the same SKU.
 */
export const buildSku = (product: SkuSource, size: string): string =>
    [
        codePart(product.brand, 4),
        codePart(product.category, 4),
        codePart(product.color, 4),
        product._id.toString().slice(-6).toUpperCase(),
        size,
    ].join("-");
