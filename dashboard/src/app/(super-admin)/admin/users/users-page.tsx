"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { PageError } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { useDebouncedValue } from "@/hooks/use-debounced-value";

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
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

const roleLabel = (role: string) => role.charAt(0) + role.slice(1).toLowerCase();

export function UsersPage() {
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const debounced = useDebouncedValue(search.trim(), 300);
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["platform", "users", debounced, page],
    queryFn: () =>
      api.get<Page<PlatformUser>>(
        `/api/platform/users?${new URLSearchParams({ page: String(page), ...(debounced ? { search: debounced } : {}) })}`,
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
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
        onClear={() => setSearch("")}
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
                      <Badge variant="info">Super Admin</Badge>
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
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.pagination.total} users</span>
            <Pagination page={page} pageCount={data.pagination.totalPages} onPageChange={setPage} />
          </div>
        </>
      )}
    </div>
  );
}
