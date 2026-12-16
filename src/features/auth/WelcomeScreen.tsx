import { router } from 'expo-router';
import { Image, View } from 'react-native';

import { useT } from '@/i18n';
import { useTheme } from '@/theme';
import {
  Button,
  Eyebrow,
  HeroText,
  IndentBlock,
  Pill,
  Screen,
  Wordmark,
  YachaqText,
} from '@/ui';

/**
 * Pairing entry (design doc §7, slice 1). The brand hero: full-bleed `brand`
 * ground, the white mark, the hero display and the indent block — the yachaq.ai
 * opening section, translated to the device.
 */
export function WelcomeScreen() {
  const theme = useTheme();
  const t = useT();

  return (
    <Screen>
      <View style={{ backgroundColor: theme.colors.heroBackground }}>
        <View
          style={{
            paddingHorizontal: theme.space.gutter,
            paddingTop: theme.space.sectionY * 0.75,
            paddingBottom: theme.space.sectionY * 0.75,
            gap: theme.space.gutter,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.space.gutter * 0.75 }}>
            <Image
              source={require('@/assets/images/logo-yachaq-clean.png')}
              style={{ width: 62, height: 66 }}
              resizeMode="contain"
              accessibilityLabel={t('app.name')}
            />
            <Wordmark size={1.5 * theme.rem} onBrandGround />
          </View>

          <Eyebrow label={t('welcome.eyebrow')} onHero />

          <HeroText onHero>{t('welcome.hero')}</HeroText>

          <IndentBlock color={theme.colors.heroBorder}>
            <YachaqText role="lead" color={theme.colors.heroMuted}>
              {t('welcome.lead')}
            </YachaqText>
          </IndentBlock>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.gutter * 0.4 }}>
            <Pill label={t('welcome.pill.keys')} variant="onHero" />
            <Pill label={t('welcome.pill.code')} variant="onHero" />
            <Pill label={t('welcome.pill.tofu')} variant="onHero" />
          </View>

          <Button
            label={t('welcome.cta')}
            variant="onHero"
            onPress={() => router.push('/pair/scan')}
            accessibilityHint={t('welcome.note')}
          />
        </View>
      </View>

      <View style={{ padding: theme.space.gutter, gap: theme.space.gutter * 0.5 }}>
        <Eyebrow label={t('confirm.server')} tracking={0.2} />
        <YachaqText muted>{t('welcome.note')}</YachaqText>
      </View>
    </Screen>
  );
}
