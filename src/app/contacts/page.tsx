import { redirect } from "next/navigation";

import { auth } from "@/lib/auth/auth";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";
import type { ContactProps } from "@/domains/contacts/domain/contact.types";

import { ContactsList } from "./components/contacts-list";
import { ImportSuccessBanner } from "./components/import-success-banner";

type SearchParams = Promise<{ imported?: string; dropped?: string }>;

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const service = new ContactService(new PrismaContactRepository());
  const contacts = await service.list.execute({ userId: session.user.id });
  const initial: ContactProps[] = contacts.map((c) => c.toJSON());

  const params = await searchParams;
  const importedCount = params.imported ? Number(params.imported) : null;
  const droppedCount = params.dropped ? Number(params.dropped) : null;

  return (
    <div className="space-y-4">
      <ImportSuccessBanner imported={importedCount} dropped={droppedCount} />
      <ContactsList initialContacts={initial} />
    </div>
  );
}
