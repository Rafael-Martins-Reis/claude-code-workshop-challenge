import { ContactValidationError, InvalidEmailError } from "./contact-errors";
import type {
  ContactProps,
  CreateContactInput,
  UpdateContactInput,
} from "./contact.types";

function normalizeTags(tags: string[] | undefined): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().toLowerCase();
    if (!t) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

function assertName(name: string): void {
  if (!name || name.trim().length < 2) {
    throw new ContactValidationError(
      "Nome deve ter pelo menos 2 caracteres.",
      "name",
    );
  }
  if (name.length > 120) {
    throw new ContactValidationError(
      "Nome excede 120 caracteres.",
      "name",
    );
  }
}

function assertEmail(email: string | null | undefined): void {
  if (email == null || email === "") return;
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!re.test(email)) {
    throw new InvalidEmailError();
  }
}

/**
 * Contact aggregate root.
 * Protects invariants: name length, email format, tag normalization.
 * Construct via `Contact.create` (new) or `Contact.fromPersistence` (rehydrate).
 */
export class Contact {
  private constructor(private props: ContactProps) {}

  static create(input: CreateContactInput & { id: string; now?: Date }): Contact {
    assertName(input.name);
    assertEmail(input.email ?? null);

    const now = input.now ?? new Date();

    return new Contact({
      id: input.id,
      userId: input.userId,
      name: input.name.trim(),
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      company: input.company?.trim() || null,
      tags: normalizeTags(input.tags),
      createdAt: now,
      updatedAt: now,
    });
  }

  static fromPersistence(props: ContactProps): Contact {
    return new Contact({ ...props });
  }

  update(input: UpdateContactInput): void {
    if (input.name !== undefined) {
      assertName(input.name);
      this.props.name = input.name.trim();
    }
    if (input.email !== undefined) {
      assertEmail(input.email);
      this.props.email = input.email?.trim() || null;
    }
    if (input.phone !== undefined) {
      this.props.phone = input.phone?.trim() || null;
    }
    if (input.company !== undefined) {
      this.props.company = input.company?.trim() || null;
    }
    if (input.tags !== undefined) {
      this.props.tags = normalizeTags(input.tags);
    }
    this.props.updatedAt = new Date();
  }

  get id(): string {
    return this.props.id;
  }
  get userId(): string {
    return this.props.userId;
  }
  get name(): string {
    return this.props.name;
  }
  get email(): string | null {
    return this.props.email;
  }
  get phone(): string | null {
    return this.props.phone;
  }
  get company(): string | null {
    return this.props.company;
  }
  get tags(): readonly string[] {
    return this.props.tags;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toJSON(): ContactProps {
    return {
      ...this.props,
      tags: [...this.props.tags],
    };
  }
}
