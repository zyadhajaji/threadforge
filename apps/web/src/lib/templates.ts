// Garment templates. Every SVG in /public/templates uses viewBox="0 0 1000 1200".
// Garment bodies are drawn in white with grey shading on a transparent background so the editor
// can recolor them with a multiply blend (white -> chosen color, shading is preserved).

export type TemplateCategory =
  | "TSHIRT"
  | "HOODIE"
  | "SWEATSHIRT"
  | "HAT"
  | "JOGGERS"
  | "SHORTS"
  | "JACKET"
  | "LONGSLEEVE"
  | "TANKTOP"
  | "DRESS"
  | "ACCESSORIES";

export type DesignArea = { x: number; y: number; width: number; height: number; rotation: number };

export type GarmentTemplate = {
  slug: string;
  name: string;
  category: TemplateCategory;
  imageUrl: string;
  width: 1000;
  height: 1200;
  designArea: DesignArea;
  tags: string[];
};

function t(
  slug: string,
  name: string,
  category: TemplateCategory,
  designArea: Omit<DesignArea, "rotation">,
  tags: string[]
): GarmentTemplate {
  return {
    slug,
    name,
    category,
    imageUrl: `/templates/${slug}.svg`,
    width: 1000,
    height: 1200,
    designArea: { ...designArea, rotation: 0 },
    tags,
  };
}

export const TEMPLATES: GarmentTemplate[] = [
  t("classic-tee-front", "Classic Tee — Front", "TSHIRT", { x: 340, y: 318, width: 320, height: 380 }, ["tshirt", "classic", "front", "crewneck"]),
  t("classic-tee-back", "Classic Tee — Back", "TSHIRT", { x: 330, y: 250, width: 340, height: 420 }, ["tshirt", "classic", "back", "crewneck"]),
  t("oversized-tee-front", "Oversized Tee — Front", "TSHIRT", { x: 325, y: 300, width: 350, height: 420 }, ["tshirt", "oversized", "boxy", "streetwear"]),
  t("pullover-hoodie-front", "Pullover Hoodie — Front", "HOODIE", { x: 320, y: 650, width: 360, height: 165 }, ["hoodie", "pullover", "kangaroo-pocket", "streetwear"]),
  t("crewneck-sweatshirt-front", "Crewneck Sweatshirt — Front", "SWEATSHIRT", { x: 350, y: 330, width: 300, height: 330 }, ["sweatshirt", "crewneck", "fleece"]),
  t("long-sleeve-tee-front", "Long Sleeve Tee — Front", "LONGSLEEVE", { x: 345, y: 320, width: 310, height: 380 }, ["long-sleeve", "tee", "crewneck"]),
  t("tank-top-front", "Tank Top — Front", "TANKTOP", { x: 355, y: 390, width: 290, height: 400 }, ["tank", "sleeveless", "summer"]),
  t("tote-bag-front", "Tote Bag", "ACCESSORIES", { x: 290, y: 520, width: 420, height: 440 }, ["tote", "bag", "canvas", "accessory"]),
];

export function getTemplate(slug: string): GarmentTemplate | undefined {
  return TEMPLATES.find((tpl) => tpl.slug === slug);
}

export const GARMENT_COLORS: { name: string; hex: string }[] = [
  { name: "White", hex: "#FFFFFF" },
  { name: "Black", hex: "#16161A" },
  { name: "Heather Grey", hex: "#B9BBC0" },
  { name: "Navy", hex: "#1F2A44" },
  { name: "Royal", hex: "#2F5BD3" },
  { name: "Forest", hex: "#24503A" },
  { name: "Olive", hex: "#6B6B3A" },
  { name: "Burgundy", hex: "#6E1F2E" },
  { name: "Sand", hex: "#D8C3A0" },
  { name: "Cream", hex: "#F3EAD3" },
];
