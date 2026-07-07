// Ambient declarations for side-effect CSS imports — the self-hosted fonts
// (@fontsource) and the app stylesheet in main.tsx. Vite bundles these at build
// time; this tells TypeScript the imports are valid. The app imports no other
// asset types, so a full `vite/client` reference isn't needed (and would trip
// the linter's no-triple-slash-reference rule).
declare module "*.css" {}
