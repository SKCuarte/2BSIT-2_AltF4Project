import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { RecoveryCallbackRedirect } from "@/components/recovery-callback-redirect";

export const metadata: Metadata = {
  title: "Company Management System",
  description:
    "Manage Hope, Inc. customer, product, employee, and company operations in one centralized workspace.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    title: "Hope, Inc. ERP — Company Management System",
    description:
      "A centralized workspace for managing Hope, Inc. customers, products, employees, and company operations.",
    url: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function HomePage() {
  return (
    <>
      <RecoveryCallbackRedirect />
      <LandingPage />
    </>
  );
}

