import { validateContent } from '../src/content/schema.js';

const pick = (source, keys) => Object.fromEntries(keys.split(' ').map(key => [key, source[key]]));
const rows = (items, keys) => items.map(item => pick(item, keys));

// Only client-visible fields from the editor enter the public site configuration.
export function publicContent(value) {
  const { version, club, entry, theme, home, categories, services, members, posts, checkout, navigation } = validateContent(value);
  return {
    version,
    club: {
      ...pick(club, 'name tagline logo versionText'),
      support: pick(club.support, 'title description hours contact url'),
      announcement: pick(club.announcement, 'label text postId'),
      recruitment: pick(club.recruitment, 'label url'),
    },
    entry: {
      ...pick(entry, 'enabled revision navTitle title message footer consentLabel buttonLabel policyTitle'),
      checks: rows(entry.checks, 'title desc'),
      agreement: pick(entry.agreement, 'title body'), privacy: pick(entry.privacy, 'title body'),
    },
    theme: pick(theme, 'style accent'),
    navigation: rows(navigation, 'id label visible image activeImage'),
    home: {
      ...pick(home, 'bannerImage bannerHeight goodsColumns shortcutColumns noticeDetail noticeAuto'),
      sections: rows(home.sections, 'id visible'),
      headings: pick(home.headings, 'categories featured updates'),
      slides: rows(home.slides, 'id title description image buttonText buttonTarget showOn'),
      shortcuts: rows(home.shortcuts, 'id title color target href image showOn'),
    },
    categories: categories.map(item => ({ ...pick(item, 'id title description icon image'), children: rows(item.children, 'id title image') })),
    services: services.map(item => ({
      ...pick(item, 'id categoryId subCategoryId title summary description image gallery tone featured enabled originPriceCents salesText platforms'),
      plans: rows(item.plans, 'id name duration priceCents description'), addons: rows(item.addons, 'id name priceCents'),
    })),
    members: rows(members, 'id name role group bio categoryIds available image'),
    posts: rows(posts, 'id title summary body date official'),
    checkout: pick(checkout, 'enabled requireLogin notice gameIdLabel gameIdPlaceholder platformLabel noteLabel notePlaceholder paymentInstructions paymentQr'),
  };
}
