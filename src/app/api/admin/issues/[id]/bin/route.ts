import { z } from "zod";
import type { BinListJson } from "@/lib/page-bin";
import { resolveIssueImages } from "@/server/images";
import { listBin } from "@/server/page-bin";
import { getAdminUser } from "@/server/session";

// The editor's Bin tab (aboard #5): an issue's binned pages, newest first, with
// each page whole, since the editor puts one back from its own state.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await getAdminUser())) {
    return Response.json({ ok: false }, { status: 403 });
  }
  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) return Response.json({ ok: false }, { status: 404 });

  const bin = await listBin(id.data);
  const body: BinListJson = {
    entries: bin.map((entry) => ({
      ...entry,
      deletedAt: entry.deletedAt.toISOString(),
    })),
    images: await resolveIssueImages({ pages: bin.map((e) => e.page) }),
  };
  return Response.json(body, {
    headers: { "cache-control": "no-store" },
  });
}
