import { Router } from "express";
import { requireSession } from "../../middlewares/require-session.js";
import { getTenantContextHandler } from "./tenant.controller.js";

export const tenantRoutes: Router = Router();

tenantRoutes.get("/context", requireSession, getTenantContextHandler);
