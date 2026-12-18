import { interpolateTemplate, evaluateCondition, createEl, getValueByPath, sanitizeHtml, isRestrictedValue } from './utils.js';
import { hasComponent, renderComponent } from './components/ComponentRegistry.js';
import { openFlyoutDrawer } from './flyout.js';
import { renderArrayAsTable, renderTableColumnLayout, renderTableGridLayout, renderTableRowLayout } from './tables.js';
import { getItemSummaryTag, getItemTitle, renderRedactedWarning } from './values.js';

export function renderGroupBody(group, data, container, context = {}, depth = 0) {
  if (depth > 10) return false;

  const props = context.sourceObj || {};
  const serviceName = group.service || context.serviceName;
  const inCard = context.inCard || false;
  const featureLoop = context.featureLoop || false;
  const feature = context.feature;
  const currentCtx = { sourceObj: props, serviceName, rootData: data, feature };

  if (group.showIf && !evaluateCondition(group.showIf, currentCtx)) {
    return false;
  }

  if (group.type === 'array' && group.hideIfEmpty) {
    const itemsSource = getValueByPath(props, group.key);
    if (!isRestrictedValue(itemsSource) && (!Array.isArray(itemsSource) || itemsSource.length === 0)) {
      return false;
    }
  }

  const renderInner = (innerContainer) => {
    const localProps = props;
    const ctx = { sourceObj: localProps, serviceName, rootData: data, feature };

    if (group.type && hasComponent(group.type)) {
      const compEl = renderComponent(group.type, group, ctx, depth);
      if (compEl) {
        innerContainer.appendChild(compEl);
        return;
      }
    }

    if (group.content && group.type !== 'array') {
      const renderedHtml = interpolateTemplate(group.content || '', ctx);
      innerContainer.appendChild(createEl('div', { class: 'custom-html-block group-intro-html', html: sanitizeHtml(renderedHtml) }));
    }
    if (group.type === 'array') {
      const itemsSource = getValueByPath(localProps, group.key);
      const allItems = Array.isArray(itemsSource) ? itemsSource : [];

      if (allItems.length === 0) {
        if (isRestrictedValue(itemsSource)) {
          innerContainer.appendChild(renderRedactedWarning(itemsSource, true));
          return;
        }

        const parentKeyPath = group.key.includes('.') ? group.key.split('.').slice(0, -1).join('.') : '';
        const lastKey = group.key.includes('.') ? group.key.split('.').pop() : group.key;
        const parentObj = parentKeyPath ? getValueByPath(localProps, parentKeyPath) : localProps;

        const statusVal = parentObj ? parentObj[lastKey + '_status'] : undefined;
        const messageVal = parentObj ? parentObj[lastKey + '_message'] : undefined;

        if (statusVal === 'restricted' || messageVal) {
          innerContainer.appendChild(renderRedactedWarning(messageVal, true));
        } else {
          innerContainer.appendChild(createEl('div', { class: 'empty-data text-muted', text: 'Inga uppgifter' }));
        }
        return;
      }

      const threshold = group.inspectorThreshold || 4;
      const isAutoInspector = (group.arrayLayout === 'auto' || window.reportDisposition === 'auto') && allItems.length > threshold;
      const isInspectorMode = group.arrayLayout === 'inspector' || window.reportDisposition === 'inspector' || isAutoInspector;
      const isFlyoutMode = group.arrayLayout === 'flyout' || window.reportDisposition === 'flyout';
      const isDrawerMode = group.arrayLayout === 'drawer' || group.arrayLayout === 'accordion' || window.reportDisposition === 'drawers';

      if (isInspectorMode && allItems.length > 0) {
        const workspace = createEl('div', { class: 'inspector-workspace' });
        const navEl = createEl('div', { class: 'inspector-nav' });
        const canvasEl = createEl('div', { class: 'inspector-canvas' });
        const navButtons = [];

        const renderItemInto = (target, idx) => {
          const item = allItems[idx];
          const canvasHeader = createEl('div', { class: 'inspector-canvas-header' });
          canvasHeader.appendChild(createEl('h3', { text: getItemTitle(item, idx, group) }));
          target.appendChild(canvasHeader);

          if (group.fields && group.fields.length > 0) {
            target.appendChild(renderArrayAsTable([item], { ...group, service: serviceName }, ctx, depth + 1));
          }

          if (Array.isArray(group.groups)) {
            group.groups.forEach(sub => {
              renderGroupBody(sub, data, target, {
                sourceObj: item,
                serviceName,
                inCard: false,
                featureLoop
              }, depth + 1);
            });
          }
        };

        const renderActiveItem = (activeIdx) => {
          while (canvasEl.firstChild) canvasEl.removeChild(canvasEl.firstChild);
          navButtons.forEach((btn, bi) => btn.classList.toggle('active', bi === activeIdx));
          if (allItems[activeIdx]) renderItemInto(canvasEl, activeIdx);
        };

        workspace._renderAllForPrint = () => {
          const all = createEl('div', { class: 'inspector-print-all' });
          allItems.forEach((_, i) => {
            const card = createEl('div', { class: 'card' });
            renderItemInto(card, i);
            all.appendChild(card);
          });
          workspace.appendChild(all);
          return () => all.remove();
        };

        allItems.forEach((item, idx) => {
          const navItem = createEl('button', { class: 'inspector-nav-item' + (idx === 0 ? ' active' : '') });
          const titleText = getItemTitle(item, idx, group);
          const primaryTag = getItemSummaryTag(item, group.titleField);

          const titleEl = createEl('span', { class: 'inspector-item-title', text: titleText });
          navItem.appendChild(titleEl);

          if (primaryTag && primaryTag !== titleText) {
            navItem.appendChild(createEl('span', { class: 'inspector-item-tag', text: primaryTag }));
          }

          navItem.addEventListener('click', () => {
            renderActiveItem(idx);
          });

          navButtons.push(navItem);
          navEl.appendChild(navItem);
        });

        renderActiveItem(0);

        workspace.appendChild(navEl);
        workspace.appendChild(canvasEl);
        innerContainer.appendChild(workspace);
        return;
      }

      if (isFlyoutMode && allItems.length > 0) {
        const flyoutList = createEl('div', { class: 'flyout-list' });
        allItems.forEach((item, idx) => {
          const summaryCard = createEl('div', { class: 'flyout-summary-card' });
          const titleText = getItemTitle(item, idx, group);
          const primaryTag = getItemSummaryTag(item, group.titleField);

          const infoDiv = createEl('div');
          infoDiv.appendChild(createEl('strong', { text: titleText }));
          if (primaryTag && primaryTag !== titleText) {
            infoDiv.appendChild(createEl('span', { style: 'color: var(--text-muted); font-size: 12px; margin-left: 8px;', text: primaryTag }));
          }
          summaryCard.appendChild(infoDiv);

          const openBtn = createEl('button', { 
            class: 'flyout-open-btn', 
            html: '<i class="fa-solid fa-arrow-up-right-from-square"></i> Inspektera' 
          });

          openBtn.addEventListener('click', () => {
            openFlyoutDrawer(titleText, (bodyEl) => {
              if (group.fields && group.fields.length > 0) {
                bodyEl.appendChild(renderArrayAsTable([item], { ...group, service: serviceName }, ctx, depth + 1));
              }

              if (Array.isArray(group.groups)) {
                group.groups.forEach(sub => {
                  renderGroupBody(sub, data, bodyEl, {
                    sourceObj: item,
                    serviceName,
                    inCard: false,
                    featureLoop
                  }, depth + 1);
                });
              }
            });
          });

          summaryCard.appendChild(openBtn);
          flyoutList.appendChild(summaryCard);
        });
        innerContainer.appendChild(flyoutList);
        return;
      }

      if (group.arrayLayout === 'table') {
        innerContainer.appendChild(renderArrayAsTable(allItems, { ...group, service: serviceName, tableLayout: 'column' }, ctx, depth + 1));
        return;
      }

      const isCardLayout = group.arrayLayout === 'card' || group.arrayLayout === 'cards';
      const wrapperCards = createEl('div', { class: isCardLayout ? 'array-cards' : 'array-list' });
      const itemsFragment = document.createDocumentFragment();

      allItems.forEach((item, idx) => {
        if (isDrawerMode) {
          const itemDrawer = createEl('details', { class: 'item-drawer card' });
          if (idx === 0) itemDrawer.open = true;

          const summary = createEl('summary', { class: 'drawer-summary' });
          const titleText = getItemTitle(item, idx, group);
          
          summary.appendChild(createEl('span', { class: 'drawer-title', text: titleText }));
          itemDrawer.appendChild(summary);

          const drawerContent = createEl('div', { class: 'drawer-content' });

          if (group.fields && group.fields.length > 0) {
            drawerContent.appendChild(renderArrayAsTable([item], { ...group, service: serviceName }, ctx, depth + 1));
          }

          if (Array.isArray(group.groups)) {
            group.groups.forEach(sub => {
              renderGroupBody(sub, data, drawerContent, {
                sourceObj: item,
                serviceName,
                inCard: false,
                featureLoop
              }, depth + 1);
            });
          }

          itemDrawer.appendChild(drawerContent);
          itemsFragment.appendChild(itemDrawer);
        } else {
          const itemCard = createEl('div', { class: 'card item-card' });

          if (group.showArrayTitle !== false) {
            const titleText = getItemTitle(item, idx, group);
            itemCard.appendChild(createEl('h4', { text: titleText }));
          }

          if (group.fields && group.fields.length > 0) {
            itemCard.appendChild(renderArrayAsTable([item], { ...group, service: serviceName }, ctx, depth + 1));
          }

          if (Array.isArray(group.groups)) {
            group.groups.forEach(sub => {
              renderGroupBody(sub, data, itemCard, {
                sourceObj: item,
                serviceName,
                inCard: false,
                featureLoop
              }, depth + 1);
            });
          }

          itemsFragment.appendChild(itemCard);
        }
      });

      wrapperCards.appendChild(itemsFragment);
      innerContainer.appendChild(wrapperCards);
      return;
    }

    let effectiveFields = group.fields;
    if ((!effectiveFields || effectiveFields.length === 0) && (!group.groups || group.groups.length === 0) && group.key && !group.content) {
      const targetObj = getValueByPath(localProps, group.key);
      if (targetObj && typeof targetObj === 'object' && !Array.isArray(targetObj)) {
        effectiveFields = Object.keys(targetObj);
      }
    }

    if (effectiveFields && effectiveFields.length > 0) {
      const useGrid = group.tableLayout === 'grid' || group.layout === 'grid' || context.sectionLayout === 'grid' || window.reportDisposition === 'grid';
      const tableEl = useGrid
        ? renderTableGridLayout(effectiveFields, localProps, group.key, serviceName, ctx, group, depth)
        : (group.tableLayout === 'column'
            ? renderTableColumnLayout(effectiveFields, localProps, group.key, serviceName, ctx)
            : renderTableRowLayout(effectiveFields, localProps, group.key, serviceName, ctx, group));

      innerContainer.appendChild(tableEl);
    }

    if (Array.isArray(group.groups)) {
      group.groups.forEach(sub => {
        renderGroupBody(sub, data, innerContainer, { sourceObj: localProps, serviceName, inCard: false, featureLoop, feature, sectionLayout: context.sectionLayout }, depth + 1);
      });
    }
  };

  const isFrameless = group.frameless === true || group.style === 'frameless';
  const isExpandable = group.expandable === true || (group.expanded === false && group.expandable !== false);
  if (isExpandable) {
    const d = createEl('details', { class: 'group-expandable' + (isFrameless ? ' group-frameless' : '') });
    if (group.expanded !== false) d.open = true;
    if (group.title) d.appendChild(createEl('summary', { text: group.title }));
    const rendered = renderInner(d);
    if (rendered !== false) container.appendChild(d);
  } else {
    const groupDiv = depth > 0 ? createEl('div', { class: 'sub-group' + (isFrameless ? ' group-frameless' : '') }) : container;
    if (isFrameless && depth === 0) {
      container.classList.add('group-frameless');
    }
    if (!inCard && group.showTitle !== false && group.title) {
      groupDiv.appendChild(createEl(depth > 0 ? 'h4' : 'h3', { text: group.title }));
    }
    renderInner(groupDiv);
    if (depth > 0 && groupDiv !== container) {
      container.appendChild(groupDiv);
    }
  }
}
