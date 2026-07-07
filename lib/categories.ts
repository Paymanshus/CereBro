import type { Category } from "@/lib/types";

/**
 * Seed categories with their canonical field sets. Canonical fields are the
 * shared core that guarantees any two targets in a category line up for the
 * no-LLM comparison; runs may add custom fields on top.
 *
 * This is the hand-authored starting point referenced by the plan; the DB seed
 * (task 2) reads from here so code and data never drift.
 */
export const CATEGORIES: Category[] = [
  {
    id: "custom",
    name: "Custom / new",
    // A blank slate: these are only suggestions to get started.
    canonicalFields: [
      { key: "quality", label: "Quality", canonical: true },
      { key: "value", label: "Value", canonical: true },
      { key: "reliability", label: "Reliability", canonical: true },
    ],
  },
  {
    id: "general",
    name: "General",
    canonicalFields: [
      { key: "quality", label: "Quality", canonical: true },
      { key: "value", label: "Value", canonical: true },
      { key: "reliability", label: "Reliability", canonical: true },
      { key: "support", label: "Support", canonical: true },
    ],
  },
  {
    id: "gpu",
    name: "Graphics cards",
    canonicalFields: [
      { key: "performance", label: "Performance", canonical: true },
      { key: "value", label: "Value", canonical: true },
      { key: "thermals", label: "Thermals & noise", canonical: true },
      { key: "drivers", label: "Drivers & software", canonical: true },
      { key: "efficiency", label: "Power efficiency", canonical: true },
    ],
  },
  {
    id: "model",
    name: "AI models",
    canonicalFields: [
      { key: "capability", label: "Capability", canonical: true },
      { key: "speed", label: "Speed", canonical: true },
      { key: "cost", label: "Cost", canonical: true },
      { key: "reliability", label: "Reliability", canonical: true },
      { key: "context", label: "Context handling", canonical: true },
    ],
  },
];

export function getCategory(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
