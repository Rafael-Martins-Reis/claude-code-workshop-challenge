import { redirect } from "next/navigation";

import { auth } from "@/lib/auth/auth";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";
import type { ContactProps } from "@/domains/contacts/domain/contact.types";

import { ContactsList } from "./components/contacts-list";

export default async function ContactsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const service = new ContactService(new PrismaContactRepository());
  const contacts = await service.list.execute({ userId: session.user.id });
  const initial: ContactProps[] = contacts.map((c) => c.toJSON());

  return <ContactsList initialContacts={initial} />;
}
