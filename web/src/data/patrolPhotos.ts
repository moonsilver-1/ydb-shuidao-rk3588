import type { DetectionBox, PestKey } from '@/types/domain';

type Photo = { imageUrl: string; regions: NonNullable<DetectionBox['bbox']>[] };

// Landmarks measured on 300 × 400 previews of each uncropped original, from the top left.
function photo(name: string, rects: [number, number, number, number][]): Photo {
  return {
    imageUrl: '/demo-images/' + name + '.jpg',
    regions: rects.map(([left, top, right, bottom]) => [left / 300, top / 400, (right - left) / 300, (bottom - top) / 400]),
  };
}

export const patrolPhotos: Partial<Record<PestKey | 'healthy', Photo[]>> = {
  rice_blast: [
    photo('leaf_blast_1', [[155, 204, 175, 262], [150, 159, 166, 186], [165, 168, 177, 193]]),
    photo('leaf_blast_2', [[130, 206, 142, 249], [108, 326, 119, 374]]),
  ],
  sheath_blight: [
    photo('sheath_blight_1', [[135, 66, 149, 177], [181, 140, 192, 197]]),
    photo('sheath_blight_2', [[147, 102, 182, 211]]),
  ],
  brown_spot: [
    photo('brown_spot_1', [[146, 243, 155, 261], [133, 264, 142, 278], [163, 192, 171, 208]]),
    photo('brown_spot_2', [[67, 173, 80, 190], [57, 104, 64, 121], [182, 98, 196, 116]]),
  ],
  bacterial_streak: [
    photo('bacterial_streak_1', [[135, 53, 146, 144], [145, 144, 165, 341]]),
    photo('bacterial_streak_2', [[134, 83, 146, 127], [153, 216, 169, 267]]),
  ],
  healthy: [photo('healthy_1', []), photo('healthy_2', [])],
};

export function patrolPhoto(pest: PestKey | 'healthy', seed: number) {
  const photos = patrolPhotos[pest];
  return photos?.[Math.abs(seed) % photos.length];
}
