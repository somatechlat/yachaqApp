import { Pressable, TextInput, View } from 'react-native';

import { useTheme } from '@/theme';
import { Pill, YachaqText } from '@/ui';

export interface PromptSectionCardProps {
  /** Real section title (the markdown heading text, or an honest empty label). */
  title: string;
  /** Real first line of the section body (or an honest empty label). */
  preview: string;
  /** Computed meta line, already localized (`210 palabras · sección 1 de 12`). */
  meta: string;
  /** Real local edit-status label (`Sin cambios` / `Editado`). */
  statusLabel: string;
  edited: boolean;
  /** Raw markdown heading line exactly as the agent reports it ('' hides it). */
  headingLine: string;
  /** The section's current body text (real prompt text, minus the heading). */
  body: string;
  onBodyChange: (body: string) => void;
  /** Exactly one card is expanded at a time (approved mock, frame 1). */
  expanded: boolean;
  onToggle: () => void;
  /** Accessibility hint for the expand/collapse control. */
  toggleHint: string;
  /** Scope line of the open editor (`Editando: Reglas`). */
  scopeLabel: string;
  /** Left footer of the editor (`markdown · solo esta sección`). */
  scopeMeta: string;
  /** Right footer of the editor (`486 palabras`), computed live. */
  wordsLabel: string;
  placeholder: string;
  editable: boolean;
}

/**
 * One prompt section as a card: real heading title, real preview line and a
 * computed word count, with a scoped editor that opens under the card header.
 * Every value here arrives already computed from the agent's real prompt —
 * this component renders, it never invents.
 */
export function PromptSectionCard({
  title,
  preview,
  meta,
  statusLabel,
  edited,
  headingLine,
  body,
  onBodyChange,
  expanded,
  onToggle,
  toggleHint,
  scopeLabel,
  scopeMeta,
  wordsLabel,
  placeholder,
  editable,
}: PromptSectionCardProps) {
  const theme = useTheme();
  return (
    <View
      style={{
        borderWidth: theme.space.hairline,
        borderColor: expanded ? theme.colors.brandLine : theme.colors.border,
        borderRadius: theme.radius.card,
        backgroundColor: expanded ? theme.colors.surfaceAlt : theme.colors.card,
        padding: theme.space.gutter * 0.7,
        gap: theme.space.gutter * 0.5,
      }}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={toggleHint}
        accessibilityState={{ expanded }}
        style={({ pressed }) => ({
          minHeight: 44,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', gap: theme.space.gutter * 0.5 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <YachaqText role="body" weight={600} size={theme.rem * 0.92}>
              {title}
            </YachaqText>
            <YachaqText role="body" muted size={theme.rem * 0.78} numberOfLines={2}>
              {preview}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.62} style={{ marginTop: 3 }}>
              {meta}
            </YachaqText>
          </View>
          <View style={{ alignItems: 'flex-end', gap: theme.space.gutter * 0.35, flexShrink: 1 }}>
            <Pill label={statusLabel} variant={edited ? 'brand' : 'outline'} />
            <YachaqText role="body" muted size={theme.rem * 0.7}>
              {expanded ? '▲' : '▼'}
            </YachaqText>
          </View>
        </View>
      </Pressable>

      {expanded ? (
        <View
          style={{
            borderWidth: theme.space.hairline,
            borderColor: theme.colors.border,
            borderRadius: theme.radius.card,
            backgroundColor: theme.colors.surfaceAlt,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              backgroundColor: theme.colors.chip,
              borderBottomWidth: theme.space.hairline,
              borderBottomColor: theme.colors.border,
              paddingHorizontal: theme.space.gutter * 0.55,
              paddingVertical: theme.space.gutter * 0.4,
            }}
          >
            <YachaqText role="code" accent size={theme.rem * 0.62} letterSpacing={0.6}>
              {scopeLabel}
            </YachaqText>
          </View>

          {headingLine !== '' ? (
            <YachaqText
              role="code"
              accent
              size={theme.rem * 0.72}
              style={{
                paddingHorizontal: theme.space.gutter * 0.55,
                paddingTop: theme.space.gutter * 0.5,
              }}
            >
              {headingLine}
            </YachaqText>
          ) : null}

          <TextInput
            value={body}
            onChangeText={onBodyChange}
            editable={editable}
            multiline
            textAlignVertical="top"
            accessibilityLabel={scopeLabel}
            placeholder={placeholder}
            placeholderTextColor={theme.colors.muted}
            style={{
              minHeight: theme.rem * 5,
              paddingHorizontal: theme.space.gutter * 0.55,
              paddingVertical: theme.space.gutter * 0.5,
              color: theme.colors.text,
              fontFamily: theme.fonts.body,
              fontSize: theme.rem * 0.81,
              lineHeight: theme.rem * 1.35,
            }}
          />

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: theme.space.gutter * 0.5,
              borderTopWidth: theme.space.hairline,
              borderTopColor: theme.colors.border,
              paddingHorizontal: theme.space.gutter * 0.55,
              paddingVertical: theme.space.gutter * 0.4,
            }}
          >
            <YachaqText role="code" muted size={theme.rem * 0.62}>
              {scopeMeta}
            </YachaqText>
            <YachaqText role="code" accent size={theme.rem * 0.62}>
              {wordsLabel}
            </YachaqText>
          </View>
        </View>
      ) : null}
    </View>
  );
}
