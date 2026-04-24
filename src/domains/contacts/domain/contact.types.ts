export type ContactProps = {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
};

export type CreateContactInput = {
  userId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  tags?: string[];
};

export type UpdateContactInput = {
  name?: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  tags?: string[];
};

export type ListContactsFilters = {
  search?: string;
  tag?: string;
};
