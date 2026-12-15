import { BrandPanel } from "@orion/ui/auth/brand-panel";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-5">
      <div className="flex items-center justify-center px-6 py-12 sm:px-10 lg:col-span-2">
        <div className="w-full max-w-md">{children}</div>
      </div>
      <div className="h-full lg:col-span-3">
        <BrandPanel year={new Date().getFullYear()} admin />
      </div>
    </div>
  );
}
