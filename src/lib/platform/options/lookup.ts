import { OPTION_CATALOG } from "./catalog";
import type { RichOption } from "./effects";

export type CatalogOption = RichOption;

const CATALOG = OPTION_CATALOG as unknown as Record<string, readonly RichOption[]>;

export function optionsForPanel(panelId: string): readonly RichOption[] {
  return CATALOG[panelId] ?? [];
}
