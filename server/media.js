import { createHash } from 'node:crypto';
import { HttpError } from './http.js';

export const maxImageBytes = 12 * 1024 * 1024;
export const uploadPath = /^\/media\/uploads\/([a-f0-9]{64}\.(?:jpg|png|webp|gif))$/;
export const imageTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

export function uploadExtension(data) {
  if (data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
  if (data.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg';
  if (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return 'webp';
  if (/^GIF8[79]a$/.test(data.subarray(0, 6).toString())) return 'gif';
  throw new HttpError(415, '请选择 PNG、JPEG、WebP 或 GIF 图片。');
}

export function mediaName(data) {
  return `${createHash('sha256').update(data).digest('hex')}.${uploadExtension(data)}`;
}
