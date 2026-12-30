// Every distinct template on the site. Shared by layout.spec.ts's overflow
// sweep and caret.spec.ts's single-caret sweep so a route added to one
// cannot silently drop out of the other's coverage.
export const ROUTES = [
  '/entries/distributed-lock-in-node-js/', // interactive figures
  '/entries/modern-webapps-with-elixir-phoenix-typescript-react/', // the longest
  '/entries/https-for-your-homelab/',
  '/',
  '/posts/',
  '/tags/leadership/',
  '/about/',
  '/courses/',
  '/reading/',
  '/src/',
  '/system/',
  '/404',
];
