import { useEffect, useRef } from 'react';
import { useActiveViewerRef } from '../hooks/useActiveViewerRef.ts';
import { useI18n } from '../i18n/useI18n.ts';
import { useShellView } from '../layout/use-shell-view.ts';
import { Icon } from '../ui/Icon.tsx';
import { useTabs } from './useTabs.ts';

export function TabBar() {
  const { t } = useI18n();
  const tabState = useTabs();
  const { ref: activeRef } = useActiveViewerRef();
  const view = useShellView();
  const stripRef = useRef<HTMLDivElement>(null);
  const currentRef = view === 'notes' ? activeRef : null;

  useEffect(() => {
    const strip = stripRef.current;
    const current = strip?.querySelector('[aria-selected="true"]')?.parentElement;
    if (strip === null || !(current instanceof HTMLElement)) {
      return;
    }
    const end = current.offsetLeft + current.offsetWidth;
    if (current.offsetLeft < strip.scrollLeft) {
      strip.scrollLeft = current.offsetLeft;
    } else if (end > strip.scrollLeft + strip.clientWidth) {
      strip.scrollLeft = end - strip.clientWidth;
    }
  }, [currentRef, tabState.tabs.length]);

  if (tabState.tabs.length === 0) {
    return null;
  }

  return (
    <div ref={stripRef} className="tab-strip" role="tablist" aria-label={t('web.tabs.aria')}>
      {tabState.tabs.map((tab) => {
        const selected = tab.ref === currentRef;
        return (
          <div
            key={tab.id}
            className={`tab-strip__item${selected ? ' tab-strip__item--active' : ''}`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              className="tab-strip__tab"
              title={tab.title}
              onClick={() => {
                tabState.activateTab(tab.id);
              }}
            >
              {tab.title}
            </button>
            <button
              type="button"
              className="tab-strip__close"
              aria-label={t('web.tabs.close', { title: tab.title })}
              onClick={() => {
                tabState.closeTab(tab.id);
              }}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
