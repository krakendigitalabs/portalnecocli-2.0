import Link from "next/link";
import { NfcManager } from "@/components/admin/nfc-manager";
import { requireRole } from "@/lib/auth/server";
import { listNfcTags } from "@/lib/nfc/repository";

export const dynamic = "force-dynamic";

export default async function AdminNfcPage() {
  await requireRole(["admin", "super_admin"], { nextPath: "/admin/nfc" });

  const tags = await listNfcTags();

  return (
    <div className="space-y-4">
      <Link href="/admin" className="text-sm font-semibold text-teal hover:underline">
        ← Volver al panel
      </Link>
      <NfcManager tags={tags} />
    </div>
  );
}
