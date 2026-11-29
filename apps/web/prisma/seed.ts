import { PrismaClient, TemplateCategory } from "@prisma/client";
import { TEMPLATES } from "../src/lib/templates";

const db = new PrismaClient();

async function main() {
  console.log("Seeding templates...");

  for (const [index, t] of TEMPLATES.entries()) {
    const data = {
      name: t.name,
      category: TemplateCategory[t.category],
      imageUrl: t.imageUrl,
      maskUrl: t.imageUrl,
      thumbUrl: t.imageUrl,
      width: t.width,
      height: t.height,
      designArea: t.designArea,
      tags: t.tags,
      sortOrder: index,
    };
    await db.template.upsert({
      where: { slug: t.slug },
      update: data,
      create: { slug: t.slug, ...data },
    });
  }

  console.log(`Seeded ${TEMPLATES.length} templates.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
