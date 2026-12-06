import { Dashboard } from "@/features/dashboard/dashboard";
import { moduleMetadata } from "@/lib/module-metadata";

export const generateMetadata = moduleMetadata("dashboard");

export default function Page() {
  return <Dashboard />;
}
