import { ModulePlaceholder } from "@/components/feedback/module-placeholder";
import { moduleMetadata } from "@/lib/module-metadata";

export const generateMetadata = moduleMetadata("safetyInsights");

export default function Page() {
  return <ModulePlaceholder />;
}
