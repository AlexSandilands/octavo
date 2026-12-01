import { binListSchema, type BinListJson } from "@/lib/page-bin";

// The Bin tab's one request (aboard #5); anything unexpected throws for the
// caller's error state. Restoring needs no request: the editor does it.
export async function fetchBin(issueId: string): Promise<BinListJson> {
  const response = await fetch(
    `/api/admin/issues/${encodeURIComponent(issueId)}/bin`,
    { credentials: "same-origin", cache: "no-store" },
  );
  if (!response.ok) throw new Error(`Bin request failed (${response.status})`);
  return binListSchema.parse(await response.json());
}
