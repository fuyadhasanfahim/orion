"use client";

import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { Card } from "@orion/ui/card";
import { Badge } from "@orion/ui/badge";
import { Button } from "@orion/ui/button";
import { SearchInput } from "@orion/ui/search-input";
import { TablePagination, useTablePagination, type PageMeta } from "@orion/ui/pagination";
import { Skeleton } from "@orion/ui/skeleton";
import { PageError } from "@orion/ui/alert";
import { EmptyState } from "@orion/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@orion/ui/table";
import { api } from "@orion/shared/api/client";
import { useDebouncedValue } from "@orion/shared/hooks/use-debounced-value";

interface PlatformUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  platformRole: "USER" | "SUPER_ADMIN";
  createdAt: string;
  hotels: { id: string; name: string; role: string }[];
}

interface Page<T> {
  data: T[];
  pagination: PageMeta;
}

const roleLabel = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

export function UsersPage() {
  const table = useTablePagination();
  const { page, pageSize, params, setFilters } = table;
  const search = (params.get("search") ?? "").slice(0, 200);
  const debounced = useDebouncedValue(search.trim(), 300);
  const { data, isLoading, isError, isFetching, refetch, isPlaceholderData } = useQuery({
    queryKey: ["platform", "users", debounced, page, pageSize],
    queryFn: () =>
      api.get<Page<PlatformUser>>(
        `/api/platform/users?${new URLSearchParams({ page: String(page), pageSize: String(pageSize), ...(debounced ? { search: debounced } : {}) })}`,
      ),
    placeholderData: (previous) => previous,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Users</h1>
        <p className="text-sm text-muted-foreground">Every account on the platform and the hotels it works at.</p>
      </div>

      <SearchInput
        className="max-w-sm"
        placeholder="Search name or email"
        value={search}
        loading={isFetching && !isLoading}
        maxLength={200}
          onChange={(e) => setFilters({ search: e.target.value }, true)}
        onClear={() => setFilters({ search: null })}
      />

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : isError || !data ? (
        <Card className="p-6">
          <PageError
            description="Couldn't load users."
            action={
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </Card>
      ) : data.data.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<Users />} title="No users found" description="Try another search." />
        </Card>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Hotels</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <p className="font-medium text-foreground">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </TableCell>
                  <TableCell>
                    {u.platformRole === "SUPER_ADMIN" ? (
                      <Badge variant="info">Admin</Badge>
                    ) : u.hotels.length === 0 ? (
                      <span className="text-muted-foreground">No hotel yet</span>
                    ) : (
                      <ul className="space-y-0.5 text-sm">
                        {u.hotels.map((h) => (
                          <li key={h.id}>
                            {h.name} <span className="text-xs text-muted-foreground">· {roleLabel(h.role)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.emailVerified ? "success" : "warning"}>
                      {u.emailVerified ? "Verified" : "Email not verified"}
                    </Badge>
                  </TableCell>
                  <TableCell>{new Date(u.createdAt).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
      <TablePagination state={table} meta={data?.pagination} busy={isPlaceholderData} />
    </div>
  );
}
