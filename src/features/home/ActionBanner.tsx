import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import { YachaqText } from '@/ui';

import { useActionBannerState, type BannerFact } from './useActionBannerState';

/**
 * Home action banner — the "Inicio: slider de acciones" mock
 * (`design/yachaq-home-slider.html`, screens 1.1–2.2): the big orange hero
 * becomes a ~50%-height, full-width slider of four real action cards
 * (conversación · voz · proyectos · WhatsApp) with pagination dots and a
 * "n / 4" counter on every card.
 *
 * Mechanics (mock annotation "Rotación automática · 5 s · deslizable"): the
 * slider advances every 5 s, pauses on any touch / drag and while the Home tab
 * is unfocused, and resumes a full 5 s after the interaction ends.
 *
 * Honest states only: the project count (`projects.list`) and the WhatsApp
 * channel state (`integrations.get_toggle_status`) are the connected agent's
 * real answers — see `useActionBannerState`. Nothing on these cards is mocked.
 */

const PAGE_COUNT = 4;
const AUTO_ROTATE_MS = 5000;

/**
 * Green "Conectado" chip (mock `--ok`). No theme token exists for the success
 * green — same literal, same precedent as `NotificationsScreen.tsx`.
 */
const OK = '#22B46E';
const OK_BG = 'rgba(34,180,110,0.15)';

/* --------------------------------------------------------------- mock atoms */

/**
 * Card counter (mock `1 / 4` … `4 / 4`): JetBrains Mono 9px, 0.14em tracking,
 * rightmost item of the card's footer row.
 */
function PageCounter({ index, onBrandGround = false }: { index: number; onBrandGround?: boolean }) {
  const theme = useTheme();
  const t = useT();
  return (
    <YachaqText
      role="code"
      size={9}
      letterSpacing={1.26}
      color={onBrandGround ? theme.colors.heroMuted : theme.colors.subtle}
      accessibilityLabel={t('home.banner.card_of')
        .replace('{current}', String(index + 1))
        .replace('{total}', String(PAGE_COUNT))}
    >
      {`${index + 1} / ${PAGE_COUNT}`}
    </YachaqText>
  );
}

/** State chip (mock `.chip` / `.chip.gray` / the green ok chip). */
function StateChip({ label, tone }: { label: string; tone: 'brand' | 'gray' | 'ok' }) {
  const theme = useTheme();
  const background =
    tone === 'brand' ? theme.colors.chip : tone === 'ok' ? OK_BG : theme.colors.surfaceAlt;
  const ink = tone === 'brand' ? theme.colors.brand : tone === 'ok' ? OK : theme.colors.muted;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: theme.radius.pill,
        paddingVertical: 5,
        paddingHorizontal: 10,
        backgroundColor: background,
      }}
    >
      <YachaqText role="body" weight={600} size={10} color={ink}>
        {label}
      </YachaqText>
    </View>
  );
}

/**
 * Banner CTA (mock `.btn.dark` / `.btn.pri` — the compact 13px-radius button;
 * the shared `<Button>` is the 52px pill CTA and does not match this mock).
 * `hitSlop` keeps the visual size of the mock while giving the control a
 * ≥44px effective touch target.
 */
function BannerCta({
  label,
  variant,
  busy = false,
  onPress,
}: {
  label: string;
  variant: 'dark' | 'pri';
  busy?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const dark = variant === 'dark';
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      style={({ pressed }) => ({
        opacity: busy ? 0.6 : pressed ? 0.85 : 1,
        alignSelf: 'flex-start',
      })}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: theme.radius.card,
          paddingVertical: 9,
          paddingHorizontal: 16,
          backgroundColor: dark ? theme.raw.white : theme.raw.brand,
        }}
      >
        {busy ? (
          <ActivityIndicator size="small" color={dark ? theme.raw.ink : theme.raw.white} />
        ) : (
          <YachaqText
            role="body"
            weight={600}
            size={12}
            color={dark ? theme.raw.ink : theme.raw.white}
          >
            {label}
          </YachaqText>
        )}
      </View>
    </Pressable>
  );
}

/** Kicker + serif title + lede (mock `.hero` head, 1.x sizing). */
function CardHead({
  onBrandGround = false,
  kicker,
  title,
  body,
}: {
  onBrandGround?: boolean;
  kicker: string;
  title: string;
  body: string;
}) {
  const theme = useTheme();
  return (
    <>
      <YachaqText
        role="eyebrow"
        size={8.5}
        tracking={0.16}
        color={onBrandGround ? theme.colors.heroMuted : theme.colors.brand}
      >
        {kicker}
      </YachaqText>
      <YachaqText
        role="display"
        size={22}
        color={onBrandGround ? theme.colors.heroText : theme.colors.text}
        style={{ marginTop: 5, marginBottom: 3, lineHeight: 24.6, letterSpacing: -0.22 }}
      >
        {title}
      </YachaqText>
      <YachaqText
        role="body"
        size={11.5}
        color={onBrandGround ? theme.colors.heroMuted : theme.colors.muted}
        style={{ lineHeight: 17.8 }}
      >
        {body}
      </YachaqText>
    </>
  );
}

/**
 * The card surface (mock `.hero` / `.hero.brand`): 18px plan-card radius,
 * 15/16 padding. The mock's 135° orange gradient has no counterpart in the
 * app (no gradient view is installed and none may be added) — like `HeroBlock`
 * before it, the brand card renders the theme's solid brand hero fill.
 *
 * Cards 1–2 carry their own CTA button and are not themselves pressable;
 * cards 3–4 have no CTA in the mock and so the whole card is the action.
 */
function BannerCard({
  onBrandGround,
  onPress,
  accessibilityLabel,
  children,
}: {
  onBrandGround?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const shell = {
    borderRadius: theme.radius.planCard,
    paddingVertical: 15,
    paddingHorizontal: 16,
    ...(onBrandGround
      ? { backgroundColor: theme.colors.heroBackground }
      : {
          backgroundColor: theme.colors.card,
          borderWidth: theme.space.hairline,
          borderColor: theme.colors.border,
        }),
  };
  if (onPress === undefined) return <View style={shell}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [shell, { opacity: pressed ? 0.7 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** The card's footer row: CTA / state chip, spacer, then the counter. */
function FooterRow({ marginTop, children }: { marginTop: number; children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop }}>
      {children}
    </View>
  );
}

function Spacer() {
  return <View style={{ flex: 1 }} />;
}

/** Real count chip: `1 proyecto` / `N proyectos`; unknown → honest absence. */
function ProjectsChip({ fact }: { fact: BannerFact<number> }) {
  const t = useT();
  if (fact.state !== 'ready' || fact.value === null) return null;
  return (
    <StateChip
      tone="brand"
      label={(fact.value === 1 ? t('home.banner.projects.one') : t('home.banner.projects.other')).replace(
        '{count}',
        String(fact.value),
      )}
    />
  );
}

/**
 * Real channel chip: the bridge's own pairing state (`test_connection` says
 * `success` only when WhatsApp is really linked) — never the plugin toggle,
 * which would claim "Conectado" for a plugin that was merely enabled.
 */
function WhatsappChip({ fact }: { fact: BannerFact<boolean> }) {
  const t = useT();
  if (fact.state === 'loading') return null;
  if (fact.state === 'error' || fact.value === null) {
    return <StateChip tone="gray" label={t('home.banner.no_data')} />;
  }
  return fact.value ? (
    <StateChip tone="ok" label={t('chat.status.connected')} />
  ) : (
    <StateChip tone="gray" label={t('chat.not_paired.title')} />
  );
}

/* ------------------------------------------------------------------- banner */

export interface ActionBannerProps {
  /** Card 1 — create a real conversation with the agent and open the chat. */
  onStartChat: () => void;
  /** True while that real `newChat()` call is in flight (CTA busy state). */
  startingChat: boolean;
}

export function ActionBanner({ onStartChat, startingChat }: ActionBannerProps) {
  const theme = useTheme();
  const t = useT();
  const facts = useActionBannerState();

  const scrollRef = useRef<ScrollViewInstance>(null);
  const [pageWidth, setPageWidth] = useState(0);
  const [active, setActive] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [touching, setTouching] = useState(false);
  const [focused, setFocused] = useState(true);

  // Rotation pauses while the Home tab is unfocused (resume = fresh 5 s below).
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const paused = dragging || touching || !focused;

  // Auto-rotate every 5 s. Any interaction cancels the pending step and this
  // effect re-arms, so the next step always lands 5 s after the interaction
  // ends. Forward steps slide; the wrap 4 → 1 jumps (no cloned pages).
  useEffect(() => {
    if (paused || pageWidth === 0) return;
    const timer = setTimeout(() => {
      const target = (active + 1) % PAGE_COUNT;
      scrollRef.current?.scrollTo({ x: target * pageWidth, animated: target > active });
    }, AUTO_ROTATE_MS);
    return () => clearTimeout(timer);
  }, [active, paused, pageWidth]);

  // The scroll position is the single source of truth for the active page:
  // swipes, dot taps and auto-steps all report back through `onScroll`, so the
  // dots and the counter can never drift from what is on screen.
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth === 0) return;
      const raw = event.nativeEvent.contentOffset.x / pageWidth;
      const next = Math.max(0, Math.min(PAGE_COUNT - 1, Math.round(raw)));
      setActive((prev) => (prev === next ? prev : next));
    },
    [pageWidth],
  );

  const goTo = useCallback(
    (index: number) => {
      if (pageWidth === 0) return;
      scrollRef.current?.scrollTo({ x: index * pageWidth, animated: Math.abs(index - active) === 1 });
    },
    [active, pageWidth],
  );

  return (
    <View
      onTouchStart={() => setTouching(true)}
      onTouchEnd={() => setTouching(false)}
      onTouchCancel={() => setTouching(false)}
    >
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onLayout={(event) => setPageWidth(event.nativeEvent.layout.width)}
        onScroll={onScroll}
        onScrollBeginDrag={() => setDragging(true)}
        onScrollEndDrag={() => setDragging(false)}
        onMomentumScrollEnd={() => setDragging(false)}
      >
        {pageWidth > 0 ? (
          <>
            {/* 1 · Chat (mock 1.1, brand card). */}
            <View style={{ width: pageWidth }}>
              <BannerCard onBrandGround>
                <CardHead
                  onBrandGround
                  kicker={t('tabs.chat')}
                  title={t('home.banner.chat.title')}
                  body={t('home.banner.chat.body')}
                />
                <FooterRow marginTop={11}>
                  <BannerCta
                    variant="dark"
                    label={t('home.banner.chat.cta')}
                    busy={startingChat}
                    onPress={onStartChat}
                  />
                  <Spacer />
                  <PageCounter index={0} onBrandGround />
                </FooterRow>
              </BannerCard>
            </View>

            {/* 2 · Voz (mock 1.2) — turn-based by design: record → transcribe
                → answer in the chat, no real-time pretence. */}
            <View style={{ width: pageWidth }}>
              <BannerCard>
                <CardHead
                  kicker={t('voice.eyebrow')}
                  title={t('voice.hero')}
                  body={t('home.banner.voice.body')}
                />
                <FooterRow marginTop={11}>
                  <BannerCta
                    variant="pri"
                    label={t('home.banner.voice.cta')}
                    onPress={() => router.push('/chat?voice=1')}
                  />
                  <Spacer />
                  <StateChip tone="gray" label={t('home.banner.voice.turns')} />
                  <PageCounter index={1} />
                </FooterRow>
              </BannerCard>
            </View>

            {/* 3 · Proyectos — real project count from the agent. */}
            <View style={{ width: pageWidth }}>
              <BannerCard
                onPress={() => router.push('/projects/new')}
                accessibilityLabel={t('home.banner.projects.title')}
              >
                <CardHead
                  kicker={t('tabs.projects')}
                  title={t('home.banner.projects.title')}
                  body={t('home.banner.projects.body')}
                />
                <FooterRow marginTop={10}>
                  <ProjectsChip fact={facts.projects} />
                  <Spacer />
                  <PageCounter index={2} />
                </FooterRow>
              </BannerCard>
            </View>

            {/* 4 · Canales — real WhatsApp channel state. */}
            <View style={{ width: pageWidth }}>
              <BannerCard
                onPress={() => router.push('/integrations')}
                accessibilityLabel={t('home.banner.whatsapp.title')}
              >
                <CardHead
                  kicker={t('home.banner.whatsapp.kicker')}
                  title={t('home.banner.whatsapp.title')}
                  body={t('home.banner.whatsapp.body')}
                />
                <FooterRow marginTop={10}>
                  <WhatsappChip fact={facts.whatsapp} />
                  <Spacer />
                  <PageCounter index={3} />
                </FooterRow>
              </BannerCard>
            </View>
          </>
        ) : null}
      </ScrollView>

      {/* Pagination dots (mock): active = 16×5 brand pill, inactive = 5×5. */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          gap: 5,
          marginTop: 10,
        }}
      >
        {Array.from({ length: PAGE_COUNT }, (_, index) => (
          <Pressable
            key={index}
            onPress={() => goTo(index)}
            hitSlop={{ top: 20, bottom: 20, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={t('home.banner.goto_card')
              .replace('{current}', String(index + 1))
              .replace('{total}', String(PAGE_COUNT))}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <View
              style={{
                width: index === active ? 16 : 5,
                height: 5,
                borderRadius: theme.radius.pill,
                backgroundColor: index === active ? theme.colors.brand : theme.colors.border,
              }}
            />
          </Pressable>
        ))}
      </View>

      <YachaqText
        role="code"
        size={8}
        letterSpacing={0.96}
        color={theme.colors.subtle}
        style={{ textTransform: 'uppercase', textAlign: 'center', marginTop: 6 }}
      >
        {t('home.banner.auto_rotate')}
      </YachaqText>
    </View>
  );
}
