import { router } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { currentAppVersion } from '@/api/device-info';
import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import {
  Button,
  Eyebrow,
  FeatureCard,
  HeroBlock,
  HeroText,
  Icon,
  Screen,
  Wordmark,
  YachaqText,
} from '@/ui';

/** A hero pill on the brand ground: mono label with a leading glyph. */
function HeroPill({ icon, label }: { icon: 'fingerprint' | 'verified'; label: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.5,
        height: 31,
        paddingHorizontal: theme.rem * 0.95,
        borderRadius: theme.radius.pill,
        backgroundColor: theme.colors.heroPillFill,
      }}
    >
      <Icon name={icon} size={16} color={theme.colors.onBrand} />
      <YachaqText role="pill" color={theme.colors.onBrand}>
        {label}
      </YachaqText>
    </View>
  );
}

/** The paired-device / version chip in the top-right of the welcome bar. */
function VersionChip() {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 0.45,
        height: 30,
        paddingHorizontal: theme.rem * 0.9,
        borderRadius: theme.radius.pill,
        borderWidth: theme.space.hairline,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.card,
      }}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.brand }} />
      <YachaqText role="code" muted size={theme.rem * 0.78}>
        {`v${currentAppVersion()}`}
      </YachaqText>
    </View>
  );
}

/**
 * Pairing entry — mockups' `welcome.html`. A dark page carrying a contained
 * brand hero-block (eyebrow, cropped display headline, lede, security pills),
 * two feature cards, then the pairing CTAs and a mono footer.
 *
 * RESPONSIVE: the whole page must complete at a glance on ANY phone — the
 * vertical rhythm and the display line scale with the available height (`fit`
 * factor, 0.72…1), short screens tighten and tall ones breathe, and narrow
 * widths stack the feature cards. Nothing is tuned to one device size.
 */
export function WelcomeScreen() {
  const theme = useTheme();
  const t = useT();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  // Height-fit factor: chrome (status + nav bars) costs ~190dp; 700dp of
  // content is the design budget. Clamped so type never becomes unreadable.
  const fit = Math.min(1, Math.max(0.72, (height - 190) / 700));
  const v = theme.rem * fit; // fitted vertical unit
  const stackCards = width < 340;

  return (
    <Screen bottomInset={false}>
      <View style={{ paddingHorizontal: theme.space.gutter, gap: v * 1.0, paddingBottom: insets.bottom + v * 0.8 }}>
        {/* top bar: wordmark + version */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: v * 0.35,
            marginBottom: v * 0.75,
          }}
        >
          <Wordmark size={1.15 * theme.rem} />
          <VersionChip />
        </View>

        {/* brand hero panel */}
        <HeroBlock>
          <Eyebrow label={t('welcome.eyebrow')} onHero />
          <View style={{ marginTop: v * 0.85 }}>
            <HeroText onHero scale={0.85 * fit}>{t('welcome.hero')}</HeroText>
          </View>
          <YachaqText
            role="body"
            color={theme.colors.heroMuted}
            size={theme.rem * 0.98}
            style={{ marginTop: v * 0.8, lineHeight: theme.rem * 1.42 }}
          >
            {t('welcome.lead')}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.55, marginTop: v * 1.0 }}>
            <HeroPill icon="fingerprint" label={t('welcome.pill.pop')} />
            <HeroPill icon="verified" label={t('welcome.pill.enclave')} />
          </View>
        </HeroBlock>

        {/* feature cards (stacked on very narrow widths) */}
        <View
          style={{
            flexDirection: stackCards ? 'column' : 'row',
            gap: v * 0.8,
          }}
        >
          <FeatureCard
            icon="parity"
            title={t('welcome.feature.parity.title')}
            body={t('welcome.feature.parity.body')}
          />
          <FeatureCard
            icon="lock"
            title={t('welcome.feature.secrets.title')}
            body={t('welcome.feature.secrets.body')}
          />
        </View>

        {/* CTAs */}
        <View style={{ gap: v * 0.7, marginTop: v * 0.8 }}>
          <Button
            label={t('welcome.cta')}
            onPress={() => router.push('/pair/scan')}
            accessibilityHint={t('welcome.note')}
            style={{ alignSelf: 'stretch' }}
          />
          <Button
            label={t('welcome.cta.how')}
            variant="ghost"
            onPress={() => router.push('/pair/scan')}
            style={{ alignSelf: 'stretch' }}
          />
        </View>

        <YachaqText
          role="code"
          muted
          size={theme.rem * 0.7}
          style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: theme.rem * 0.1, marginTop: v * 0.45 }}
        >
          {t('welcome.footer')}
        </YachaqText>
      </View>
    </Screen>
  );
}
