import { AddDriver } from "@/features/drivers/add-driver";
import { moduleMetadata } from "@/lib/module-metadata";

export const generateMetadata = moduleMetadata("driversNew");

export default function Page() {
  return <AddDriver />;
}
