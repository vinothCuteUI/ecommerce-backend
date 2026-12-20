import type { ErrorRequestHandler, RequestHandler } from "express";
import mongoose from "mongoose";
import { HttpError } from "../utils/httpError.js";

/** 404 for any route that did not match. */
export const notFound: RequestHandler = (req, res) => {
    res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
};

/**
 * Central error handler. Express 5 forwards errors thrown in async handlers
 * here, so controllers don't need their own try/catch.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof HttpError) {
        res.status(err.status).json({ success: false, message: err.message });
        return;
    }

    if (err instanceof mongoose.Error.ValidationError) {
        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: Object.values(err.errors).map((e) => e.message),
        });
        return;
    }

    if (err instanceof mongoose.Error.CastError) {
        res.status(400).json({ success: false, message: `Invalid ${err.path}: ${String(err.value)}` });
        return;
    }

    if (err?.code === 11000) {
        res.status(409).json({
            success: false,
            message: "Duplicate value",
            fields: err.keyValue,
        });
        return;
    }

    // Errors from express itself, e.g. malformed JSON body
    if (typeof err?.status === "number" && err.expose) {
        res.status(err.status).json({ success: false, message: err.message });
        return;
    }

    console.error(err);
    res.status(500).json({ success: false, message: "Internal server error" });
};
