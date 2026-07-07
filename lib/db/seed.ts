/**
 * Seed the reference data (categories + sources) from the same code constants
 * the app uses, so code and DB never drift. Run with: `npm run db:seed`
 * (requires DATABASE_URL). Relative imports keep it runnable under tsx.
 */
import { CATEGORIES } from "../categories";
import { SOURCES } from "../sources";
import { getDb } from "./index";
import { categories, sources } from "./schema";

async function main() {
  const db = getDb();

  await db
    .insert(categories)
    .values(
      CATEGORIES.map((c) => ({
        id: c.id,
        name: c.name,
        canonicalFields: c.canonicalFields,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(sources)
    .values(
      SOURCES.map((s) => ({
        id: s.id,
        name: s.name,
        adapterType: s.adapter,
        groups: s.groups,
        isDefault: Boolean(s.defaultOn),
      })),
    )
    .onConflictDoNothing();

  console.log(
    `Seeded ${CATEGORIES.length} categories and ${SOURCES.length} sources.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
