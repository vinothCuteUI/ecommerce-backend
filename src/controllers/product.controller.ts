import type { RequestHandler } from "express";
import ProductModel from "../models/product.model.js";
import { SIZES, type Product, type Size } from "../types/product.js";
import { HttpError } from "../utils/httpError.js";

// Errors thrown here are handled by middleware/errorHandler.ts (Express 5
// forwards rejected promises automatically).

/** Fields a client may send; the server controls the rest. */
type ProductInput = Omit<
    Product,
    "_id" | "rating" | "reviewCount" | "isActive" | "createdAt" | "updatedAt"
>;

const ALLOWED_FIELDS = [
    "brand",
    "title",
    "gender",
    "category",
    "color",
    "colorName",
    "images",
    "price",
    "mrp",
    "currency",
    "offer",
    "variants",
    "soldBy",
    "returnDays",
] as const satisfies readonly (keyof ProductInput)[];

const SORT_OPTIONS = {
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
} as const;

const productNotFound = () => new HttpError(404, "Product not found");

// ---------- helpers ----------

/** Copy only allowed fields that are present in the body. */
const pickProductFields = (body: unknown): Partial<ProductInput> => {
    if (!body || typeof body !== "object") return {};
    const source = body as Record<string, unknown>;
    return Object.fromEntries(
        ALLOWED_FIELDS.filter((field) => Object.hasOwn(source, field)).map((field) => [field, source[field]])
    ) as Partial<ProductInput>;
};

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Read a query param as a trimmed string ("" when missing or repeated). */
const queryString = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const isSize = (value: unknown): value is Size => SIZES.includes(value as Size);

const parsePrice = (value: unknown, name: string): number | undefined => {
    const raw = queryString(value);
    if (!raw) return undefined;
    const price = Number(raw);
    if (!Number.isFinite(price) || price < 0) {
        throw new HttpError(400, `Invalid ${name}`);
    }
    return price;
};

// ---------- handlers ----------

/**
 * GET /list
 * Query: page, limit, search, category, brand, minPrice, maxPrice,
 *        size, inStock=true, isActive=true|false, sort
 */
export const getProducts: RequestHandler = async (req, res) => {
    const { query } = req;
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 12));

    const filter: Record<string, unknown> = {
        isActive: queryString(query.isActive) !== "false",
    };

    const search = queryString(query.search);
    if (search) {
        const regex = new RegExp(escapeRegex(search), "i");
        filter.$or = [{ title: regex }, { brand: regex }];
    }

    const category = queryString(query.category);
    if (category) filter.category = category;

    const brand = queryString(query.brand);
    if (brand) filter.brand = brand;

    const minPrice = parsePrice(query.minPrice, "minPrice");
    const maxPrice = parsePrice(query.maxPrice, "maxPrice");
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
        throw new HttpError(400, "minPrice cannot be greater than maxPrice");
    }
    if (minPrice !== undefined || maxPrice !== undefined) {
        filter.price = {
            ...(minPrice !== undefined && { $gte: minPrice }),
            ...(maxPrice !== undefined && { $lte: maxPrice }),
        };
    }

    const size = queryString(query.size).toUpperCase();
    if (size && !isSize(size)) {
        throw new HttpError(400, `Invalid size. Use one of: ${SIZES.join(", ")}`);
    }
    const inStockOnly = queryString(query.inStock) === "true";
    if (size) {
        filter.variants = { $elemMatch: { size, ...(inStockOnly && { stock: { $gt: 0 } }) } };
    } else if (inStockOnly) {
        filter["variants.stock"] = { $gt: 0 };
    }

    const sortKey = queryString(query.sort);
    const sort = sortKey in SORT_OPTIONS ? SORT_OPTIONS[sortKey as keyof typeof SORT_OPTIONS] : SORT_OPTIONS.newest;

    const [products, totalProducts] = await Promise.all([
        ProductModel.find(filter)
            .sort(sort)
            .skip((page - 1) * limit)
            .limit(limit),
        ProductModel.countDocuments(filter),
    ]);

    res.json({
        success: true,
        data: products,
        pagination: {
            currentPage: page,
            limit,
            totalProducts,
            totalPages: Math.ceil(totalProducts / limit),
            hasNextPage: page * limit < totalProducts,
            hasPreviousPage: page > 1,
        },
    });
};

/** GET /:id */
export const getProductById: RequestHandler = async (req, res) => {
    const product = await ProductModel.findById(req.params.id);
    if (!product) throw productNotFound();
    res.json({ success: true, data: product });
};

/** GET /sku/:sku: find the product that owns a SKU. */
export const getProductBySku: RequestHandler = async (req, res) => {
    const sku = String(req.params.sku).trim().toUpperCase();
    const product = await ProductModel.findOne({ "variants.sku": sku });
    if (!product) throw new HttpError(404, `No product with SKU ${sku}`);

    const variant = product.variants.find((v) => v.sku === sku);
    res.json({ success: true, data: product, variant });
};

/** POST /create */
export const createProduct: RequestHandler = async (req, res) => {
    // SKUs, rating, reviewCount, isActive and timestamps are filled in by the model.
    const product = await ProductModel.create(pickProductFields(req.body));
    res.status(201).json({ success: true, data: product, message: "Product created successfully" });
};

/** PATCH /:id: update only the fields sent. */
export const updateProduct: RequestHandler = async (req, res) => {
    const updates = pickProductFields(req.body);
    if (Object.keys(updates).length === 0) {
        throw new HttpError(400, "No valid fields provided for update");
    }

    // Load + save (not findByIdAndUpdate) so validators and SKU generation run.
    const product = await ProductModel.findById(req.params.id);
    if (!product) throw productNotFound();
    product.set(updates);
    await product.save();

    res.json({ success: true, data: product, message: "Product updated successfully" });
};

/** PUT /:id: replace every client-editable field (missing ones are cleared). */
export const replaceProduct: RequestHandler = async (req, res) => {
    const product = await ProductModel.findById(req.params.id);
    if (!product) throw productNotFound();

    const input = pickProductFields(req.body);
    for (const field of ALLOWED_FIELDS) {
        product.set(field, input[field]);
    }
    await product.save();

    res.json({ success: true, data: product, message: "Product replaced successfully" });
};

/** Validate the body of PATCH /:id/stock. */
const parseStockBody = (body: unknown) => {
    const { sku, size, stock, change } = (body ?? {}) as Record<string, unknown>;

    if (sku !== undefined && (typeof sku !== "string" || !sku.trim())) {
        throw new HttpError(400, "'sku' must be a non-empty string");
    }
    if (size !== undefined && !isSize(size)) {
        throw new HttpError(400, `Invalid size. Use one of: ${SIZES.join(", ")}`);
    }
    if (sku === undefined && size === undefined) {
        throw new HttpError(400, "Send 'sku' or 'size' to choose which item to update");
    }

    const hasStock = stock !== undefined;
    if (hasStock === (change !== undefined)) {
        throw new HttpError(400, "Send either 'stock' or 'change', not both");
    }
    if (hasStock && !(Number.isInteger(stock) && (stock as number) >= 0)) {
        throw new HttpError(400, "'stock' must be a whole number >= 0");
    }
    if (!hasStock && !(Number.isInteger(change) && change !== 0)) {
        throw new HttpError(400, "'change' must be a non-zero whole number");
    }

    return {
        sku: sku?.trim().toUpperCase(),
        size: size as Size | undefined,
        stock: stock as number | undefined,
        change: change as number | undefined,
    };
};

/**
 * PATCH /:id/stock
 * Pick the item by `sku` or `size`, then either:
 *   { "sku": "URBA-VEST-BLAC-1A2B3C-M", "stock": 10 }  set the stock
 *   { "size": "M", "change": -2 }                      add/remove (never below 0)
 * Setting stock for a size the product doesn't have yet adds that size.
 */
export const updateStock: RequestHandler = async (req, res) => {
    const { sku, size, stock, change } = parseStockBody(req.body);

    const product = await ProductModel.findById(req.params.id);
    if (!product) throw productNotFound();

    const variant = product.variants.find((v) => (sku ? v.sku === sku : v.size === size));
    const label = sku ? `SKU ${sku}` : `size ${size}`;

    // New size: add it (SKU is generated unless one was sent).
    if (!variant) {
        if (!size || stock === undefined) {
            throw new HttpError(404, `${label} not found on this product`);
        }
        product.variants.push({ size, stock, ...(sku && { sku }) });
        await product.save();
        res.json({ success: true, data: product, message: `Size ${size} added` });
        return;
    }

    // Existing size: one atomic update. When removing stock, the filter only
    // matches if enough is left, so two orders can't oversell the last item.
    const match =
        change !== undefined && change < 0
            ? { size: variant.size, stock: { $gte: -change } }
            : { size: variant.size };
    const update =
        stock !== undefined
            ? { $set: { "variants.$.stock": stock } }
            : { $inc: { "variants.$.stock": change } };

    const updated = await ProductModel.findOneAndUpdate(
        { _id: product._id, variants: { $elemMatch: match } },
        update,
        { new: true }
    );
    if (!updated) throw new HttpError(409, `Not enough stock for ${label}`);

    res.json({ success: true, data: updated, message: "Stock updated successfully" });
};

/** DELETE /:id */
export const deleteProduct: RequestHandler = async (req, res) => {
    const product = await ProductModel.findByIdAndDelete(req.params.id);
    if (!product) throw productNotFound();
    res.json({ success: true, message: "Product deleted successfully" });
};
