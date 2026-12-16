/**
 * Metro asset module declarations for font files bundled in the app.
 * `require('*.ttf')` resolves to a Metro asset module id (a number), which is
 * exactly the `FontSource` shape `expo-font` accepts.
 */
declare module '*.ttf' {
  const source: number;
  export default source;
}

declare module '*.otf' {
  const source: number;
  export default source;
}

/** Global CSS is web-only (Metro turns it into a no-op module on native). */
declare module '*.css';
