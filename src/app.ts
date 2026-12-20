import express from "express";
import cors from "cors";
import helmet from "helmet";
import logger from "./middleware/logger.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import productRoutes from "./routes/product.routes.js";

const app = express();

app.use(helmet());
app.use(
    cors({
        origin: process.env.CLIENT_URL,
        credentials: true,
    })
);
app.use(express.json());
app.use(logger);

app.use("/api/product", productRoutes);

// Must come after all routes
app.use(notFound);
app.use(errorHandler);

export default app;
