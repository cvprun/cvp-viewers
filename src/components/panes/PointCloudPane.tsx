import {useMemo, useRef, useState} from 'react';

import {Circle, Crosshair, Palette} from 'lucide-react';

import Hint from '@/ui/Hint';
import {Slider} from '@/ui/slider';
import PointCloudViewer from '@/components/PointCloudViewer';
import type {ViewerPaneProps} from '@/components/types';
import {useViewersI18n} from '@/i18n/useViewersI18n';

import PaneToolbarSlot from '@/components/panes/PaneToolbarSlot';

type ColorMap = 'original' | 'height' | 'intensity';

const COLOR_MAPS: {value: ColorMap; labelKey: string}[] = [
  {value: 'original', labelKey: 'pointCloudViewer.original'},
  {value: 'height', labelKey: 'pointCloudViewer.height'},
  {value: 'intensity', labelKey: 'pointCloudViewer.intensity'},
];

const BACKGROUND_PRESETS: {color: string; labelKey: string}[] = [
  {color: '#1a1a2e', labelKey: 'pointCloudViewer.bgDarkNavy'},
  {color: '#000000', labelKey: 'pointCloudViewer.bgBlack'},
  {color: '#1f2937', labelKey: 'pointCloudViewer.bgDarkGray'},
  {color: '#ffffff', labelKey: 'pointCloudViewer.bgWhite'},
];

/**
 * 포인트 클라우드 pane.
 *
 * 도구 모음은 pane 안에 두고 셸 하단 바에 넣는다 — 뷰어마다 다른 도구를
 * 셸이 알 필요가 없고, 뷰어를 바꾸면 도구도 같이 바뀐다.
 */
export default function PointCloudPane({data, ctx, toolbarSlot}: ViewerPaneProps) {
  const {t} = useViewersI18n();
  // 프리셋 배열의 라벨 키는 런타임 값이라 i18next 의 리터럴 키 타입에 안 맞는다.
  const tr = useMemo(() => t as unknown as (key: string) => string, [t]);
  const fitToViewRef = useRef<(() => void) | null>(null);
  const [pointSize, setPointSize] = useState(2.0);
  const [colorMap, setColorMap] = useState<ColorMap>('original');
  const [backgroundColor, setBackgroundColor] = useState('#1a1a2e');
  const [pointCount, setPointCount] = useState<number | null>(null);

  const toolbar = (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex min-w-36 flex-1 items-center gap-2">
        <Hint label={t('pointCloudViewer.pointSize')}>
          <Circle className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
        </Hint>
        <Slider
          min={0.5}
          max={8}
          step={0.5}
          value={[pointSize]}
          onValueChange={([val]) => {
            if (val !== undefined) {
              setPointSize(val);
            }
          }}
          className="flex-1"
          aria-label={t('pointCloudViewer.pointSize')}
        />
        <span className="w-8 text-right text-xs tabular-nums text-muted-foreground">
          {pointSize.toFixed(1)}
        </span>
      </div>

      <div className="flex items-center gap-1">
        <Hint label={t('pointCloudViewer.colorMap')}>
          <Palette className="mr-1 h-4 w-4 flex-shrink-0 text-muted-foreground" />
        </Hint>
        {COLOR_MAPS.map(({value, labelKey}) => (
          <button
            key={value}
            onClick={() => setColorMap(value)}
            className={`rounded px-2 py-1 text-xs transition-colors ${
              colorMap === value
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
            aria-pressed={colorMap === value}
          >
            {tr(labelKey)}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-1">
        {BACKGROUND_PRESETS.map(({color, labelKey}) => (
          <Hint key={color} label={tr(labelKey)}>
            <button
              onClick={() => setBackgroundColor(color)}
              className={`h-5 w-5 rounded-full border-2 transition-all ${
                backgroundColor === color
                  ? 'scale-110 border-primary'
                  : 'border-muted-foreground/30 hover:border-muted-foreground'
              }`}
              style={{backgroundColor: color}}
              aria-label={tr(labelKey)}
              aria-pressed={backgroundColor === color}
            />
          </Hint>
        ))}
      </div>

      {pointCount !== null && (
        <span className="text-xs tabular-nums text-muted-foreground">
          {t('pointCloudViewer.points', {count: pointCount})}
        </span>
      )}

      <Hint label={t('pointCloudViewer.fitToView')}>
        <button
          onClick={() => fitToViewRef.current?.()}
          className="ml-auto rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={t('pointCloudViewer.fitToView')}
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </Hint>
    </div>
  );

  return (
    <>
      <PaneToolbarSlot slot={toolbarSlot}>{toolbar}</PaneToolbarSlot>
      <PointCloudViewer
        data={data}
        fileName={ctx.name}
        pointSize={pointSize}
        colorMap={colorMap}
        backgroundColor={backgroundColor}
        onLoad={({pointCount: count}) => setPointCount(count)}
        fitToViewRef={fitToViewRef}
        className="rounded-none"
      />
    </>
  );
}
