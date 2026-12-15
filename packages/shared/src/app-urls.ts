const merchantOrigin = process.env.NEXT_PUBLIC_MERCHANT_URL ?? "http://localhost:3000";
const adminOrigin = process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001";

export function merchantUrl(pathname: string) {
  return new URL(pathname, merchantOrigin).href;
}

export function adminUrl(pathname: string) {
  return new URL(pathname, adminOrigin).href;
}
