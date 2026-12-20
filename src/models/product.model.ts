import { Schema, model } from "mongoose";
import { GENDERS, SIZES, type SizeStock } from "../types/product.js";
import { buildSku, SKU_PATTERN } from "../utils/sku.js";

const hasNoDuplicates = (values: string[]) => new Set(values).size === values.length;

const offerSchema = new Schema(
    {
        bestPrice: { type: Number, required: true, min: 0 },
        couponCode: { type: String, required: true, trim: true },
        couponDiscount: { type: Number, required: true, min: 0 },
    },
    { _id: false }
);

const variantSchema = new Schema(
    {
        /** Filled in by the pre-validate hook below when not sent. */
        sku: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            maxlength: 40,
            match: [SKU_PATTERN, "SKU may only contain letters, digits and dashes"],
        },
        size: { type: String, required: true, enum: SIZES },
        stock: {
            type: Number,
            required: true,
            min: 0,
            default: 0,
            validate: { validator: Number.isInteger, message: "Stock must be a whole number" },
        },
    },
    { _id: false }
);

const productSchema = new Schema(
    {
        brand: { type: String, required: true, trim: true },
        title: { type: String, required: true, trim: true },
        gender: { type: String, required: true, enum: GENDERS },
        /** Filter slug, e.g. 'tshirts' */
        category: { type: String, required: true, trim: true },
        /** Filter slug, e.g. 'grey' */
        color: { type: String, required: true, trim: true },
        /** Display name, e.g. 'Charcoal Gray' */
        colorName: { type: String, required: true, trim: true },
        /** images[0] is the thumbnail */
        images: { type: [String], default: [] },

        price: { type: Number, required: true, min: 0 },
        mrp: { type: Number, min: 0 },
        /** ISO 4217 code */
        currency: { type: String, default: "INR" },
        offer: { type: offerSchema },

        /** One entry per size, e.g. [{ sku: 'URBA-VEST-BLAC-1A2B3C-M', size: 'M', stock: 10 }] */
        variants: {
            type: [variantSchema],
            validate: [
                {
                    validator: (v: SizeStock[]) => v.length > 0,
                    message: "At least one size is required",
                },
                {
                    validator: (v: SizeStock[]) => hasNoDuplicates(v.map((x) => x.size)),
                    message: "Each size can only appear once",
                },
                {
                    validator: (v: SizeStock[]) => hasNoDuplicates(v.map((x) => x.sku)),
                    message: "Each SKU can only appear once",
                },
            ],
        },

        rating: { type: Number, default: 0, min: 0, max: 5 },
        reviewCount: { type: Number, default: 0, min: 0 },

        soldBy: { type: String, required: true, trim: true },
        returnDays: { type: Number, required: true, min: 0 },
        isActive: { type: Boolean, default: true },
    },
    {
        timestamps: true,
        id: false,
        toJSON: { virtuals: true, versionKey: false },
        toObject: { virtuals: true },
        virtuals: {
            totalStock: {
                get(this: { variants: SizeStock[] }) {
                    return this.variants.reduce((sum, v) => sum + v.stock, 0);
                },
            },
            inStock: {
                get(this: { variants: SizeStock[] }) {
                    return this.variants.some((v) => v.stock > 0);
                },
            },
            outOfStockSizes: {
                get(this: { variants: SizeStock[] }) {
                    return this.variants.filter((v) => v.stock === 0).map((v) => v.size);
                },
            },
        },
    }
);

/** Give every variant without a SKU a generated one (runs on create and save). */
productSchema.pre("validate", function () {
    for (const variant of this.variants) {
        if (!variant.sku && variant.size) {
            variant.sku = buildSku(this, variant.size);
        }
    }
});

// SKUs are unique across all products. The partial filter skips old
// products that have no SKUs yet, so they don't collide as null.
productSchema.index(
    { "variants.sku": 1 },
    { unique: true, partialFilterExpression: { "variants.sku": { $exists: true } } }
);
productSchema.index({ category: 1 });
productSchema.index({ brand: 1 });
productSchema.index({ price: 1 });
productSchema.index({ createdAt: -1 });

const ProductModel = model("Product", productSchema);

export default ProductModel;
