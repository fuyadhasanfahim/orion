import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";

// Development-only route: confirms the dashboard can reach the Express
// backend through the API client. Forced dynamic so `next build` never tries
// to call the backend at build time.
export const dynamic = "force-dynamic";

interface HealthResponse {
  status: string;
  uptime: number;
}

export default async function HealthCheckPage() {
  let result:
    | { ok: true; data: HealthResponse }
    | { ok: false; message: string };

  try {
    const data = await api.get<HealthResponse>("/health");
    result = { ok: true, data };
  } catch (error) {
    result = {
      ok: false,
      message: error instanceof ApiError ? error.message : "Could not reach the backend",
    };
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Backend connectivity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">GET /health</span>
            <Badge variant={result.ok ? "success" : "destructive"}>
              {result.ok ? "Connected" : "Unreachable"}
            </Badge>
          </div>
          <pre className="rounded-lg bg-surface-muted p-3 text-xs text-muted-foreground">
            {result.ok ? JSON.stringify(result.data, null, 2) : result.message}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
