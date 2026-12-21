export const ORG_CHART = `flowchart TD
  accTitle: Acme leadership
  accDescr: Who reports to whom.
  ada[Ada Lovelace<br>Chief executive] --> grace[Grace Hopper<br>Engineering]
  ada --> kat[Katherine Johnson<br>Operations]
  grace --> linus[Linus Pauling<br>Platform]
  grace --> mary[Mary Jackson<br>Product]
  mary --> alan[Alan Turing<br>Research]
  kat --> joan[Joan Clarke<br>Support]`;

export const ORG_IMAGES = {
  ada: picture("#0f766e", "#99f6e4"),
  grace: picture("#6d28d9", "#ddd6fe"),
  kat: picture("#b45309", "#fde68a"),
  mary: picture("#be123c", "#fecdd3"),
  joan: "/this-picture-is-missing.png",
};

export const TREE_CHART = `flowchart LR
  accTitle: Shop pages
  home[Home] --> products[Products] & account[Account] & help[Help]
  products --> women[Women] & men[Men] & sale[Sale]
  account --> orders[Orders] & returns[Returns and refunds]`;

export const ERROR_CHART = `flowchart TD
  ada[Ada] --> grace[Grace]
  ada -->|mentors| linus{Linus}
  grace --> linus
  linus --> ada`;

function picture(background: string, foreground: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><rect width="36" height="36" fill="${background}"/><circle cx="18" cy="14" r="6" fill="${foreground}"/><path d="M5 36a13 13 0 0 1 26 0z" fill="${foreground}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
