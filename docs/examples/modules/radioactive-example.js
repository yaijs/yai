/**
 * RadioActive uses the catalogue's existing YaiTabs/Yeh hooks. The module is imported only
 * after its fetched panel becomes active; it never owns a native event listener itself.
 */
export const mountRadioActiveExample = ({element, component}) => {
    const example = element?.querySelector?.('[data-radioactive-example]');
    if (!example || example.dataset.radioactiveMounted) return;
    example.dataset.radioactiveMounted = 'true';

    const input = example.querySelector('[data-input="radioactiveInput"]');
    const output = example.querySelector('.radioactive-output');
    const nestedOutput = example.querySelector('.radioactive-nested-output');
    const log = example.querySelector('.radioactive-log');

    const belongsToExample = target => target?.closest?.('[data-radioactive-example]') === example;
    const timestamp = () => new Date().toLocaleTimeString('en', {
        hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    const writeLog = (type, message) => {
        if (!log) return;
        const line = document.createElement('div');
        const time = document.createElement('span');
        const info = document.createElement('span');
        line.className = 'line';
        time.className = 't';
        info.className = 'info';
        time.textContent = timestamp();
        info.textContent = `${type} · ${message}`;
        line.append(time, document.createTextNode(' '), info);
        log.prepend(line);
        while (log.children.length > 30) log.lastElementChild?.remove();
    };
    const renderValue = (type, target) => {
        const source = target.dataset.radioSource || 'user';
        const value = target.value || 'empty value';
        output.textContent = `${type}: “${value}” (${source}).`;
        writeLog(type, `${source} → ${value}`);
    };

    component
        .hook('eventClick', ({target, action}) => {
            if (!belongsToExample(target)) return;

            if (action === 'radioDispatch' && input) {
                const type = target.dataset.radioEvent;
                if (type !== 'input' && type !== 'change') return;
                input.value = target.dataset.radioValue || '';
                input.dataset.radioSource = 'programmatic';
                input.dispatchEvent(new Event(type, {bubbles: true, cancelable: true}));
                delete input.dataset.radioSource;
                return;
            }

            if (action === 'radioNested') {
                nestedOutput.textContent = `Resolved ${target.tagName.toLowerCase()}[data-click="radioNested"] from its nested SVG.`;
                writeLog('click', 'nested SVG resolved to its declared button');
            }
        })
        .hook('eventInput', ({target, action}) => {
            if (!belongsToExample(target) || action !== 'radioactiveInput') return;
            renderValue('input', target);
        })
        .hook('eventChange', ({target, action}) => {
            if (!belongsToExample(target) || action !== 'radioactiveChange') return;
            renderValue('change', target);
        });
};
