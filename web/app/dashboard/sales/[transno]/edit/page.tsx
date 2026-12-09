import { notFound } from "next/navigation";
import { SalesHeaderPage } from "@/components/sales-header-page";

export const instant = false;

export default async function EditSalePage({
  params,
}: {
  params: Promise<{ transno: string }>;
}) {
  const { transno } = await params;
  if (!/^TR\d{6}$/.test(transno)) notFound();
  return <SalesHeaderPage mode="edit" transno={transno} />;
}
