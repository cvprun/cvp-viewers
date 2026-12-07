import {useEffect, useId, useState} from 'react';

import {Slider} from '@/ui/slider';
import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';

import PaneStatus from '@/components/panes/PaneStatus';
import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';

/** 미리 그려 보는 글자 크기(px). */
const PREVIEW_SIZES = [16, 24, 32, 48, 64] as const;

/**
 * 폰트 뷰어.
 *
 * 파일을 실제 웹폰트로 등록해 견본 문장을 그린다 — 이름과 메타데이터만 늘어놓는
 * 것보다 "이 폰트가 어떻게 생겼나" 를 훨씬 빨리 답한다. 등록한 face 는 언마운트
 * 때 반드시 지운다(문서 전역에 남으면 다음 파일과 이름이 부딪힌다).
 */
export default function FontPane({source, data, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  const familyId = useId();
  const family = `cvp-font-preview-${familyId.replace(/[^a-zA-Z0-9]/g, '')}`;

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [size, setSize] = useState(32);

  useEffect(() => {
    if (!data || typeof FontFace === 'undefined') {
      return;
    }
    let cancelled = false;
    const face = new FontFace(family, data);

    face
      .load()
      .then(loaded => {
        if (cancelled) {
          return;
        }
        document.fonts.add(loaded);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
      try {
        document.fonts.delete(face);
      } catch {
        // 등록 전에 떠났으면 지울 것도 없다.
      }
    };
  }, [data, family]);

  if (failed) {
    return <PaneStatus error={t('fileBrowser.font.loadError')} />;
  }
  if (!ready) {
    return <PaneStatus loading />;
  }

  const sample = t('fileBrowser.font.sample');

  return (
    <>
      <PaneToolbarSlot slot={toolbarSlot}>
        <div className="flex min-w-48 items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {t('fileBrowser.font.size')}
          </span>
          <Slider
            min={12}
            max={96}
            step={2}
            value={[size]}
            onValueChange={([value]) => {
              if (value !== undefined) {
                setSize(value);
              }
            }}
            className="w-40"
            aria-label={t('fileBrowser.font.size')}
          />
          <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
            {size}px
          </span>
        </div>
      </PaneToolbarSlot>

      <div className="h-full overflow-auto p-8" aria-label={source.name}>
        <p style={{fontFamily: family, fontSize: size}} className="mb-8 break-words">
          {sample}
        </p>
        <div className="space-y-4 border-t pt-6">
          {PREVIEW_SIZES.map(preview => (
            <p
              key={preview}
              style={{fontFamily: family, fontSize: preview}}
              className="break-words"
            >
              <span className="mr-3 align-middle font-sans text-xs text-muted-foreground">
                {preview}px
              </span>
              {sample}
            </p>
          ))}
        </div>
      </div>
    </>
  );
}
