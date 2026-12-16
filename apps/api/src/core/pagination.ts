import { z } from "zod";

const listPageSchema = z.object({
    page: z.coerce.number().int().min(1).max(10_000_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(20),
});

export type ListPage = z.infer<typeof listPageSchema>;
type ListWindow = { skip?: number; take?: number };

export function optionalListPage(query: Record<string, unknown>): ListPage | undefined {
    if (query.page === undefined && query.pageSize === undefined) return undefined;
    return listPageSchema.parse(query);
}

export async function listWindow<T>(
    page: ListPage | undefined,
    legacyLimit: number | undefined,
    find: (window: ListWindow) => Promise<T[]>,
    count: () => Promise<number>,
) {
    if (!page) return { rows: await find({ take: legacyLimit }), pagination: undefined };

    const total = await count();
    const totalPages = Math.max(1, Math.ceil(total / page.pageSize));
    const current = Math.min(page.page, totalPages);
    const rows = await find({ skip: (current - 1) * page.pageSize, take: page.pageSize });
    return { rows, pagination: { page: current, pageSize: page.pageSize, total, totalPages } };
}
