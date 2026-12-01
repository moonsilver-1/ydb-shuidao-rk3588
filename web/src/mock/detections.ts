import { patrolPhoto } from '@/data/patrolPhotos';
import dayjs from 'dayjs';
import type { DetectionBox, DetectionRecord, PestKey, Severity } from '@/types/domain';
import { makeRng } from '@/mock/random';
import { cameras, plotById } from '@/mock/farm';
import { computeVisualRisk } from '@/utils/risk';

/**
 * 检测记录 Mock：过去 7 天，每个摄像头每天若干条自动巡检记录。
 * P01（稻瘟高发）、P03（纹枯+飞虱）、P07（卷叶螟+二化螟）为演示重点地块。
 */

const PLOT_PESTS: Record<string, PestKey[]> = {
  P01: ['rice_blast', 'brown_spot'],
  P02: ['rice_blast'],
  P03: ['sheath_blight', 'rice_planthopper'],
  P04: ['brown_spot'],
  P05: ['bacterial_streak'],
  P06: ['rice_planthopper'],
  P07: ['rice_leaf_roller', 'striped_stem_borer'],
  P08: ['brown_spot'],
};

function severityOf(r: ReturnType<typeof makeRng>, risk: number): Severity {
  const roll = r.next() * 100;
  if (risk >= 75) return roll < 45 ? '严重' : '偏重';
  if (risk >= 55) return roll < 30 ? '严重' : roll < 70 ? '偏重' : '中等';
  if (risk >= 35) return roll < 25 ? '偏重' : roll < 75 ? '中等' : '轻微';
  return roll < 70 ? '轻微' : '中等';
}

function sampleFrame(seed: number, pestPool: PestKey[], intensity: number) {
  const r = makeRng(seed);
  const count = Math.round(r.float(0.5, 1.4) * intensity);
  const pest = count ? r.pick(pestPool) : 'healthy';
  const photo = patrolPhoto(pest, seed);
  const boxes: DetectionBox[] = [];
  if (pest !== 'healthy') {
    // Historical insect observations have no source photo or localized coordinates.
    const regions = photo?.regions ?? Array.from({ length: count }, () => undefined);
    for (const bbox of regions) {
      const severity = severityOf(r, intensity * 55);
      boxes.push({
        id: 'B' + seed + '-' + (boxes.length + 1),
        pest, severity, bbox,
        confidence: r.float(0.62, 0.97, 3),
        lesionAreaPct: r.float(0.5, severity === '严重' ? 9 : severity === '偏重' ? 5.5 : 3, 2),
      });
    }
  }
  return { imageUrl: photo?.imageUrl, boxes };
}

/** 以当前时间为基准，保证检测记录始终包含"最新"数据 */
const NOW = dayjs();
let seq = 0;

export const detectionRecords: DetectionRecord[] = (() => {
  const out: DetectionRecord[] = [];
  for (const camera of cameras) {
    const p = plotById(camera.plotId);
    const pool = PLOT_PESTS[p.id] ?? ['brown_spot'];
    const intensity = Math.max(0.4, p.visualRisk / 55);
    for (let d = 7; d >= 0; d--) {
      // 白天每 2 小时一次巡检（07/09/11/13/15/17 时）
      const perDay = 6;
      for (let k = 0; k < perDay; k++) {
        const hour = [7, 9, 11, 13, 15, 17][k] ?? 9;
        const ts = NOW.subtract(d, 'day').hour(hour).minute(makeRng(seq * 7 + k).int(0, 45));
        if (ts.isAfter(NOW)) continue;
        seq += 1;
        const seed = 50000 + seq * 13;
        const { imageUrl, boxes } = sampleFrame(seed, pool, intensity);
        out.push({
          id: `D${String(seq).padStart(4, '0')}`,
          time: ts.toISOString(),
          plotId: p.id,
          cameraId: camera.id,
          source: k === perDay - 1 && d % 3 === 0 ? 'scheduled_capture' : 'auto_patrol',
          boxes,
          visualRisk: computeVisualRisk(boxes),
          inferenceMs: makeRng(seed + 3).int(31, 46),
          imageSeed: seed,
          imageUrl,
          handled: d >= 2 ? true : p.compositeRisk < 55,
        });
      }
    }
  }
  return out.sort((a, b) => (a.time < b.time ? 1 : -1));
})();

export const detectionById = (id: string): DetectionRecord | undefined =>
  detectionRecords.find((d) => d.id === id);

/** 今日最新一条各摄像头记录（实时监测页用） */
export const latestDetections: DetectionRecord[] = cameras
  .map(camera => detectionRecords.find(d => d.cameraId === camera.id)!)
  .filter(Boolean);
