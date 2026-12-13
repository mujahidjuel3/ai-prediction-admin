import { AlertsView } from "@/components/alerts/alerts-view";
import { getCurrentUser } from "@/lib/auth";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Early Warning Alerts" };

export default async function AlertsPage() {
  const user = await getCurrentUser();
  return <AlertsView role={user?.role ?? null} />;
}
