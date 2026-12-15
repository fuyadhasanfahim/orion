import { RequestMethod, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import type { TenantScopedRequest } from "../middlewares/require-tenant-context.js";

export function controllerRoutes(controller: { prototype: object }) {
    return Object.values(Object.getOwnPropertyDescriptors(controller.prototype)).flatMap(
        ({ value: handler }) => {
            if (typeof handler !== "function") return [];
            const method = Reflect.getMetadata(METHOD_METADATA, handler) as
                RequestMethod | undefined;
            if (method === undefined) return [];

            return [
                {
                    method: RequestMethod[method]?.toLowerCase(),
                    path:
                        "/" +
                        String(Reflect.getMetadata(PATH_METADATA, handler)).replace(/^\//, ""),
                    guards: (Reflect.getMetadata(GUARDS_METADATA, handler) ??
                        []) as (new () => CanActivate)[],
                },
            ];
        },
    );
}

export async function runRouteGuards(
    guards: (new () => CanActivate)[],
    access: TenantScopedRequest["tenant"]["access"],
): Promise<void> {
    const context = {
        switchToHttp: () => ({
            getRequest: () => ({ tenant: { organizationId: "test", access } }),
            getResponse: () => ({}),
        }),
    } as ExecutionContext;

    for (const Guard of guards) {
        await new Guard().canActivate(context);
    }
}
