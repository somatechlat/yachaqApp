import { ActivityIndicator, ScrollView, View } from 'react-native';

import { localizeApiFailure, type ApiFailure } from '@/api/errors';
import type { WorkDirEntry, WorkDirFileInfo } from '@/api/files';
import { useLocaleStore, useT } from '@/i18n';
import { useTheme } from '@/theme';
import { Button, Field, IconBtn, YachaqText } from '@/ui';

import { formatBytes, formatModified, formatPermissions, type DayLabels } from './format';

/**
 * File detail for one real entry: `POST /api/file_info` data plus real
 * actions (download / rename / delete). Everything shown is the agent's own
 * `FileInfo` — while it loads or if it fails, the panel says exactly that.
 */
export interface FileDetailProps {
  entry: WorkDirEntry;
  /** Real `file_info` payload, or `null` while loading / on failure. */
  info: WorkDirFileInfo | null;
  loading: boolean;
  failure: ApiFailure | null;
  /** Which real action is in flight (button spinners). */
  busy: 'download' | 'delete' | 'rename' | null;
  onBack: () => void;
  onRetry: () => void;
  onDownload: () => void;
  onRename: () => void;
  onDelete: () => void;
}

export function FileDetail({
  entry,
  info,
  loading,
  failure,
  busy,
  onBack,
  onRetry,
  onDownload,
  onRename,
  onDelete,
}: FileDetailProps) {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const labels: DayLabels = {
    today: t('conversations.today'),
    yesterday: t('conversations.yesterday'),
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.rem * 1.05,
          paddingBottom: theme.space.gutter * 1.5,
          gap: theme.rem * 0.85,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.6 }}>
          <IconBtn name="back" accessibilityLabel={t('common.back')} onPress={onBack} />
          <YachaqText role="card" size={theme.rem * 1.1} numberOfLines={2} style={{ flex: 1 }}>
            {entry.name}
          </YachaqText>
        </View>

        <YachaqText role="eyebrow" tracking={0.2} accent>
          {entry.is_dir ? 'Carpeta' : 'Archivo'}
          {info !== null && info.file_ext !== '' ? `  ·  ${info.file_ext}` : ''}
        </YachaqText>

        {loading ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.rem * 0.6, paddingVertical: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} />
            <YachaqText muted>{t('common.loading')}</YachaqText>
          </View>
        ) : failure !== null ? (
          <View style={{ gap: theme.rem * 0.7 }}>
            <YachaqText role="card" accent>
              {localizeApiFailure(failure, locale)}
            </YachaqText>
            <Button label={t('common.retry')} variant="ghost" onPress={onRetry} />
          </View>
        ) : info !== null ? (
          <View>
            <Field
              label="Tamaño"
              value={info.is_file ? formatBytes(info.size) : '—'}
            />
            <Field label="Modificado" value={formatModified(info.modified, labels) || '—'} />
            <Field label="Creado" value={formatModified(info.created, labels) || '—'} />
            <Field label="Ruta" value={info.abs_path} mono />
            {formatPermissions(info.permissions) !== '' ? (
              <Field label={t('device.scopes')} value={formatPermissions(info.permissions)} mono />
            ) : null}
            {entry.is_symlink === true && entry.symlink_target !== undefined ? (
              <Field label="Enlace a" value={entry.symlink_target} mono />
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: theme.rem * 0.7, paddingTop: theme.rem * 0.4 }}>
          <Button
            label="Descargar"
            onPress={onDownload}
            busy={busy === 'download'}
            disabled={busy !== null && busy !== 'download'}
          />
          <Button
            label="Renombrar"
            variant="ghost"
            onPress={onRename}
            busy={busy === 'rename'}
            disabled={busy !== null && busy !== 'rename'}
          />
          <Button
            label="Eliminar"
            variant="ghost"
            onPress={onDelete}
            busy={busy === 'delete'}
            disabled={busy !== null && busy !== 'delete'}
          />
        </View>
      </ScrollView>
    </View>
  );
}
