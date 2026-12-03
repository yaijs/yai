/** Mount the dynamically imported Hooks example without adding native listeners. */
export const mountHooksExample = ({element, component}) => {
    const example = element.querySelector('[data-hooks-example]');
    if (!example || example.dataset.hooksMounted) return;
    example.dataset.hooksMounted = 'true';

    const output = example.querySelector('.hook-output');
    const show = message => { output.textContent = message; };
    const belongsToExample = target => target?.closest?.('[data-hooks-example]') === example;

    component
        .hook('eventClick', ({target, action}) => {
            if (!belongsToExample(target) || action !== 'showMessage') return;
            show('eventClick: the delegated click hook handled “showMessage”.');
        })
        .hook('eventInput', ({target, action, container}) => {
            if (!belongsToExample(target) || action !== 'search') return;
            show(`eventInput: “${target.value}” (scoped to ${container.dataset.refPath}).`);
        })
        .hook('eventSubmit', ({event, target, action}) => {
            if (!belongsToExample(target) || action !== 'saveExample') return;
            event.preventDefault();
            show('eventSubmit: default form submission prevented for this declared action.');
        });

    show('Module mounted on demand. Try the controls.');
};
