import { ContactNotFoundError } from "@/domains/contacts/domain/contact-errors";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export type DeleteContactUseCaseInput = {
  id: string;
  userId: string;
};

export class DeleteContactUseCase {
  constructor(private readonly repo: IContactRepository) {}

  async execute(input: DeleteContactUseCaseInput): Promise<void> {
    const existing = await this.repo.findById(input.id, input.userId);
    if (!existing) {
      throw new ContactNotFoundError(input.id);
    }
    await this.repo.delete(input.id, input.userId);
  }
}
