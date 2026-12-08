import { describe, it, expect } from 'vitest';
import {
  DROPOFF_MAX_BYTES,
  compactExtensions,
  extensionsProblem,
  parseExtensions,
  dropoffFileProblem,
  dropoffStatus,
  dropoffStatusNote,
  formatSize,
  isDropoffActive,
} from './dropoff';

describe('dropoffFileProblem', () => {
  it('accepts a file of an allowed type, whatever the letter case', () => {
    expect(dropoffFileProblem({ name: 'Logo.SVG', size: 1000 })).toBeNull();
    expect(dropoffFileProblem({ name: 'part.v2.lbrn2', size: 1000 })).toBeNull();
  });

  it('checks the type against the chosen laptop, naming it and listing what it takes', () => {
    const laptop = { name: 'Laser laptop', allowedExtensions: ['svg', 'dxf'] };

    expect(dropoffFileProblem({ name: 'part.stl', size: 1000 }, laptop)).toBe(
      "Laser laptop can't open .stl files. It takes: svg, dxf.",
    );
    expect(dropoffFileProblem({ name: 'logo.SVG', size: 1000 }, laptop)).toBeNull();
  });

  it('falls back to the default types for a laptop with no list of its own', () => {
    const laptop = { name: 'Old laptop', allowedExtensions: [] };

    expect(dropoffFileProblem({ name: 'part.stl', size: 1000 }, laptop)).toBeNull();
    expect(dropoffFileProblem({ name: 'run.exe', size: 1000 }, laptop)).toMatch(/svg, dxf, ai/);
  });

  it('leaves the type alone until a laptop is chosen', () => {
    expect(dropoffFileProblem({ name: 'run.exe', size: 1000 })).toBeNull();
  });

  it('asks for a file type when the name has none', () => {
    expect(dropoffFileProblem({ name: 'README', size: 10 })).toMatch(/no type/i);
    expect(dropoffFileProblem({ name: '.gitignore', size: 10 })).toMatch(/no type/i);
  });

  it('refuses an empty file and one over the size limit, with the sizes in words', () => {
    expect(dropoffFileProblem({ name: 'a.svg', size: 0 })).toMatch(/empty/i);
    expect(dropoffFileProblem({ name: 'a.stl', size: DROPOFF_MAX_BYTES + 1 })).toMatch(/50 MB/);
  });
});

describe('formatSize', () => {
  it('uses the unit that reads best', () => {
    expect(formatSize(500)).toBe('500 B');
    expect(formatSize(20_480)).toBe('20 KB');
    expect(formatSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatSize(30 * 1024 * 1024)).toBe('30 MB');
  });
});

describe('status words', () => {
  it('says each status in plain words', () => {
    expect(dropoffStatus('UPLOADING').label).toBe('Uploading');
    expect(dropoffStatus('WAITING').label).toBe('Waiting for the laptop');
    expect(dropoffStatus('DELIVERED').label).toBe('On the desktop');
    expect(dropoffStatus('FAILED').label).toBe('Did not arrive');
    expect(dropoffStatus('CANCELLED').label).toBe('Cancelled');
    expect(dropoffStatus('EXPIRED').label).toBe('Expired');
  });

  it('explains a failure with the laptop’s reason, or a general line', () => {
    expect(dropoffStatusNote({ status: 'FAILED', failureReason: 'Disk full' })).toBe('Disk full');
    expect(dropoffStatusNote({ status: 'FAILED', failureReason: null })).toMatch(/could not save/i);
    expect(dropoffStatusNote({ status: 'EXPIRED', failureReason: null })).toMatch(/removed/i);
    expect(dropoffStatusNote({ status: 'DELIVERED', failureReason: null })).toBeNull();
  });

  it('counts only uploading and waiting as in progress', () => {
    expect(isDropoffActive('UPLOADING')).toBe(true);
    expect(isDropoffActive('WAITING')).toBe(true);
    expect(isDropoffActive('DELIVERED')).toBe(false);
  });
});

describe('file types typed by an admin', () => {
  it('cleans the list: lower case, no dots, no repeats, any separator', () => {
    expect(parseExtensions(' SVG, .dxf;  *.STL  svg ')).toEqual(['svg', 'dxf', 'stl']);
    expect(parseExtensions('')).toEqual([]);
    expect(parseExtensions(' , ')).toEqual([]);
  });

  it('names the first entry that is not a file type', () => {
    expect(extensionsProblem(['svg', '3mf'])).toBeNull();
    expect(extensionsProblem(['svg', 'a/b'])).toMatch(/"a\/b" is not a file type/);
  });

  it('shortens a long list for a card', () => {
    expect(compactExtensions(['svg', 'dxf'])).toBe('svg, dxf');
    expect(compactExtensions(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 3)).toBe('a, b, c +5 more');
  });
});
