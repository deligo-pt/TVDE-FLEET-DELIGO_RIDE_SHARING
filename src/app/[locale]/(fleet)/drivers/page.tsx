import { DriversList } from "@/features/drivers/drivers-list";
import { moduleMetadata } from "@/lib/module-metadata";

export const generateMetadata = moduleMetadata("drivers");

export default function Page() {
  return <DriversList />;
}
