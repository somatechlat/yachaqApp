import { useState, type ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import { Icon, type IconName, YachaqText } from '@/ui';

/**
 * Presentation atoms for the "Dispositivos" screen (mock:
 * design/yachaq-settings-ux.html, frame 3 + its orange annotations).
 *
 * They mirror the mock's classes one by one (`.sect-lbl`, `.pill.brand`,
 * `.chip`, `.list`, `.row`, `.scope-card`, `.acc`, `.actrow`) so the built screen
 * is the approved look. Pure presentation: every string and every value is
 * supplied by the caller as real data — nothing here invents content.
 */

/** Palette from the approved mock: `--ok`, `--warn`, and frame 3's unpair red. */
export const OK = '#22B46E';
export const WARN = '#D9534F';
export const DANGER = '#C0392B';

/** Mono section label (mock `.sect-lbl`). */
export function SectLabel({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <YachaqText role="eyebrow" size={8.5} tracking={0.15} color={theme.colors.subtle} style={style}>
      {children}
    </YachaqText>
  );
}

/** Dot + mono label on a translucent brand pill (mock `.pill.brand`). */
export function DotPill({ label, style }: { label: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.rem * 0.45,
          alignSelf: 'flex-start',
          paddingHorizontal: theme.rem * 0.8,
          paddingVertical: theme.rem * 0.37,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.brandSoft,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.brandLine,
        },
        style,
      ]}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.brand }} />
      <YachaqText role="pill" color={theme.colors.brand}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Translucent chip (mock `.chip`): brand, gray or ok tone. */
export function Chip({ label, tone = 'brand' }: { label: string; tone?: 'brand' | 'gray' | 'ok' }) {
  const theme = useTheme();
  const background =
    tone === 'ok' ? 'rgba(34,180,110,0.15)' : tone === 'gray' ? theme.colors.card : theme.colors.chip;
  const colour = tone === 'ok' ? OK : tone === 'gray' ? theme.colors.muted : theme.colors.brand;
  return (
    <View
      style={{
        backgroundColor: background,
        borderRadius: theme.radius.pill,
        paddingVertical: theme.rem * 0.37,
        paddingHorizontal: theme.rem * 0.73,
        borderWidth: tone === 'gray' ? theme.space.hairline : 0,
        borderColor: theme.colors.border,
      }}
    >
      <YachaqText role="body" weight={600} size={theme.rem * 0.72} color={colour}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Hairline list group (mock `.list`) — rows sit edge-to-edge inside it. */
export function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.card,
          backgroundColor: theme.colors.card,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Small rounded icon tile (mock `.row-ico`), optionally in the ok-green tint. */
export function RowIcon({ name, tone = 'neutral', size = 35 }: { name: IconName; tone?: 'neutral' | 'ok'; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size > 40 ? 15 : 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tone === 'ok' ? 'rgba(34,180,110,0.15)' : theme.colors.surfaceAlt,
        borderWidth: tone === 'ok' ? 0 : theme.space.hairline,
        borderColor: theme.colors.border,
        flexShrink: 0,
      }}
    >
      <Icon name={name} size={size * 0.55} color={tone === 'ok' ? OK : theme.colors.text} />
    </View>
  );
}

/**
 * Security state row (mock `.row` in the "Estado de seguridad" list): an
 * ok-tinted icon, a title, a one-line human explanation and optional chips.
 */
export function SecurityRow({
  icon,
  title,
  desc,
  chips,
  divider = true,
}: {
  icon: IconName;
  title: string;
  desc: string;
  chips?: ReactNode;
  divider?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.rem * 0.8,
        paddingHorizontal: theme.rem * 0.95,
        paddingVertical: theme.rem * 0.9,
        borderBottomWidth: divider ? theme.space.hairline : 0,
        borderBottomColor: theme.colors.border,
      }}
    >
      <RowIcon name={icon} tone="ok" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 0.92}>
          {title}
        </YachaqText>
        <YachaqText role="body" muted size={theme.rem * 0.77} style={{ marginTop: 2, lineHeight: theme.rem * 1.15 }}>
          {desc}
        </YachaqText>
        {chips !== undefined ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.45, marginTop: theme.rem * 0.55 }}>
            {chips}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Human permission card (mock `.scope-card`): icon + title, one-line meaning,
 * and a "ver detalle" toggle that reveals the real server tokens (mono). The
 * tokens themselves are never shown until asked for.
 */
export function ScopeCard({
  icon,
  title,
  titleMono = false,
  desc,
  tokens,
  detailLabel,
  tokensLabel,
}: {
  icon: IconName;
  title: string;
  /** True when the title is a raw server token (shown honestly in mono). */
  titleMono?: boolean;
  desc: string;
  /** The real scope tokens the server issued, in server order. */
  tokens: string[];
  detailLabel: string;
  tokensLabel: string;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View
      style={{
        backgroundColor: theme.colors.card,
        borderRadius: theme.radius.card,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        paddingHorizontal: theme.rem * 0.95,
        paddingTop: theme.rem * 0.9,
        paddingBottom: open ? theme.rem * 0.9 : theme.rem * 0.35,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.65 }}>
        <RowIcon name={icon} size={32} />
        {titleMono ? (
          <YachaqText role="code" size={theme.rem * 0.85}>
            {title}
          </YachaqText>
        ) : (
          <YachaqText role="body" weight={600} size={theme.rem * 0.92}>
            {title}
          </YachaqText>
        )}
      </View>
      <YachaqText role="body" muted size={theme.rem * 0.77} style={{ marginTop: 4, lineHeight: theme.rem * 1.15 }}>
        {desc}
      </YachaqText>
      {open ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: theme.rem * 0.5,
            marginTop: theme.rem * 0.6,
            paddingTop: theme.rem * 0.6,
            borderTopWidth: theme.space.hairline,
            borderTopColor: theme.colors.border,
            borderStyle: 'dashed',
          }}
        >
          <YachaqText
            role="code"
            size={8}
            color={theme.colors.subtle}
            style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}
          >
            {tokensLabel}
          </YachaqText>
          {tokens.map((token) => (
            <View
              key={token}
              style={{
                backgroundColor: theme.colors.chip,
                borderRadius: 7,
                paddingHorizontal: theme.rem * 0.55,
                paddingVertical: 3,
              }}
            >
              <YachaqText role="code" size={theme.rem * 0.66} color={theme.colors.brand}>
                {token}
              </YachaqText>
            </View>
          ))}
        </View>
      ) : null}
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityLabel={detailLabel}
        accessibilityState={{ expanded: open }}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.35 }}>
          <YachaqText
            role="code"
            size={8}
            color={theme.colors.brand}
            style={{ textTransform: 'uppercase', letterSpacing: 0.9 }}
          >
            {detailLabel}
          </YachaqText>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon name="chevron" size={13} color={theme.colors.brand} />
          </View>
        </View>
      </Pressable>
    </View>
  );
}

export type ShareOutcome = 'shared' | 'dismissed' | 'error';

/**
 * One technical block inside the "Detalles técnicos" accordion (mock
 * `.mono-spec`): label, mono value and an honest share action. There is no
 * clipboard library in the app, so the action opens the system share sheet and
 * is labelled "Compartir" — never a fake "Copiar".
 */
export function TechBlock({
  label,
  value,
  explain,
  shareLabel,
  sharedLabel,
  failedLabel,
  onShare,
}: {
  label: string;
  /** `null` → honest "Sin datos" and no share action (nothing real to send). */
  value: string | null;
  /** Plain-Spanish note under the value (the fingerprint explanation). */
  explain?: string;
  shareLabel: string;
  sharedLabel: string;
  failedLabel: string;
  onShare: (value: string) => Promise<ShareOutcome>;
}) {
  const theme = useTheme();
  const [flash, setFlash] = useState<string | null>(null);

  const handleShare = async () => {
    if (value === null) return;
    const outcome = await onShare(value);
    const label = outcome === 'shared' ? sharedLabel : outcome === 'error' ? failedLabel : null;
    if (label === null) return;
    setFlash(label);
    setTimeout(() => setFlash(null), 2000);
  };

  return (
    <View
      style={{
        paddingHorizontal: theme.rem * 0.95,
        paddingVertical: theme.rem * 0.8,
        borderBottomWidth: theme.space.hairline,
        borderBottomColor: theme.colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.6 }}>
        <YachaqText
          role="code"
          size={8.5}
          color={theme.colors.subtle}
          style={{ flex: 1, textTransform: 'uppercase', letterSpacing: 0.7 }}
        >
          {label}
        </YachaqText>
        {value !== null ? (
          <Pressable
            onPress={() => void handleShare()}
            accessibilityRole="button"
            accessibilityLabel={`${shareLabel}: ${label}`}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.rem * 0.35 }}
          >
            <YachaqText role="code" size={8.5} color={flash === null ? theme.colors.brand : theme.colors.muted}>
              {flash ?? shareLabel}
            </YachaqText>
          </Pressable>
        ) : null}
      </View>
      <YachaqText role="code" muted={value === null} size={theme.rem * 0.78} style={{ marginTop: 2 }}>
        {value ?? '—'}
      </YachaqText>
      {explain !== undefined ? (
        <YachaqText role="body" muted size={theme.rem * 0.74} style={{ marginTop: 5, lineHeight: theme.rem * 1.2 }}>
          {explain}
        </YachaqText>
      ) : null}
    </View>
  );
}

/**
 * Action-row button (mock `.btn`, radius 13px / min-height 46px) — the app's
 * pill `Button` is the wrong shape for this mock's action rows, so the frame-3
 * geometry lives here on the shared theme tokens.
 */
export function ActionBtn({
  label,
  variant = 'ghost',
  onPress,
  disabled = false,
  style,
}: {
  label: string;
  variant?: 'primary' | 'ghost' | 'danger';
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const [pressed, setPressed] = useState(false);
  const background =
    variant === 'primary' ? (pressed ? theme.raw.ink : theme.colors.brand) : pressed ? theme.colors.brandSoft : 'transparent';
  const colour = variant === 'primary' ? theme.colors.onBrand : variant === 'danger' ? DANGER : theme.colors.text;
  const border =
    variant === 'primary'
      ? {}
      : { borderWidth: theme.space.hairline, borderColor: variant === 'danger' ? DANGER : theme.colors.border };
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={[{ flex: 1 }, style]}
    >
      <View
        style={{
          minHeight: 46,
          borderRadius: 13,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: theme.rem * 0.45,
          paddingVertical: theme.rem * 0.75,
          backgroundColor: background,
          opacity: disabled ? 0.5 : 1,
          ...border,
        }}
      >
        <YachaqText role="body" weight={700} size={theme.rem * 0.92} color={colour} style={{ textAlign: 'center' }}>
          {label}
        </YachaqText>
      </View>
    </Pressable>
  );
}
