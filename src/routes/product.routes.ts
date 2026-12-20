import { Router } from "express";
import {
    createProduct,
    deleteProduct,
    getProductById,
    getProductBySku,
    getProducts,
    replaceProduct,
    updateProduct,
    updateStock,
} from "../controllers/product.controller.js";

const router = Router();

router.get("/list", getProducts);
router.post("/create", createProduct);
router.get("/sku/:sku", getProductBySku);

router.get("/:id", getProductById);
router.put("/:id", replaceProduct);
router.patch("/:id", updateProduct);
router.patch("/:id/stock", updateStock);
router.delete("/:id", deleteProduct);

export default router;
