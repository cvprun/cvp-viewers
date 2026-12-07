import {useCallback, useMemo, useState} from 'react';

import {ArrowUp, ChevronRight, FileArchive, Folder, HardDrive} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';

import {FileIcon, ViewerShell} from '@cvprun/viewers';
import {getExtension, isArchiveName} from '@cvprun/viewers/core';
import type {FileSource, ViewerId, ViewerPreference} from '@cvprun/viewers/core';

import {downloadSource} from '~/chrome/download';
import {formatBytes} from '~/chrome/format';
import {innerChild, innerParent, listArchiveFolder} from '~/screens/ArchiveFolder';
import {useTypeContext} from '~/screens/type-context';
import {useArchiveIndex} from '~/screens/useArchiveIndex';
import {
  demoStore,
  listFolder,
  setLocation,
  setPreference,
  useDemoState,
  type DemoLocation,
  type Store,
  type DemoState,
} from '~/store/tree';
import {Button} from '~/ui/button';
import {cn} from '~/ui/cn';
import {demoViewers} from '~/viewers/extensions';

/** 목록의 한 줄. 폴더 · 아카이브는 들어가고 파일은 뷰어로 연다. */
interface Row {
  key: string;
  name: string;
  kind: 'folder' | 'archive' | 'file';
  size: number | null;
  type: string;
  /** 파일이면 그 소스(뷰어의 `items` 순서가 이 목록의 파일 순서다). */
  source: FileSource | null;
  open: () => void;
}

function typeLabel(name: string, mime: string): string {
  return mime || getExtension(name).toUpperCase();
}

function parentFolder(folder: string): string {
  const slash = folder.lastIndexOf('/');
  return slash < 0 ? '' : folder.slice(0, slash);
}

/** 경로 막대의 한 마디. */
interface Crumb {
  label: string;
  location: DemoLocation;
  archive?: boolean;
}

function crumbsOf(location: DemoLocation, rootLabel: string): Crumb[] {
  const crumbs: Crumb[] = [{label: rootLabel, location: {folder: '', archive: null}}];
  const parts = location.folder ? location.folder.split('/') : [];
  parts.forEach((part, i) =>
    crumbs.push({
      label: part,
      location: {folder: parts.slice(0, i + 1).join('/'), archive: null},
    })
  );
  if (location.archive) {
    const {path, inner} = location.archive;
    crumbs.push({
      label: path.slice(path.lastIndexOf('/') + 1),
      location: {folder: location.folder, archive: {path, inner: ''}},
      archive: true,
    });
    const innerParts = inner.split('/').filter(Boolean);
    innerParts.forEach((part, i) =>
      crumbs.push({
        label: part,
        location: {
          folder: location.folder,
          archive: {path, inner: `${innerParts.slice(0, i + 1).join('/')}/`},
        },
      })
    );
  }
  return crumbs;
}

/** 한 단계 위. 뿌리면 `null`. */
function upOf(location: DemoLocation): DemoLocation | null {
  if (location.archive) {
    const inner = innerParent(location.archive.inner);
    return inner === null
      ? {folder: location.folder, archive: null}
      : {folder: location.folder, archive: {...location.archive, inner}};
  }
  return location.folder
    ? {folder: parentFolder(location.folder), archive: null}
    : null;
}

export interface BrowserProps {
  store?: Store<DemoState>;
}

/**
 * 파일 브라우저: 경로 막대 · 목록 · 뷰어 셸. 폴더와 아카이브는 들어가고, 파일을 고르면 `ViewerShell` 이 지금
 * 폴더의 파일을 `items` 로 받아 연다(docs/guides/demo-app.md).
 */
export default function Browser({store = demoStore}: BrowserProps) {
  const {t} = useTranslation();
  const state = useDemoState(store);
  const {location} = state;
  const go = useCallback(
    (next: DemoLocation) => store.setState(s => setLocation(s, next)),
    [store]
  );

  // 아카이브 안이면 그 아카이브의 목차를 읽는다.
  const archiveFile = location.archive ? state.files[location.archive.path] : undefined;
  const archive = useArchiveIndex(archiveFile?.source ?? null);

  const [openId, setOpenId] = useState<string | null>(null);

  const rows: Row[] = useMemo(() => {
    if (location.archive) {
      if (!archiveFile || !archive.index) return [];
      const {inner} = location.archive;
      const listing = listArchiveFolder(archiveFile.source, archive.index, inner);
      return [
        ...listing.folders.map((folder): Row => ({
          key: `d:${folder}`,
          name: folder,
          kind: 'folder',
          size: null,
          type: '',
          source: null,
          open: () =>
            go({
              ...location,
              archive: {...location.archive!, inner: innerChild(inner, folder)},
            }),
        })),
        ...listing.files.map(({entry, source}): Row => ({
          key: `f:${entry.path}`,
          name: entry.name,
          kind: 'file',
          size: entry.size,
          type: typeLabel(entry.name, ''),
          source,
          open: () => setOpenId(source.id),
        })),
      ];
    }
    const listing = listFolder(state, location.folder);
    return [
      ...listing.folders.map((folder): Row => ({
        key: `d:${folder}`,
        name: folder,
        kind: 'folder',
        size: null,
        type: '',
        source: null,
        open: () =>
          go({
            folder: location.folder ? `${location.folder}/${folder}` : folder,
            archive: null,
          }),
      })),
      ...listing.files.map((file): Row => ({
        key: `f:${file.path}`,
        name: file.name,
        kind: isArchiveName(file.name) ? 'archive' : 'file',
        size: file.size,
        type: typeLabel(file.name, file.file.type),
        source: file.source,
        open: isArchiveName(file.name)
          ? () => go({folder: location.folder, archive: {path: file.path, inner: ''}})
          : () => setOpenId(file.source.id),
      })),
    ];
  }, [state, location, archiveFile, archive.index, go]);

  // 뷰어가 오가는 것은 지금 폴더의 파일이다(아카이브도 뷰어 메뉴의 "아카이브로 보기" 로 들어간다).
  const items = useMemo(
    () => rows.flatMap(row => (row.source ? [row.source] : [])),
    [rows]
  );
  const index = openId ? items.findIndex(item => item.id === openId) : -1;
  const current = index >= 0 ? items[index] : null;
  const typeContext = useTypeContext(current);

  const extraViewers = useMemo(() => demoViewers(t('cvpJson.label')), [t]);

  const enterArchive = useCallback(() => {
    if (!current || location.archive) return;
    const file = Object.values(state.files).find(f => f.source.id === current.id);
    if (!file) return;
    setOpenId(null);
    go({folder: location.folder, archive: {path: file.path, inner: ''}});
  }, [current, location, state.files, go]);

  const onSetDefaultViewer = useCallback(
    (matchKind: ViewerPreference['matchKind'], pattern: string, viewerId: ViewerId) => {
      store.setState(s => setPreference(s, matchKind, pattern, viewerId));
      toast.success(t('browser.defaultSet', {pattern}));
    },
    [store, t]
  );

  const onDownload = useCallback(() => {
    if (!current) return;
    downloadSource(current).catch((error: unknown) =>
      toast.error(
        t('browser.downloadFailed', {
          reason: error instanceof Error ? error.message : String(error),
        })
      )
    );
  }, [current, t]);

  const up = upOf(location);
  const crumbs = crumbsOf(location, t('browser.root'));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav
        aria-label={t('browser.path')}
        className="flex items-center gap-1 border-b px-3 py-1.5 text-sm"
      >
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          disabled={!up}
          aria-label={t('browser.up')}
          onClick={() => up && go(up)}
        >
          <ArrowUp />
        </Button>
        <ol className="flex min-w-0 flex-wrap items-center gap-0.5">
          {crumbs.map((crumb, i) => {
            const last = i === crumbs.length - 1;
            const Icon = i === 0 ? HardDrive : crumb.archive ? FileArchive : null;
            return (
              <li key={i} className="flex min-w-0 items-center gap-0.5">
                {i > 0 && (
                  <ChevronRight
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                )}
                <button
                  type="button"
                  aria-current={last ? 'location' : undefined}
                  onClick={() => go(crumb.location)}
                  className={cn(
                    'flex min-w-0 items-center gap-1 truncate rounded-sm px-1.5 py-0.5 hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none',
                    last ? 'font-medium' : 'text-muted-foreground'
                  )}
                >
                  {Icon && <Icon className="size-3.5 shrink-0" aria-hidden />}
                  <span className="truncate">{crumb.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="min-h-0 flex-1 overflow-auto">
        {location.archive && archive.error ? (
          <div role="alert" className="m-6 space-y-1 rounded-lg border p-4 text-sm">
            <p className="font-medium">
              {t(`browser.archiveError.${archive.error.problem}`)}
            </p>
            <p className="break-all text-muted-foreground">{archive.error.message}</p>
          </div>
        ) : location.archive && !archive.index ? (
          <p className="p-6 text-sm text-muted-foreground">
            {t('browser.archiveLoading')}
          </p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">
            {t('browser.emptyFolder')}
          </p>
        ) : (
          <table className="w-full text-sm" data-testid="file-list">
            <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="px-3 py-2 font-medium">{t('browser.name')}</th>
                <th className="w-28 px-3 py-2 text-right font-medium">
                  {t('browser.size')}
                </th>
                <th className="hidden w-48 px-3 py-2 font-medium sm:table-cell">
                  {t('browser.kind')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.key} className="border-b hover:bg-accent/50">
                  <td className="px-1 py-0.5">
                    <button
                      type="button"
                      onClick={row.open}
                      className="flex w-full min-w-0 items-center gap-2 rounded-sm px-2 py-1.5 text-left focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {row.kind === 'folder' ? (
                        <Folder className="size-4 shrink-0 text-sky-600" aria-hidden />
                      ) : (
                        <FileIcon
                          name={row.name}
                          type={row.type}
                          className="size-4 shrink-0"
                        />
                      )}
                      <span className="truncate">{row.name}</span>
                    </button>
                  </td>
                  <td className="px-3 py-0.5 text-right text-muted-foreground tabular-nums">
                    {row.size === null ? '' : formatBytes(row.size)}
                  </td>
                  <td className="hidden truncate px-3 py-0.5 text-muted-foreground sm:table-cell">
                    {row.kind === 'folder'
                      ? t('browser.folder')
                      : row.kind === 'archive'
                        ? t('browser.archive')
                        : row.type}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ViewerShell
        open={current !== null}
        onOpenChange={open => {
          if (!open) setOpenId(null);
        }}
        // 종류 판정(스니핑 포함)이 끝난 뒤에 소스를 준다. 그 전에 주면 이름만으로 고른 뷰어가 잠깐 뜬다.
        source={typeContext ? current : null}
        typeContext={typeContext ?? undefined}
        items={items}
        index={Math.max(index, 0)}
        onIndexChange={next => setOpenId(items[next]?.id ?? null)}
        preferences={state.preferences as ViewerPreference[]}
        onSetDefaultViewer={onSetDefaultViewer}
        onDownload={onDownload}
        onEnterArchive={location.archive ? undefined : enterArchive}
        extraViewers={extraViewers}
      />
    </div>
  );
}
