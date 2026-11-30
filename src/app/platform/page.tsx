"use client";
import { Empty, PageHeader } from "@/components/ui";
import { PlatformConsole } from "@/components/tenancy";
import { apiEnabled, useSync } from "@/lib/api";

export default function PlatformPage() {
  const isOwner = useSync((s) => s.platformAdmin);
  if (!apiEnabled || !isOwner) return <Empty>Platform owner only.</Empty>;
  return (
    <div className="space-y-4 max-w-6xl">
      <PageHeader title="Platform" sub="All companies using Plenum. Change plans, extend trials or suspend a company. Company data itself is never shown here." />
      <PlatformConsole />
    </div>
  );
}
