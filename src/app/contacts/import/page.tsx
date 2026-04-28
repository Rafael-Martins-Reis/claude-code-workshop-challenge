import { redirect } from "next/navigation";

import { auth } from "@/lib/auth/auth";
import { ImportService } from "@/domains/imports/application/services/import.service";
import { PrismaImportDraftRepository } from "@/domains/imports/infrastructure/prisma-import-draft.repository";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";
import { prisma } from "@/lib/prisma";
import type { ImportPreviewDTO } from "@/domains/imports/presentation/actions/import.types";

import { ImportFlowContainer } from "./components/import-flow-container";

export default async function ContactsImportPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const draftRepo = new PrismaImportDraftRepository();
  const contactRepo = new PrismaContactRepository();
  const service = new ImportService(
    draftRepo,
    contactRepo,
    prisma.$transaction.bind(prisma),
  );

  const now = new Date();
  const pendingDraft = await draftRepo.findActivePending(session.user.id, now);

  let initial: ImportPreviewDTO | null = null;

  if (pendingDraft) {
    const { preview, counts } = await service.preview.execute({
      id: pendingDraft.id,
      userId: session.user.id,
    });
    initial = {
      draft: pendingDraft.toJSON(),
      preview,
      counts,
    };
  }

  return <ImportFlowContainer initial={initial} />;
}
