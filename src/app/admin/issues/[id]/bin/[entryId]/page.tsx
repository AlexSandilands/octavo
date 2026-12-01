import { notFound } from "next/navigation";
import { z } from "zod";
import { CONTENT_VERSION } from "@/lib/blocks";
import { settingsForIssue } from "@/lib/branding";
import { ReaderMount } from "@/features/reader/reader-mount";
import { BinBanner } from "@/features/editor/bin/bin-banner";
import { getIssue, nextIssueNumber } from "@/server/issues";
import { getBinEntry } from "@/server/page-bin";
import { resolveIssueImages } from "@/server/images";
import { getLogoImage } from "@/server/logos";
import { resolveIssueSponsors } from "@/server/sponsors";
import { requireAdminOrRedirect } from "@/server/session";
import { getSettings } from "@/server/settings";

export const dynamic = "force-dynamic";

const uuid = z.string().uuid();

// One binned page (aboard #5), read as members would see it, under today's
// title, theme and footer mark.
export default async function BinPreviewPage({
  params,
}: {
  params: Promise<{ id: string; entryId: string }>;
}) {
  await requireAdminOrRedirect();
  const { id, entryId } = await params;
  if (!uuid.safeParse(id).success || !uuid.safeParse(entryId).success) {
    notFound();
  }
  const [issue, entry] = await Promise.all([
    getIssue(id),
    getBinEntry(id, entryId),
  ]);
  if (!issue || !entry) notFound();

  const content = { version: CONTENT_VERSION, pages: [entry.page] };
  const [images, sponsors, logo, settings, suggestedNumber] = await Promise.all(
    [
      resolveIssueImages(content),
      resolveIssueSponsors(content),
      getLogoImage(issue.logoId),
      getSettings(),
      nextIssueNumber(),
    ],
  );

  return (
    <div className="md:flex md:h-screen md:flex-col md:overflow-hidden">
      <BinBanner
        issueId={issue.id}
        pageNumber={entry.pageNumber}
        deletedAt={entry.deletedAt.toISOString()}
      />
      <div className="md:min-h-0 md:flex-1">
        <ReaderMount
          content={content}
          issueNo={issue.number ?? suggestedNumber}
          logo={logo}
          settings={{
            ...settingsForIssue(settings, issue),
            pdfDownloads: false,
          }}
          images={images}
          sponsors={sponsors}
          fillDesktopHeight
        />
      </div>
    </div>
  );
}
