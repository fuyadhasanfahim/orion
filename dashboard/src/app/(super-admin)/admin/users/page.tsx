import type { Metadata } from "next";
import { UsersPage } from "./users-page";

export const metadata: Metadata = { title: "Users — Orion Admin" };

export default function Page() {
  return <UsersPage />;
}
