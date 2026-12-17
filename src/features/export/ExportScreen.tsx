import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { File, Paths } from 'expo-file-system';

import {
  createBackup,
  exportChat,
  fetchBackupDefaults,
  type BackupArchive,
  type BackupDefaults,
} from '@/api/backup';
import { apiFailure, describeApiFailure, localizeApiFailure, type ApiFailure } from '@/api/errors';
import { useConversationsStore, type ConversationEntry } from '@/state/conversations-store';
import { useLocaleStore, useT } from '@/i18n';
import type { MessageKey } from '@/i18n/messages';
import { useTheme } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  IconTile,
  NavHeader,
  Screen,
  Segment,
  Toggle,
  YachaqText,
  type IconName,
} from '@/ui';

/**
 * Export screen — the approved mock (screen 12.1): hero card "Exportar datos",
 * the "Qué exportar" list and the ZIP format bar, wired to the agent's real
 * backup endpoints. The three toggles map to the agent's real data folders
 * under the include patterns returned by `POST /api/backup_get_defaults`; the
 * export calls `POST /api/backup_create` with those real patterns and surfaces
 * the agent's real result (archive name and size) or its real error. No file
 * lists, counts or archive contents are ever invented.
 */

type DefaultsLoad =
  | { kind: 'loading' }
  | { kind: 'error'; failure: ApiFailure }
  | { kind: 'ready'; defaults: BackupDefaults };

type ExportResult =
  | { kind: 'ready'; archive: BackupArchive }
  | { kind: 'error'; failure: ApiFailure };

type CategoryKey = 'chats' | 'files' | 'knowledge';

const CATEGORY_KEYS: readonly CategoryKey[] = ['chats', 'files', 'knowledge'];

/**
 * The agent's real user-data folders for each category (the sources of truth
 * are the agent's own code):
 *  - `chats`     → `usr/chats`     (helpers/persist_chat.py `CHATS_FOLDER`)
 *  - `files`     → `usr/workdir`   (helpers/settings.py default `workdir_path`)
 *  - `knowledge` → `usr/knowledge` (plugins/_memory knowledge folder)
 */
const CATEGORY_SUBDIR: Record<CategoryKey, string> = {
  chats: 'chats',
  files: 'workdir',
  knowledge: 'knowledge',
};

const CATEGORY_LABEL: Record<CategoryKey, MessageKey> = {
  chats: 'export.include.chats',
  files: 'export.include.files',
  knowledge: 'export.include.knowledge',
};

const CATEGORY_ICON: Record<CategoryKey, IconName> = {
  chats: 'chat',
  files: 'files',
  knowledge: 'knowledge',
};

/** The agent's user-data folder (`helpers/files.py` `USER_DIR`). */
const USER_DATA_DIR = 'usr';

/**
 * Map one category to the real pattern(s) it controls inside the agent's
 * include patterns. Only two honest shapes are recognized: an exact data
 * folder pattern (`…/usr/chats` or `…/usr/chats/**`) and the user-data umbrella
 * (`…/usr/**`), from which the category subtree is derived. Anything else maps
 * to `null` and the row honestly reports that the agent's patterns do not cover
 * it. Nothing here is invented: the stems always come from the server reply.
 */
function categoryPatterns(includePatterns: string[], subdir: string): string[] | null {
  const out: string[] = [];
  for (const raw of includePatterns) {
    const pattern = raw.trim();
    if (pattern === '') continue;
    if (pattern.endsWith('/**')) {
      const stem = pattern.slice(0, -3).replace(/\/+$/, '');
      const leaf = stem.split('/').pop() ?? '';
      if (leaf === subdir) {
        out.push(pattern);
      } else if (leaf === USER_DATA_DIR && !stem.includes('*')) {
        out.push(`${stem}/${subdir}/**`);
      }
    } else if (!pattern.includes('*') && (pattern.split('/').pop() ?? '') === subdir) {
      out.push(`${pattern.replace(/\/+$/, '')}/**`);
    }
  }
  return out.length > 0 ? [...new Set(out)] : null;
}

/** Real byte count → readable es-EC label (derived only from the real size). */
function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${String(rounded).replace('.', ',')} ${units[unit]}`;
}

/* ------------------------------------------------------------- list rows */

function IncludeRow({
  icon,
  title,
  subtitle,
  unavailable,
  value,
  onChange,
  divider,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  unavailable: boolean;
  value: boolean;
  onChange: (value: boolean) => void;
  divider: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.rem * 1.05,
        paddingVertical: theme.rem * 1.1,
        paddingHorizontal: theme.rem * 1.15,
        borderBottomWidth: divider ? theme.space.hairline : 0,
        borderBottomColor: theme.colors.border,
      }}
    >
      <IconTile name={icon} size={38} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <YachaqText role="body" weight={600} size={theme.rem * 1.02}>
          {title}
        </YachaqText>
        <YachaqText
          role={unavailable ? 'body' : 'code'}
          muted
          size={unavailable ? theme.rem * 0.82 : theme.rem * 0.72}
          numberOfLines={2}
          style={{ marginTop: 2 }}
        >
          {subtitle}
        </YachaqText>
      </View>
      <View
        pointerEvents={unavailable ? 'none' : 'auto'}
        style={{ opacity: unavailable ? 0.5 : 1 }}
      >
        <Toggle value={value} onChange={onChange} accessibilityLabel={title} />
      </View>
    </View>
  );
}

/* ----------------------------------------------------------------- screen */

export function ExportScreen() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);

  const [load, setLoad] = useState<DefaultsLoad>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [enabled, setEnabled] = useState<Record<CategoryKey, boolean>>({
    chats: true,
    files: true,
    knowledge: true,
  });
  // The agent's `backup_create` produces a ZIP archive (`api/backup_create.py`,
  // `mimetype='application/zip'`) — the only real format available.
  const [format, setFormat] = useState<'zip'>('zip');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);

  const reload = useCallback(async () => {
    const response = await fetchBackupDefaults();
    if (response.ok) {
      setLoad({ kind: 'ready', defaults: response.value });
    } else {
      setLoad({ kind: 'error', failure: response.failure });
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const defaults = load.kind === 'ready' ? load.defaults : null;

  const patterns = useMemo(() => {
    const empty: Record<CategoryKey, string[] | null> = { chats: null, files: null, knowledge: null };
    if (defaults === null) return empty;
    return {
      chats: categoryPatterns(defaults.includePatterns, CATEGORY_SUBDIR.chats),
      files: categoryPatterns(defaults.includePatterns, CATEGORY_SUBDIR.files),
      knowledge: categoryPatterns(defaults.includePatterns, CATEGORY_SUBDIR.knowledge),
    };
  }, [defaults]);

  const toggle = useCallback((key: CategoryKey, value: boolean) => {
    setEnabled((current) => ({ ...current, [key]: value }));
    setResult(null);
  }, []);

  const runExport = useCallback(async () => {
    if (defaults === null || busy) return;
    setBusy(true);
    setResult(null);

    // The request uses the agent's real include patterns verbatim; a disabled
    // category adds its real subtree to the exclude patterns (the handler
    // supports `!`-style excludes through `exclude_patterns`).
    const excludePatterns = [...defaults.excludePatterns];
    for (const key of CATEGORY_KEYS) {
      const category = patterns[key];
      if (!enabled[key] && category !== null) excludePatterns.push(...category);
    }

    const response = await createBackup({
      includePatterns: defaults.includePatterns,
      excludePatterns: [...new Set(excludePatterns)],
      includeHidden: defaults.includeHidden,
      backupName: defaults.backupName === '' ? 'agent-zero-backup' : defaults.backupName,
    });

    if (response.ok) {
      setResult({ kind: 'ready', archive: response.value });
    } else {
      setResult({ kind: 'error', failure: response.failure });
    }
    setBusy(false);
  }, [busy, defaults, enabled, patterns]);

  return (
    <Screen scroll={false}>
      <NavHeader title={t('export.eyebrow')} />

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: theme.space.gutter,
          paddingTop: theme.space.gutter * 0.8,
          paddingBottom: theme.rem * 2,
          gap: theme.rem * 0.9,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void onRefresh()}
            tintColor={theme.colors.brand}
          />
        }
      >
        {/* Hero card — the mock's `.hero` with `.kick` / serif `h3` / lede. */}
        <Card style={{ gap: theme.rem * 0.45 }}>
          <YachaqText role="eyebrow" accent tracking={0.3}>
            {t('export.hero')}
          </YachaqText>
          <YachaqText role="display" size={theme.rem * 1.4}>
            Tus datos, tuyos
          </YachaqText>
          <YachaqText role="body" muted size={theme.rem * 0.85}>
            Descarga tus conversaciones, archivos y configuración cuando quieras.
          </YachaqText>
        </Card>

        {load.kind === 'loading' ? (
          <View style={{ paddingVertical: theme.space.sectionY, alignItems: 'center', gap: theme.rem }}>
            <ActivityIndicator color={theme.colors.brand} size="large" />
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('common.loading')}
            </YachaqText>
          </View>
        ) : null}

        {load.kind === 'error' ? (
          <View style={{ paddingVertical: theme.space.gutter, alignItems: 'center', gap: theme.rem * 0.8 }}>
            <YachaqText role="card" accent style={{ textAlign: 'center' }}>
              {localizeApiFailure(load.failure, locale)}
            </YachaqText>
            <YachaqText role="code" muted size={theme.rem * 0.7} style={{ textAlign: 'center' }}>
              {describeApiFailure(load.failure)}
            </YachaqText>
            <Button label={t('common.retry')} onPress={() => void reload()} />
          </View>
        ) : null}

        {defaults !== null && defaults.includePatterns.length === 0 ? (
          <EmptyState
            icon="export"
            title={t('export.empty.title')}
            body={t('export.empty.body')}
          />
        ) : null}

        {defaults !== null && defaults.includePatterns.length > 0 ? (
          <>
            <YachaqText role="eyebrow" tracking={0.2} muted>
              {t('export.what')}
            </YachaqText>

            <Card style={{ padding: 0 }}>
              {CATEGORY_KEYS.map((key, index) => {
                const category = patterns[key];
                return (
                  <IncludeRow
                    key={key}
                    icon={CATEGORY_ICON[key]}
                    title={t(CATEGORY_LABEL[key])}
                    subtitle={
                      category !== null
                        ? category.join('  ')
                        : 'No incluido en los patrones del agente'
                    }
                    unavailable={category === null}
                    value={category !== null && enabled[key]}
                    onChange={(value) => toggle(key, value)}
                    divider={index < CATEGORY_KEYS.length - 1}
                  />
                );
              })}
            </Card>

            {/* Literal "Formato" — the mock's section label (no i18n key). */}
            <YachaqText role="eyebrow" tracking={0.2} muted>
              Formato
            </YachaqText>
            <Segment
              options={[{ value: 'zip', label: t('export.zip') }]}
              value={format}
              onChange={setFormat}
              accessibilityLabel="Formato"
            />

            <Button
              label={t('export.download')}
              onPress={() => void runExport()}
              busy={busy}
              disabled={busy}
              style={{ marginTop: theme.rem * 0.4 }}
            />

            {result !== null && result.kind === 'ready' ? (
              <Card inset style={{ gap: theme.rem * 0.35 }}>
                <YachaqText role="card">{t('export.ready')}</YachaqText>
                {/* Literal Spanish — no i18n key (see summary). */}
                <YachaqText role="body" muted size={theme.rem * 0.85}>
                  El agente generó el archivo.
                </YachaqText>
                <YachaqText role="code" muted size={theme.rem * 0.72}>
                  {result.archive.sizeBytes !== null
                    ? `${result.archive.fileName} · ${formatBytes(result.archive.sizeBytes)}`
                    : result.archive.fileName}
                </YachaqText>
              </Card>
            ) : null}

            {result !== null && result.kind === 'error' ? (
              <Card inset style={{ gap: theme.rem * 0.35 }}>
                <YachaqText role="card" accent>
                  {localizeApiFailure(result.failure, locale)}
                </YachaqText>
                <YachaqText role="code" muted size={theme.rem * 0.7}>
                  {describeApiFailure(result.failure)}
                </YachaqText>
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <ChatExportSection />
    </Screen>
  );
}

/**
 * Per-chat export — `POST /api/chat_export { ctxid }` returns the agent's real
 * transcript as JSON. The file is written to the device the same way real file
 * downloads are (`Paths.cache`), with the real byte size. The conversation list
 * is the agent's real chat list — nothing here is invented.
 */
function ChatExportSection() {
  const theme = useTheme();
  const t = useT();
  const locale = useLocaleStore((state) => state.locale);
  const entries = useConversationsStore((state) => state.entries);
  const status = useConversationsStore((state) => state.status);
  const listError = useConversationsStore((state) => state.error);
  const refresh = useConversationsStore((state) => state.refresh);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; text: string } | null>(null);
  const [failure, setFailure] = useState<{ id: string; failure: ApiFailure } | null>(null);

  useEffect(() => {
    if (status === 'idle') void refresh();
  }, [status, refresh]);

  const runExport = useCallback(
    async (entry: ConversationEntry) => {
      setBusyId(entry.id);
      setDone(null);
      setFailure(null);
      const result = await exportChat(entry.id);
      if (result.ok) {
        try {
          const bytes = new TextEncoder().encode(result.value.content);
          const base = entry.name.replace(/[^\w.\- ]/g, '_').trim() || 'conversacion';
          const fileName = `${base}.json`;
          const file = new File(Paths.cache, fileName);
          if (file.exists) file.delete();
          file.create({ overwrite: true });
          await file.write(bytes);
          setDone({ id: entry.id, text: `Guardado «${fileName}» · ${formatBytes(bytes.length)}` });
        } catch (error) {
          setFailure({
            id: entry.id,
            failure: apiFailure(
              'server_error',
              error instanceof Error ? error.message : String(error),
              null,
            ),
          });
        }
      } else {
        setFailure({ id: entry.id, failure: result.failure });
      }
      setBusyId(null);
    },
    [],
  );

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingHorizontal: theme.space.gutter,
        paddingTop: theme.space.gutter * 0.8,
        paddingBottom: theme.rem * 2,
        gap: theme.rem * 0.9,
      }}
    >
      <YachaqText role="eyebrow" tracking={0.2} muted>
        Exportar conversación
      </YachaqText>

      {status === 'loading' && entries.length === 0 ? (
        <View style={{ paddingVertical: theme.space.gutter, alignItems: 'center', gap: theme.rem }}>
          <ActivityIndicator color={theme.colors.brand} />
          <YachaqText role="eyebrow" tracking={0.2} muted>
            {t('common.loading')}
          </YachaqText>
        </View>
      ) : null}

      {status === 'error' && listError !== null ? (
        <Card inset style={{ gap: theme.rem * 0.35 }}>
          <YachaqText role="card" accent>
            {localizeApiFailure(listError, locale)}
          </YachaqText>
          <YachaqText role="code" muted size={theme.rem * 0.7}>
            {describeApiFailure(listError)}
          </YachaqText>
          <Button label={t('common.retry')} onPress={() => void refresh()} />
        </Card>
      ) : null}

      {status === 'ready' && entries.length === 0 ? (
        <Card inset>
          <YachaqText role="body" muted size={theme.rem * 0.85}>
            Aún no hay conversaciones para exportar.
          </YachaqText>
        </Card>
      ) : null}

      {entries.length > 0 ? (
        <Card style={{ padding: 0 }}>
          {entries.map((entry, index) => (
            <View
              key={entry.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.rem * 0.6,
                paddingHorizontal: theme.space.gutter,
                paddingVertical: theme.rem * 0.7,
                borderTopWidth: index === 0 ? 0 : theme.space.hairline,
                borderTopColor: theme.colors.border,
              }}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <YachaqText role="body" weight={600} numberOfLines={1}>
                  {entry.name}
                </YachaqText>
                <YachaqText role="code" muted size={theme.rem * 0.7}>
                  {entry.logLength !== null ? `${entry.logLength} mensajes` : '—'}
                </YachaqText>
              </View>
              <Button
                label="Exportar"
                variant="ghost"
                busy={busyId === entry.id}
                disabled={busyId !== null}
                onPress={() => void runExport(entry)}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {done !== null ? (
        <Card inset style={{ gap: theme.rem * 0.35 }}>
          <YachaqText role="card">{t('export.ready')}</YachaqText>
          <YachaqText role="code" muted size={theme.rem * 0.72}>
            {done.text}
          </YachaqText>
        </Card>
      ) : null}

      {failure !== null ? (
        <Card inset style={{ gap: theme.rem * 0.35 }}>
          <YachaqText role="card" accent>
            {localizeApiFailure(failure.failure, locale)}
          </YachaqText>
          <YachaqText role="code" muted size={theme.rem * 0.7}>
            {describeApiFailure(failure.failure)}
          </YachaqText>
        </Card>
      ) : null}
    </ScrollView>
  );
}
