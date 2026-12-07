import {
  BookText,
  Box,
  Boxes,
  Braces,
  File,
  FileArchive,
  FileText,
  Image,
  Music,
  Network,
  Table2,
  Type,
  Video,
  type LucideIcon,
} from 'lucide-react';

import {getPreviewKinds} from '@/lib/file-preview';
import type {PreviewKind} from '@/lib/file-preview';
import {getExtension, isArchiveName} from '@/lib/viewers/registry';

const KIND_ICONS: Record<PreviewKind, LucideIcon> = {
  image: Image,
  video: Video,
  audio: Music,
  csv: Table2,
  json: Braces,
  text: FileText,
  pointcloud: Box,
  model3d: Boxes,
};

const KIND_COLORS: Record<PreviewKind, string> = {
  image: 'text-emerald-500/70',
  video: 'text-rose-500/70',
  audio: 'text-amber-500/70',
  csv: 'text-teal-500/70',
  json: 'text-orange-500/70',
  text: 'text-sky-500/70',
  pointcloud: 'text-violet-500/70',
  model3d: 'text-indigo-500/70',
};

/**
 * 미리보기 종류로는 갈리지 않지만 한눈에 알아봐야 하는 확장자들.
 *
 * 목록에서 아이콘이 전부 회색 문서로 보이면 아카이브와 PDF 를 눈으로 못 고른다.
 * 종류 판정(레지스트리)과 달리 여기는 순전히 표시용이다.
 */
const EXT_ICONS: Record<string, {icon: LucideIcon; color: string}> = {
  pdf: {icon: BookText, color: 'text-red-500/70'},
  ttf: {icon: Type, color: 'text-fuchsia-500/70'},
  otf: {icon: Type, color: 'text-fuchsia-500/70'},
  woff: {icon: Type, color: 'text-fuchsia-500/70'},
  woff2: {icon: Type, color: 'text-fuchsia-500/70'},
  hwp: {icon: FileText, color: 'text-blue-500/70'},
  hwpx: {icon: FileText, color: 'text-blue-500/70'},
  drawio: {icon: Network, color: 'text-orange-500/70'},
  dio: {icon: Network, color: 'text-orange-500/70'},
};

const ARCHIVE_ICON = {icon: FileArchive, color: 'text-amber-600/70'};

interface FileIconProps {
  name?: string;
  type?: string;
  className?: string;
}

export default function FileIcon({
  name = '',
  type = '',
  className = 'h-4 w-4',
}: FileIconProps) {
  const ext = getExtension(name);
  const special = isArchiveName(name) ? ARCHIVE_ICON : EXT_ICONS[ext];
  if (special) {
    const Special = special.icon;
    return <Special className={`${className} ${special.color}`} strokeWidth={1.5} />;
  }

  const kind = getPreviewKinds(name, type)[0];
  if (!kind) {
    return (
      <File className={`${className} text-muted-foreground/70`} strokeWidth={1.5} />
    );
  }
  const Icon = KIND_ICONS[kind];
  return <Icon className={`${className} ${KIND_COLORS[kind]}`} strokeWidth={1.5} />;
}
