import { router } from 'expo-router';
import { View } from 'react-native';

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
        height: 34,
        paddingHorizontal: theme.rem * 1.1,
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
 */
export function WelcomeScreen() {
  const theme = useTheme();
  const t = useT();

  return (
    <Screen>
      <View style={{ paddingHorizontal: theme.space.gutter, gap: theme.rem * 1.4 }}>
        {/* top bar: wordmark + version */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: theme.rem * 0.6,
            marginBottom: theme.rem * 1.1,
          }}
        >
          <Wordmark size={1.15 * theme.rem} />
          <VersionChip />
        </View>

        {/* brand hero panel */}
        <HeroBlock>
          <Eyebrow label={t('welcome.eyebrow')} onHero />
          <View style={{ marginTop: theme.rem * 1.2 }}>
            <HeroText onHero>{t('welcome.hero')}</HeroText>
          </View>
          <YachaqText
            role="body"
            color={theme.colors.heroMuted}
            size={theme.rem * 1.02}
            style={{ marginTop: theme.rem * 1.05, lineHeight: theme.rem * 1.55 }}
          >
            {t('welcome.lead')}
          </YachaqText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.rem * 0.65, marginTop: theme.rem * 1.6 }}>
            <HeroPill icon="fingerprint" label={t('welcome.pill.pop')} />
            <HeroPill icon="verified" label={t('welcome.pill.enclave')} />
          </View>
        </HeroBlock>

        {/* feature cards */}
        <View style={{ flexDirection: 'row', gap: theme.rem * 0.9 }}>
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
        <View style={{ gap: theme.rem * 0.85, marginTop: theme.rem * 1.2 }}>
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
          style={{ textAlign: 'center', textTransform: 'uppercase', letterSpacing: theme.rem * 0.1, marginTop: theme.rem * 0.6 }}
        >
          {t('welcome.footer')}
        </YachaqText>
      </View>
    </Screen>
  );
}
