import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { dropoffAdminApi, dropoffApi } from './dropoff';
import { apiRequest } from './base';
import { putToStorage } from '@/lib/video-upload';

vi.mock('./base', () => ({ apiRequest: vi.fn() }));
vi.mock('@/lib/video-upload', () => ({ putToStorage: vi.fn() }));

const request = apiRequest as Mock;

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue(undefined);
});

describe('dropoffApi', () => {
  it('lists the laptops', async () => {
    await dropoffApi.listLaptops();

    expect(request).toHaveBeenCalledWith(
      '/api/v1/dropoffs/laptops',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('asks for my drop-offs with the paging the jobs list uses', async () => {
    await dropoffApi.listMine({ page: 1, pageSize: 10 });

    expect(request.mock.calls[0][0]).toBe('/api/v1/dropoffs?page=1&pageSize=10');
  });

  it('creates a drop-off with the file’s name, size and laptop', async () => {
    await dropoffApi.create({ fileName: 'a.svg', sizeBytes: 5, laptopId: 2 });

    const [url, options] = request.mock.calls[0];
    expect(url).toBe('/api/v1/dropoffs');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ fileName: 'a.svg', sizeBytes: 5, laptopId: 2 });
  });

  it('puts the file to the upload URL with no extra headers', async () => {
    const file = new File(['x'], 'a.svg');
    const onProgress = vi.fn();
    await dropoffApi.uploadFile('https://s/put', file, onProgress);

    expect(putToStorage).toHaveBeenCalledWith('https://s/put', {}, file, onProgress, undefined);
  });

  it('completes and cancels by id', async () => {
    await dropoffApi.completeUpload(7);
    await dropoffApi.cancel('abc');

    expect(request.mock.calls[0][0]).toBe('/api/v1/dropoffs/7/complete-upload');
    expect(request.mock.calls[1][0]).toBe('/api/v1/dropoffs/abc/cancel');
    expect(request.mock.calls[1][1].method).toBe('POST');
  });
});

describe('dropoffAdminApi', () => {
  it('adds, rotates and removes laptops', async () => {
    await dropoffAdminApi.addLaptop('Laser laptop');
    await dropoffAdminApi.rotateToken(3);
    await dropoffAdminApi.removeLaptop(3);

    expect(request.mock.calls[0][0]).toBe('/api/v1/admin/dropoff/laptops');
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ name: 'Laser laptop' });
    expect(request.mock.calls[1][0]).toBe('/api/v1/admin/dropoff/laptops/3/rotate-token');
    expect(request.mock.calls[2][0]).toBe('/api/v1/admin/dropoff/laptops/3');
    expect(request.mock.calls[2][1].method).toBe('DELETE');
  });

  it('sends the file types only when given, and patches a laptop by id', async () => {
    await dropoffAdminApi.addLaptop('CNC laptop', ['stl', 'gcode']);
    await dropoffAdminApi.updateLaptop(4, { name: 'CNC 1', allowedExtensions: [] });

    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
      name: 'CNC laptop',
      allowedExtensions: ['stl', 'gcode'],
    });
    expect(request.mock.calls[1][0]).toBe('/api/v1/admin/dropoff/laptops/4');
    expect(request.mock.calls[1][1].method).toBe('PATCH');
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      name: 'CNC 1',
      allowedExtensions: [],
    });
  });

  it('lists every member’s drop-offs with a snapshot for the later pages', async () => {
    await dropoffAdminApi.listDropoffs({
      page: 2,
      pageSize: 20,
      snapshotCreatedBefore: '2026-12-08T12:00:00Z',
    });

    expect(request.mock.calls[0][0]).toBe(
      '/api/v1/admin/dropoff/dropoffs?page=2&pageSize=20&snapshotCreatedBefore=2026-12-08T12%3A00%3A00Z',
    );
  });
});
