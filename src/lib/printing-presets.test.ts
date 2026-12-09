import { describe, it, expect } from 'vitest';
import {
  DEFAULT_PRESET_ID,
  LABELS_NOTE,
  PRINT_PRESETS,
  matchesPreset,
  presetById,
  type PrintOptionValues,
} from './printing-presets';

const preset = (id: string) => presetById(id);

describe('print presets', () => {
  it('lists four presets in order, two-sided first as the default', () => {
    expect(PRINT_PRESETS.map((p) => p.label)).toEqual([
      'Two-sided',
      'One-sided',
      'Sticker sheet',
      'Cardstock',
    ]);
    expect(PRINT_PRESETS.map((p) => p.summary)).toEqual([
      'Black and white, plain paper',
      'Black and white, plain paper',
      'Colour, one-sided, labels, actual size',
      'Colour, one-sided, cardstock',
    ]);
    expect(DEFAULT_PRESET_ID).toBe('two-sided');
    expect(PRINT_PRESETS[0].id).toBe(DEFAULT_PRESET_ID);
    expect(new Set(PRINT_PRESETS.map((p) => p.id)).size).toBe(PRINT_PRESETS.length);
  });

  it('sets black and white, two-sided, plain, Letter, automatic tray, fit to page, normal', () => {
    expect(preset('two-sided').options).toEqual({
      colour: 'BLACK_WHITE',
      sides: 'TWO_SIDED',
      paperType: 'PLAIN',
      paperSize: 'LETTER',
      tray: 'AUTO',
      orientation: 'AUTO',
      pagesPerSheet: 1,
      scaling: 'FIT',
      quality: 'NORMAL',
    });
  });

  it('changes only what each preset is about', () => {
    const base = preset('two-sided').options;
    expect(preset('one-sided').options).toEqual({ ...base, sides: 'ONE_SIDED' });
    expect(preset('stickers').options).toEqual({
      ...base,
      colour: 'COLOUR',
      sides: 'ONE_SIDED',
      paperType: 'LABELS',
      scaling: 'ACTUAL',
    });
  });

  it('has no photo, paper saver, slides handout or plain colour preset', () => {
    const ids = PRINT_PRESETS.map((p) => p.id);
    for (const gone of ['bw', 'colour', 'saver', 'photo', 'handout']) {
      expect(ids).not.toContain(gone);
    }
  });

  it('warns about sticker paper on the sticker sheet and about loading on cardstock', () => {
    expect(preset('stickers').note).toBe(
      'Load laser-safe sticker paper only. Inkjet sticker paper can melt in this printer.',
    );
    expect(LABELS_NOTE).toBe(preset('stickers').note);
    expect(PRINT_PRESETS.filter((p) => p.note).map((p) => p.id)).toEqual(['stickers', 'cardstock']);
  });

  it('falls back to the first preset for an unknown id', () => {
    expect(presetById('nope').id).toBe('two-sided');
  });

  it('recognises a preset until one option differs', () => {
    const values: PrintOptionValues = { ...preset('stickers').options };
    expect(matchesPreset(values, preset('stickers'))).toBe(true);
    expect(matchesPreset({ ...values, quality: 'DRAFT' }, preset('stickers'))).toBe(false);
    expect(matchesPreset(values, preset('two-sided'))).toBe(false);
  });
});
