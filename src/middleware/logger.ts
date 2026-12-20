import type { RequestHandler } from "express";

const logger: RequestHandler = (req, res, next) => {
  console.log(
    `${req.method} ${req.originalUrl} - ${new Date().toISOString()}`
  );
  next();
};

export default logger;