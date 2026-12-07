import {useMemo} from 'react';

import {useTranslation} from 'react-i18next';

import {PaneStatus} from '@cvprun/viewers';
import type {ViewerPaneProps} from '@cvprun/viewers';

import {summarizeCvp} from '~/viewers/cvp-json';

/**
 * 데모가 `extraViewers` 로 더한 뷰어: CVP 매니페스트(`*.cvp.json`)의 클래스 · 샘플 · 어노테이션 수를 요약한다.
 * 확장 지점이 공개 API 만으로 동작하는지 보이는 예다(docs/guides/api.md "확장 뷰어").
 */
export default function CvpJsonPane({data}: ViewerPaneProps) {
  const {t, i18n} = useTranslation();
  const parsed = useMemo(() => {
    if (!data) return {summary: null, error: null};
    try {
      const json: unknown = JSON.parse(new TextDecoder().decode(data));
      const summary = summarizeCvp(json);
      return summary
        ? {summary, error: null}
        : {summary: null, error: t('cvpJson.notManifest')};
    } catch (error) {
      return {
        summary: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [data, t]);

  if (!parsed.summary) {
    return <PaneStatus loading={!data} error={parsed.error} />;
  }
  const {summary} = parsed;
  const count = new Intl.NumberFormat(i18n.resolvedLanguage);
  const stats: [string, string][] = [
    [t('cvpJson.samples'), count.format(summary.samples)],
    [t('cvpJson.annotations'), count.format(summary.annotations)],
    [t('cvpJson.classes'), count.format(summary.classes.length)],
  ];

  return (
    <div className="h-full overflow-auto p-6" data-testid="cvp-json-pane">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <header className="space-y-1">
          <h2 className="text-lg font-semibold">{t('cvpJson.title')}</h2>
          {summary.source && (
            <p className="text-sm break-all text-muted-foreground">{summary.source}</p>
          )}
          {summary.version && (
            <p className="text-xs text-muted-foreground">
              {t('cvpJson.version', {version: summary.version})}
            </p>
          )}
        </header>
        <dl className="grid grid-cols-3 gap-3">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-lg border p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {summary.classes.length > 0 && (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">{t('cvpJson.class')}</th>
                <th className="py-1 font-medium">{t('cvpJson.geometry')}</th>
                <th className="py-1 text-right font-medium">
                  {t('cvpJson.annotations')}
                </th>
              </tr>
            </thead>
            <tbody>
              {summary.classes.map(cls => (
                <tr key={cls.name} className="border-t">
                  <td className="py-1.5">
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden
                        className="size-3 rounded-sm border"
                        style={{background: cls.color ?? 'transparent'}}
                      />
                      {cls.name}
                    </span>
                  </td>
                  <td className="py-1.5 text-muted-foreground">
                    {cls.geometryType ?? '—'}
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {count.format(cls.annotations)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
