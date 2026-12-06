import { DriverSummary } from "@/features/drivers/driver-summary";
import { moduleMetadata } from "@/lib/module-metadata";

export const generateMetadata = moduleMetadata("drivers");

/** Driver page — a summary until P9 builds the tabs and profile sections. */
export default async function Page({ params }: PageProps<"/[locale]/drivers/[id]">) {
  const { id } = await params;
  return <DriverSummary id={id} />;
}
