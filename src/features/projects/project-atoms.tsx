import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  Pressable,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import {
  activateProject,
  deactivateProject,
  parseChatProjectRef,
  type ChatProjectRef,
} from '@/api/projects';
import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useLocaleStore, useT } from '@/i18n';
import { useChatStore } from '@/state/chat-store';
import { useTheme } from '@/theme';
import { Icon, type IconName, YachaqText } from '@/ui';

/**
 * Shared building blocks for the Projects module (mockups
 * `design/yachaq-projects-wizard.html` screens 1.1–3.3). Spanish-first strings
 * that live here inline (to extract into `src/i18n/messages.ts`):
 * 'Espacios de trabajo', 'Un lugar para cada tema', 'Cada proyecto tiene sus
 * archivos, sus instrucciones y su propio contexto para el agente.', 'Crear
 * proyecto', 'Tus proyectos', 'Acciones', 'Importar desde Git', 'Clonar un
 * repositorio existente', 'Ver archivos', 'en uso', 'Usar en este chat',
 * 'Quitar de este chat', 'El agente trabaja dentro del proyecto', 'Abre un chat
 * para usar este proyecto allí.', field labels and validation messages.
 *
 * Nothing is decorative data: every chip, row and value on these screens is
 * read from the real `POST /api/projects` handlers or from the real chat
 * snapshot. See `src/api/projects.ts` for the wire contract.
 */

/* ------------------------------------------------------------------ palette */

/** The six project colours shown by the mock's colour picker (screen 2.1). */
export const PROJECT_COLORS: readonly string[] = [
  '#FF4D00',
  '#22B46E',
  '#3B82F6',
  '#A855F7',
  '#D9534F',
  '#F59E0B',
];

/** Danger red (mock's destructive rows) — an explicit mock colour, like the dots. */
export const DANGER = '#D9534F';

/**
 * Server default `FileStructureInjectionSettings` for a brand-new project
 * (`agent-zero/helpers/projects.py::_default_file_structure_settings`), and the
 * real default gitignore shipped at `agent-zero/conf/projects.default.gitignore`.
 */
export const DEFAULT_FILE_STRUCTURE = {
  enabled: true,
  maxDepth: 5,
  maxFiles: 20,
  maxFolders: 20,
  maxLines: 250,
  gitignore: [
    '# Python environments & cache',
    'venv/**',
    '.venv/**',
    '**/__pycache__/**',
    '',
    '# Node.js dependencies',
    '**/node_modules/**',
    '**/.npm/**',
    '',
    '# Version control metadata',
    '**/.git/**',
    '',
  ].join('\n'),
} as const;

/* -------------------------------------------------------------- mock atoms */

/** Mono section label (mock `.sect-lbl`). */
export function SectLabel({ children, style }: { children: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <YachaqText role="eyebrow" size={8.5} tracking={0.15} color={theme.colors.subtle} style={style}>
      {children}
    </YachaqText>
  );
}

/** Mono brand kicker inside hero cards (mock `.hero .kick`). */
export function KickLabel({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <YachaqText role="eyebrow" size={8.5} tracking={0.16} color={theme.colors.brand}>
      {children}
    </YachaqText>
  );
}

/** Dot + mono label on a translucent brand pill (mock `.pill.brand`). */
export function DotPill({ label, color }: { label: string; color?: string }) {
  const theme = useTheme();
  const accent = color ?? theme.colors.brand;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.45,
        paddingHorizontal: theme.rem * 0.8,
        paddingVertical: theme.rem * 0.37,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.brandSoft,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.brandLine,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent }} />
      <YachaqText role="pill" color={accent}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Muted dot pill (mock `.pill` / `.chip.gray`) — real secondary states. */
export function GrayPill({ label }: { label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.45,
        paddingHorizontal: theme.rem * 0.8,
        paddingVertical: theme.rem * 0.37,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.surfaceAlt,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
      }}
    >
      <YachaqText role="pill" color={theme.colors.muted}>
        {label}
      </YachaqText>
    </View>
  );
}

/** Hairline list group (mock `.list`). */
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

export interface ActionRowProps {
  icon?: IconName;
  /** Leading letter tile with the project's real colour instead of an icon. */
  letter?: string;
  accent?: string;
  title: string;
  subtitle?: string;
  /** Mono subtitle (folder paths, wire field names). */
  mono?: boolean;
  titleColor?: string;
  /** Right-hand node — a pill, a value, or nothing (the chevron is then drawn). */
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  divider?: boolean;
}

/** One mock `.row`: leading tile, title over subtitle, trailing chip / chevron. */
export function ActionRow({
  icon,
  letter,
  accent,
  title,
  subtitle,
  mono = false,
  titleColor,
  right,
  chevron = true,
  onPress,
  divider = true,
}: ActionRowProps) {
  const theme = useTheme();
  const tileColor = accent ?? theme.colors.brand;
  return (
    <Pressable
      onPress={onPress}
      disabled={onPress === undefined}
      accessibilityRole={onPress === undefined ? undefined : 'button'}
      accessibilityLabel={title}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.85,
        paddingHorizontal: theme.rem * 0.95,
        paddingVertical: theme.rem * 0.9,
        minHeight: 52,
        backgroundColor: pressed && onPress !== undefined ? theme.colors.brandSoft : 'transparent',
        borderTopWidth: divider ? theme.space.hairline : 0,
        borderTopColor: theme.colors.border,
      })}
    >
      {letter !== undefined ? (
        <View
          style={{
            width: 35,
            height: 35,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: `${tileColor}26`,
            flexShrink: 0,
          }}
        >
          <YachaqText role="body" weight={700} size={theme.rem * 1.02} color={tileColor}>
            {letter}
          </YachaqText>
        </View>
      ) : icon !== undefined ? (
        <View
          style={{
            width: 35,
            height: 35,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.colors.surfaceAlt,
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            flexShrink: 0,
          }}
        >
          <Icon name={icon} size={18} color={titleColor ?? theme.colors.text} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 0.94} color={titleColor} numberOfLines={1}>
          {title}
        </YachaqText>
        {subtitle ? (
          <YachaqText
            role={mono ? 'code' : 'body'}
            muted
            size={theme.rem * 0.78}
            numberOfLines={2}
          >
            {subtitle}
          </YachaqText>
        ) : null}
      </View>
      {right}
      {chevron && right === undefined && onPress !== undefined ? (
        <Icon name="chevron" size={18} color={theme.colors.subtle} />
      ) : null}
    </Pressable>
  );
}

/** Hero card (mock `.hero`): mono kicker, serif title, muted body, extra nodes. */
export function HeroCard({
  kick,
  title,
  body,
  children,
  style,
}: {
  kick: string;
  title: string;
  body: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: theme.colors.card,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.planCard,
          padding: theme.rem * 1.25,
          gap: theme.rem * 0.5,
        },
        style,
      ]}
    >
      <KickLabel>{kick}</KickLabel>
      <YachaqText role="display" size={theme.rem * 1.55}>
        {title}
      </YachaqText>
      <YachaqText role="body" muted size={theme.rem * 0.84} style={{ lineHeight: theme.rem * 1.3 }}>
        {body}
      </YachaqText>
      {children}
    </View>
  );
}

/* ------------------------------------------------------------------ fields */

export interface FieldInputProps {
  /** Mono uppercase label inside the box (mock `.field .flabel`). */
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  mono?: boolean;
  multiline?: boolean;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'numeric' | 'url';
  autoCapitalize?: 'none' | 'sentences';
  editable?: boolean;
  minHeight?: number;
  accessibilityLabel: string;
}

/** Mock `.field` box: mono label over a real TextInput. */
export function FieldInput({
  label,
  value,
  onChangeText,
  placeholder,
  mono = false,
  multiline = false,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  editable = true,
  minHeight,
  accessibilityLabel,
}: FieldInputProps) {
  const theme = useTheme();
  const textStyle: TextStyle = {
    color: theme.colors.text,
    fontFamily: mono ? theme.fonts.mono : theme.fonts.body,
    fontSize: theme.rem * (mono ? 0.8 : 0.9),
    padding: 0,
    textAlignVertical: multiline ? 'top' : 'center',
  };
  return (
    <View
      style={{
        backgroundColor: theme.colors.input,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        borderRadius: theme.radius.card,
        paddingHorizontal: theme.rem * 0.85,
        paddingVertical: theme.rem * 0.62,
        minHeight,
        gap: theme.rem * 0.35,
      }}
    >
      {label ? (
        <YachaqText role="eyebrow" size={8} tracking={0.13} color={theme.colors.subtle}>
          {label}
        </YachaqText>
      ) : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.subtle}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        editable={editable}
        accessibilityLabel={accessibilityLabel}
        style={[textStyle, !multiline && { minHeight: theme.rem * 1.2 }]}
      />
    </View>
  );
}

/* ------------------------------------------------------------- colour dots */

export interface ColorSwatchesProps {
  value: string;
  onChange: (color: string) => void;
}

/** Project colour picker (mock 2.1): 32px dots on 44px targets. */
export function ColorSwatches({ value, onChange }: ColorSwatchesProps) {
  const theme = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', gap: theme.rem * 0.25, flexWrap: 'wrap' }}>
      {PROJECT_COLORS.map((color) => {
        const on = value.toLowerCase() === color.toLowerCase();
        return (
          <Pressable
            key={color}
            onPress={() => onChange(color)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t('projects.new.colorA11y').replace('{value}', color)}
            hitSlop={6}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                borderWidth: 2,
                borderColor: on ? theme.colors.brand : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color }} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------- real chat binding */

/**
 * The project bound to the active chat context, read from the real snapshot:
 * `activate` writes `output_data["project"]` on the agent context
 * (`helpers/projects.py`), and `/api/poll` returns it per context.
 */
export function useActiveChatProject(): { contextId: string | null; projectRef: ChatProjectRef | null } {
  const contextId = useChatStore((state) => state.contextId);
  const contexts = useChatStore((state) => state.contexts);
  const projectRef = useMemo(() => {
    const active = contexts.find((context) => context.id === contextId);
    return active ? parseChatProjectRef(active.project) : null;
  }, [contexts, contextId]);
  return { contextId, projectRef };
}

export interface ProjectChatBinding {
  contextId: string | null;
  /** True when this project is the one bound to the active chat context. */
  bound: boolean;
  busy: boolean;
  failure: ApiFailure | null;
  toggle: () => Promise<void>;
}

/**
 * Real "Usar en este chat" behaviour: `activate { context_id, name }` binds the
 * project to the active chat, `deactivate { context_id }` unbinds it. With no
 * chat open (`contextId === null`) callers must show an honest hint instead of
 * a dead button — the agent cannot bind a project to a chat that does not exist.
 */
export function useProjectChatBinding(name: string): ProjectChatBinding {
  const { contextId, projectRef } = useActiveChatProject();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);

  const bound = projectRef?.name === name;

  const toggle = useCallback(async () => {
    if (contextId === null || busy) return;
    setBusy(true);
    setFailure(null);
    const result = bound
      ? await deactivateProject(contextId)
      : await activateProject(contextId, name);
    if (!result.ok) {
      setFailure(result.failure);
    } else {
      // Refresh the real snapshot so the binding state comes from the agent.
      void useChatStore.getState().sync();
    }
    setBusy(false);
  }, [bound, busy, contextId, name]);

  return { contextId, bound, busy, failure, toggle };
}

/**
 * Small real-error line under a group — the human localized sentence (the raw
 * server detail is log-only and must never surface in the UI).
 */
export function ErrorLine({ failure }: { failure: ApiFailure | null }) {
  const theme = useTheme();
  const locale = useLocaleStore((state) => state.locale);
  if (failure === null) return null;
  return (
    <YachaqText role="body" accent size={theme.rem * 0.82}>
      {localizeApiFailure(failure, locale)}
    </YachaqText>
  );
}
