/** Labels for the imperative row editors. Wrappers keep desktop grid placement unchanged. */
export function labelRowFields(row: HTMLElement, fields: Record<string, string>): void {
  for (const [selector, text] of Object.entries(fields)) {
    const element = row.querySelector<HTMLElement>(selector);
    if (!element || element.closest('.row-field')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'row-field';
    const control = element.matches('input, select, textarea') ? element : element.querySelector<HTMLElement>('input:not([type="hidden"]), select');
    const label = document.createElement(control ? 'label' : 'span');
    label.className = 'row-field-label';
    label.textContent = text;
    if (control) {
      control.id ||= `${row.id}-${Object.keys(fields).indexOf(selector)}-field`;
      label.setAttribute('for', control.id);
    }
    element.before(wrapper);
    wrapper.append(label, element);
  }
  row.querySelectorAll<HTMLButtonElement>('button[class*="delete-"]').forEach(button => {
    button.setAttribute('aria-label', button.title || 'Retirer cette ligne');
  });
}
