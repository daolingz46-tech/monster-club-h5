import { Compass, Crosshair, ScanLine, UsersRound } from '@lucide/vue';
import referencePreviews from './content/reference-previews.json';

export const artworkIcons = {
  team: UsersRound,
  target: Crosshair,
  compass: Compass,
  review: ScanLine,
};

const prices = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const decimalPrices = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatPrice(cents) {
  return (cents % 100 ? decimalPrices : prices).format(cents / 100);
}

export function startingPrice(service) {
  return Math.min(...service.plans.map(plan => plan.priceCents));
}

export function assetUrl(path) {
  return path.startsWith('/media/') ? `${import.meta.env.BASE_URL}${path.slice(1)}` : path;
}

const referencePrefix = '/media/reference/';
const compactImages = new Set(referencePreviews);
export const storefrontChannel = new URLSearchParams(window.location.search).get('channel') === 'wechat' || /MicroMessenger/i.test(navigator.userAgent) ? 'wechat' : 'h5';

export function compactAssetUrl(path) {
  const name = path.startsWith(referencePrefix) ? path.slice(referencePrefix.length) : '';
  if (compactImages.has(name)) return assetUrl(`${referencePrefix}compact-v1/${name}`);
  return undefined;
}

export const previewAssetUrl = path => compactAssetUrl(path) ?? assetUrl(path);

export function isAccentLight(color) {
  const channels = [1, 3, 5].map(start => {
    const value = Number.parseInt(color.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 >= 0.179;
}
