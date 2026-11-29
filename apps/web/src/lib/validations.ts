import { z } from "zod";

export const createBrandSchema = z.object({
  name: z.string().min(2).max(64),
  description: z.string().max(500).optional(),
  website: z.string().url().optional().or(z.literal("")),
  instagram: z.string().max(64).optional(),
  colors: z
    .array(z.object({ name: z.string(), hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/) }))
    .max(10)
    .default([]),
});

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Must be a 6-digit hex color");

/** Fabric.js `canvas.toJSON()` output. */
const canvasJson = z.record(z.unknown());

export const createMockupSchema = z
  .object({
    name: z.string().min(1).max(128),
    /** DB template id… */
    templateId: z.string().cuid().optional(),
    /** …or template slug (matches `TEMPLATES` in src/lib/templates.ts). */
    templateSlug: z.string().min(1).max(128).optional(),
    brandId: z.string().cuid().optional(),
    garmentColor: hexColor.default("#FFFFFF"),
    canvasJson: canvasJson.default({}),
  })
  .refine((d) => d.templateId || d.templateSlug, {
    message: "templateId or templateSlug is required",
    path: ["templateId"],
  });

/** PATCH /api/mockups/[id] — all fields optional. */
export const updateMockupSchema = z.object({
  name: z.string().min(1).max(128).optional(),
  canvasJson: canvasJson.optional(),
  garmentColor: hexColor.optional(),
  previewUrl: z.string().url().nullable().optional(),
  brandId: z.string().cuid().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
});

export type CreateMockupInput = z.infer<typeof createMockupSchema>;
export type UpdateMockupInput = z.infer<typeof updateMockupSchema>;

export const createCollectionSchema = z.object({
  name: z.string().min(1).max(128),
  description: z.string().max(500).optional(),
  brandId: z.string().cuid().optional(),
  isPublic: z.boolean().default(false),
});

export const exportMockupSchema = z.object({
  mockupId: z.string().cuid(),
  format: z.enum(["PNG", "WEBP", "PDF"]),
  width: z.number().int().min(400).max(6000).default(2000),
});

/** ~6 MB of image data once base64-decoded. */
export const MAX_UPLOAD_BASE64_LENGTH = 8_000_000;

export const uploadSchema = z.object({
  base64: z
    .string()
    .max(MAX_UPLOAD_BASE64_LENGTH, "File is too large")
    .regex(/^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/, "Must be a base64 PNG, JPEG, WebP or SVG data URL"),
  folder: z.enum(["designs", "logos"]).default("designs"),
});

export type UploadInput = z.infer<typeof uploadSchema>;
