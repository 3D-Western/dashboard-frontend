import type {
  PagesPerSheet,
  PaperSize,
  PaperTray,
  PaperType,
  PrintColour,
  PrintOrientation,
  PrintQuality,
  PrintScaling,
  PrintSides,
} from '@/types/printing';

/**
 * Presets for the print form (Troy, 2026-12-04). One tap fills the options below; the full options stay available under "More
 * options". A preset is only a set of values for the form's own fields, nothing is sent to the server except those fields.
 *
 * To change a preset or add one, edit this list. Every preset is written out in full (spread `BASE` and change what differs), so
 * choosing a preset always gives the same result whatever was set before.
 */

/** The options a preset sets. Copies and the page range are the member's own and are not part of a preset. */
export interface PrintOptionValues {
  colour: PrintColour;
  sides: PrintSides;
  paperType: PaperType;
  paperSize: PaperSize;
  tray: PaperTray;
  orientation: PrintOrientation;
  pagesPerSheet: PagesPerSheet;
  scaling: PrintScaling;
  quality: PrintQuality;
}

export interface PrintPreset {
  id: string;
  /** Name on the button */
  label: string;
  /** One short line under the name */
  summary: string;
  /** A warning shown under the presets while this preset is the one picked */
  note?: string;
  options: PrintOptionValues;
}

/** Black and white, two-sided, plain, Letter, automatic tray, fit to page, normal quality. Two-sided is the default (Troy, 2026-12-04). */
const BASE: PrintOptionValues = {
  colour: 'BLACK_WHITE',
  sides: 'TWO_SIDED',
  paperType: 'PLAIN',
  paperSize: 'LETTER',
  tray: 'AUTO',
  orientation: 'AUTO',
  pagesPerSheet: 1,
  scaling: 'FIT',
  quality: 'NORMAL',
};

/** Also shown whenever "Labels" is chosen as the paper type, whatever the preset. */
export const LABELS_NOTE =
  'Load laser-safe sticker paper only. Inkjet sticker paper can melt in this printer.';

export const PRINT_PRESETS: readonly PrintPreset[] = [
  {
    id: 'two-sided',
    label: 'Two-sided',
    summary: 'Black and white, plain paper',
    options: { ...BASE },
  },
  {
    id: 'one-sided',
    label: 'One-sided',
    summary: 'Black and white, plain paper',
    options: { ...BASE, sides: 'ONE_SIDED' },
  },
  {
    id: 'stickers',
    label: 'Sticker sheet',
    summary: 'Colour, one-sided, labels, actual size',
    note: LABELS_NOTE,
    options: {
      ...BASE,
      colour: 'COLOUR',
      sides: 'ONE_SIDED',
      paperType: 'LABELS',
      scaling: 'ACTUAL',
    },
  },
  {
    id: 'cardstock',
    label: 'Cardstock',
    summary: 'Colour, one-sided, cardstock',
    note: 'Load laser-safe cardstock yourself before you print. For very thick card, choose Thick cardstock under More options.',
    options: { ...BASE, colour: 'COLOUR', sides: 'ONE_SIDED', paperType: 'CARDSTOCK' },
  },
];

export const DEFAULT_PRESET_ID = 'two-sided';

export function presetById(id: string): PrintPreset {
  return PRINT_PRESETS.find((p) => p.id === id) ?? PRINT_PRESETS[0];
}

/** True if every option is what the preset sets (so the form still shows the preset, not "Custom"). */
export function matchesPreset(values: PrintOptionValues, preset: PrintPreset): boolean {
  return (Object.keys(preset.options) as (keyof PrintOptionValues)[]).every(
    (key) => values[key] === preset.options[key],
  );
}
