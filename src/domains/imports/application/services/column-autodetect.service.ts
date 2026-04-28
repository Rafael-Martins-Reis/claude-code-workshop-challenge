import "server-only";

import type { ContactField, Mapping } from "@/domains/imports/domain/import-draft.types";

function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/[\s\-]/g, "_");
}

const SYNONYMS: Array<{ field: ContactField; aliases: string[] }> = [
  {
    field: "name",
    aliases: [
      "nome",
      "name",
      "fullname",
      "full_name",
      "nome_completo",
      "nomecontato",
      "nome_contato",
    ],
  },
  {
    field: "email",
    aliases: [
      "email",
      "e_mail",
      "e-mail",
      "emailaddress",
      "email_contato",
      "emailcontato",
      "endereco_email",
    ],
  },
  {
    field: "phone",
    aliases: [
      "telefone",
      "phone",
      "phone_number",
      "phonenumber",
      "celular",
      "mobile",
      "tel",
      "fone",
    ],
  },
  {
    field: "company",
    aliases: [
      "empresa",
      "company",
      "organization",
      "organizacao",
      "organizacao",
      "companhia",
    ],
  },
  {
    field: "tags",
    aliases: ["tags", "labels", "categorias", "tag", "label", "categoria"],
  },
];

/**
 * Infere automaticamente o mapeamento de colunas do CSV a partir dos headers.
 * Normaliza (sem acento, lowercase, trim) e compara com sinônimos conhecidos.
 */
export function autodetectMapping(headers: string[]): Mapping {
  const mapping: Mapping = {};

  for (const header of headers) {
    const norm = normalize(header);
    for (const { field, aliases } of SYNONYMS) {
      if (aliases.includes(norm)) {
        mapping[header] = field;
        break;
      }
    }
  }

  return mapping;
}
