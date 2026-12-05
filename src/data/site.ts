// Site-wide settings: title, top navigation and social links.
// (Replaces Jekyll's _config.yml title fields and _data/settings.yml.)

export const SITE = {
  title: 'Satya Praneet Challapilla',
  description: 'A record of my interests and personality',
  author: 'Satya Praneet Challapilla',
};

// Top navigation, in order. `href` must match the page's address.
export const NAV = [
  { name: 'Chapters', href: '/chapters/' },
  { name: 'Notebook', href: '/notebook/' },
  { name: 'Before the MSc', href: '/before-msc/' },
  { name: 'About', href: '/about/' },
  { name: 'Resumé', href: '/resume/' },
  { name: 'Contact', href: '/contact/' },
];

// Icons are Font Awesome 4 names (served from this site, not a CDN).
export const SOCIAL = [
  { icon: 'github', label: 'GitHub', href: 'https://www.github.com/satyapraneet63' },
  { icon: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/satya-praneet-challapilla' },
  { icon: 'instagram', label: 'Instagram', href: 'https://instagram.com/satyapraneet' },
  { icon: 'envelope', label: 'Email', href: 'mailto:satyapraneet63@gmail.com' },
];

// Section index pages, addressable by key in relationships.json
// (ordinary pages are addressed by the `key:` in their front matter).
export const SECTIONS: Record<string, { title: string; href: string }> = {
  chapters: { title: 'Chapters', href: '/chapters/' },
  notebook: { title: 'Notebook', href: '/notebook/' },
  'before-msc': { title: 'Before the MSc', href: '/before-msc/' },
};
