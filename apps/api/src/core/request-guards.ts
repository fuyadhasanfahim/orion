import { mixin, UseGuards, type CanActivate, type ExecutionContext } from "@nestjs/common";
import type { Request, Response } from "express";

type RequestCheck = (req: Request, res: Response) => void | Promise<void>;

export function UseRequestGuards(...checks: RequestCheck[]) {
    class RequestGuard implements CanActivate {
        async canActivate(context: ExecutionContext): Promise<boolean> {
            const http = context.switchToHttp();
            const req = http.getRequest<Request>();
            const res = http.getResponse<Response>();

            for (const check of checks) {
                await check(req, res);
            }
            return true;
        }
    }

    return UseGuards(mixin(RequestGuard));
}
