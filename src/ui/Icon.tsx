import { MaterialIcons } from '@expo/vector-icons';
import type { StyleProp, TextStyle } from 'react-native';

/**
 * The app's icon layer. The app-design mockups set icons in Material Symbols
 * Outlined; the bundled, zero-native-build equivalent is `@expo/vector-icons`
 * MaterialIcons. Screens reference a small set of **semantic** names here so the
 * concrete glyph can be swapped in one place without touching call sites.
 */
export type IconName =
  // chrome
  | 'menu'
  | 'back'
  | 'sync'
  | 'search'
  | 'more'
  | 'close'
  | 'check'
  | 'chevron'
  | 'add'
  | 'send'
  | 'info'
  // tabs
  | 'home'
  | 'chat'
  | 'files'
  | 'projects'
  | 'settings'
  // feature / settings rows
  | 'palette'
  | 'models'
  | 'agent'
  | 'knowledge'
  | 'scheduler'
  | 'notifications'
  | 'devices'
  | 'export'
  | 'speech'
  | 'align'
  | 'data'
  | 'terminal'
  | 'edit'
  | 'key'
  | 'fingerprint'
  | 'verified'
  | 'lock'
  | 'parity'
  | 'folder'
  | 'link';

/** Semantic name → MaterialIcons glyph. */
const GLYPH: Record<IconName, keyof typeof MaterialIcons.glyphMap> = {
  menu: 'menu',
  back: 'arrow-back',
  sync: 'sync',
  search: 'search',
  more: 'more-vert',
  close: 'close',
  check: 'check',
  chevron: 'chevron-right',
  add: 'add',
  send: 'arrow-upward',
  info: 'info-outline',
  home: 'home',
  chat: 'chat-bubble-outline',
  files: 'folder-open',
  projects: 'widgets',
  settings: 'settings',
  palette: 'palette',
  models: 'smart-toy',
  agent: 'psychology',
  knowledge: 'library-books',
  scheduler: 'schedule',
  notifications: 'notifications-none',
  devices: 'devices',
  export: 'ios-share',
  speech: 'record-voice-over',
  align: 'format-align-left',
  data: 'data-object',
  terminal: 'terminal',
  edit: 'edit-note',
  key: 'key',
  fingerprint: 'fingerprint',
  verified: 'verified-user',
  lock: 'enhanced-encryption',
  parity: 'sync-alt',
  folder: 'folder-open',
  link: 'link',
};

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}

/** A Material icon at the requested size/colour. */
export function Icon({ name, size = 22, color, style }: IconProps) {
  return <MaterialIcons name={GLYPH[name]} size={size} color={color} style={style} />;
}
