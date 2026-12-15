import pinoHttp from "pino-http";
import { logger } from "../core/logger.js";

export const requestLogger = pinoHttp({ logger });
