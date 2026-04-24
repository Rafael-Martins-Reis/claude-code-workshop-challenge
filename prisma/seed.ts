import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

const FIRST_NAMES = [
  "Ana", "Bruno", "Carla", "Diego", "Elisa", "Felipe", "Gabriela", "Henrique",
  "Isabela", "João", "Karen", "Lucas", "Mariana", "Nicolas", "Olivia", "Pedro",
  "Queila", "Rafael", "Sofia", "Thiago", "Ursula", "Victor", "Wesley", "Ximena",
  "Yasmin", "Zeca", "Amanda", "Bernardo", "Camila", "Daniel",
];

const LAST_NAMES = [
  "Silva", "Souza", "Oliveira", "Pereira", "Costa", "Rodrigues", "Almeida",
  "Ferreira", "Carvalho", "Gomes", "Martins", "Araújo", "Ribeiro", "Barbosa",
  "Moreira", "Cardoso", "Teixeira", "Correia", "Dias", "Cavalcanti",
];

const COMPANIES = [
  "Acme Corp", "Globex", "Initech", "Umbrella", "Hooli", "Soylent",
  "Stark Industries", "Wayne Enterprises", "Wonka Inc", "Pied Piper", null,
];

const TAG_POOL = ["cliente", "lead", "parceiro", "fornecedor", "vip", "frio", "quente"];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickTags(): string[] {
  const n = Math.floor(Math.random() * 3);
  const set = new Set<string>();
  for (let i = 0; i < n; i++) set.add(pick(TAG_POOL));
  return Array.from(set);
}

function phone(): string {
  const d = () => Math.floor(Math.random() * 10);
  return `+55 (11) 9${d()}${d()}${d()}${d()}-${d()}${d()}${d()}${d()}`;
}

async function main() {
  const passwordHash = await hash("workshop123", 10);

  const alice = await prisma.user.upsert({
    where: { email: "test@workshop.dev" },
    update: {},
    create: {
      email: "test@workshop.dev",
      name: "Test User",
      passwordHash,
    },
  });

  const bob = await prisma.user.upsert({
    where: { email: "bob@workshop.dev" },
    update: {},
    create: {
      email: "bob@workshop.dev",
      name: "Bob Carvalho",
      passwordHash,
    },
  });

  await prisma.contact.deleteMany({
    where: { userId: { in: [alice.id, bob.id] } },
  });

  const users = [alice, bob];
  const contacts = Array.from({ length: 30 }).map((_, i) => {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const owner = users[i % users.length];
    const slug = `${first}.${last}`.toLowerCase().normalize("NFD").replace(/[^a-z.]/g, "");
    const hasEmail = Math.random() > 0.1;
    const hasPhone = Math.random() > 0.2;
    return {
      userId: owner.id,
      name: `${first} ${last}`,
      email: hasEmail ? `${slug}@mail.com` : null,
      phone: hasPhone ? phone() : null,
      company: pick(COMPANIES),
      tags: pickTags(),
    };
  });

  await prisma.contact.createMany({ data: contacts });

  console.log(`Seed OK — users: 2, contacts: ${contacts.length}`);
  console.log("  test@workshop.dev / workshop123");
  console.log("  bob@workshop.dev  / workshop123");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
