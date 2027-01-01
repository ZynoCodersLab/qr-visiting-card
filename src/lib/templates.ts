import {
  DEFAULT_CARD_VALUES,
  TEMPLATE_IDS,
  type TemplateId,
} from "@/lib/schema";

export type QrDotType = "square" | "dots" | "rounded";
export type QrCornerSquareType = "square" | "extra-rounded";
export type QrCornerDotType = "square" | "dot";
export type CardFrameStyle = "clean" | "inset-hairline" | "soft-card";
export type LogoCutoutShape = "square" | "rounded" | "pill";

export interface CardFrameInset {
  insetPercent: number;
  strokeWidthPxAt300Dpi: number;
}

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  description: string;
  accentColor: string;
  backgroundColor: string;
  cornerRadius: number;
  quietZoneMinModules: 4;
  qr: {
    dotType: QrDotType;
    cornerSquareType: QrCornerSquareType;
    cornerDotType: QrCornerDotType;
  };
  frameStyle: CardFrameStyle;
  frameInset?: CardFrameInset;
  logoCutoutShape: LogoCutoutShape;
  cornerRadiusScalesQrDots: boolean;
}

export const FRAME_INSET: CardFrameInset = {
  insetPercent: 6,
  strokeWidthPxAt300Dpi: 4,
};

export const TEMPLATES: Record<TemplateId, TemplateDefinition> = {
  "minimal-light": {
    id: "minimal-light",
    name: "Minimal Light",
    description: "Crisp white card with sharp black square modules",
    accentColor: DEFAULT_CARD_VALUES.accentColor,
    backgroundColor: DEFAULT_CARD_VALUES.backgroundColor,
    cornerRadius: DEFAULT_CARD_VALUES.cornerRadius,
    quietZoneMinModules: 4,
    qr: {
      dotType: "square",
      cornerSquareType: "square",
      cornerDotType: "square",
    },
    frameStyle: "clean",
    logoCutoutShape: "square",
    cornerRadiusScalesQrDots: false,
  },
  "midnight-dark": {
    id: "midnight-dark",
    name: "Midnight Dark",
    description: "Deep slate card with bright modules and soft eyes",
    accentColor: "#F8FAFC",
    backgroundColor: "#0F172A",
    cornerRadius: 8,
    quietZoneMinModules: 4,
    qr: {
      dotType: "square",
      cornerSquareType: "extra-rounded",
      cornerDotType: "dot",
    },
    frameStyle: "clean",
    logoCutoutShape: "rounded",
    cornerRadiusScalesQrDots: false,
  },
  "rounded-modern": {
    id: "rounded-modern",
    name: "Rounded Modern",
    description: "Off white card with dotted modules and rounded eyes",
    accentColor: "#1E293B",
    backgroundColor: "#F8FAFC",
    cornerRadius: 16,
    quietZoneMinModules: 4,
    qr: {
      dotType: "dots",
      cornerSquareType: "extra-rounded",
      cornerDotType: "dot",
    },
    frameStyle: "soft-card",
    logoCutoutShape: "rounded",
    cornerRadiusScalesQrDots: true,
  },
  "framed-border": {
    id: "framed-border",
    name: "Framed Border",
    description: "White card with a thin inset cobalt hairline border",
    accentColor: "#1D4ED8",
    backgroundColor: "#FFFFFF",
    cornerRadius: 8,
    quietZoneMinModules: 4,
    qr: {
      dotType: "square",
      cornerSquareType: "square",
      cornerDotType: "square",
    },
    frameStyle: "inset-hairline",
    frameInset: FRAME_INSET,
    logoCutoutShape: "square",
    cornerRadiusScalesQrDots: false,
  },
  "soft-accent": {
    id: "soft-accent",
    name: "Soft Accent",
    description: "Pale blue tint with rounded navy modules and pill cutout",
    accentColor: "#1E3A8A",
    backgroundColor: "#EFF6FF",
    cornerRadius: 16,
    quietZoneMinModules: 4,
    qr: {
      dotType: "rounded",
      cornerSquareType: "extra-rounded",
      cornerDotType: "dot",
    },
    frameStyle: "soft-card",
    logoCutoutShape: "pill",
    cornerRadiusScalesQrDots: true,
  },
};

export const TEMPLATE_LIST: readonly TemplateDefinition[] = TEMPLATE_IDS.map(
  (id) => TEMPLATES[id],
);

export function getCardFrameRadiusPx(
  cornerRadius: number,
  includeBleed: boolean,
): number {
  if (includeBleed || !Number.isFinite(cornerRadius)) {
    return 0;
  }
  return Math.min(24, Math.max(0, Math.round(cornerRadius)));
}

export function getTemplate(id: TemplateId): TemplateDefinition {
  const template = TEMPLATES[id];
  if (!template) {
    throw new RangeError("Unknown card template");
  }
  return template;
}
