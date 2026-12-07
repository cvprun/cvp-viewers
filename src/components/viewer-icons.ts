/**
 * 내장 뷰어 id → 메뉴 아이콘. 레지스트리(`lib/viewers/registry.ts`)는 React 없는 모듈이라 아이콘을 여기 둔다.
 * 값은 files.cvp.run 의 레지스트리에 있던 것과 같다. host 가 더한 뷰어는 `ViewerExtension.icon` 을 쓴다.
 */
import {
  Binary,
  BookText,
  Box,
  Braces,
  Cloud,
  FileArchive,
  FileText,
  Image,
  Music,
  Sheet,
  Table2,
  Type,
  Video,
  type LucideIcon,
} from 'lucide-react';

import type {BuiltinViewerId, ViewerId} from '@/lib/viewers/registry';

export const VIEWER_ICONS: Readonly<Record<BuiltinViewerId, LucideIcon>> = {
  pointcloud: Cloud,
  model3d: Box,
  image: Image,
  video: Video,
  audio: Music,
  csv: Sheet,
  parquet: Table2,
  'json-tree': Braces,
  text: FileText,
  pdf: BookText,
  font: Type,
  'svg-source': FileText,
  archive: FileArchive,
  hex: Binary,
  // 옛 이름(`LegacyPreviewKind`)의 `json` 은 뷰어 id 가 아니지만 유니온에 들어 있다.
  json: Braces,
};

/** 내장 뷰어의 아이콘. 모르는 id 면 undefined. */
export function viewerIcon(id: ViewerId): LucideIcon | undefined {
  return (VIEWER_ICONS as Record<string, LucideIcon>)[id];
}
