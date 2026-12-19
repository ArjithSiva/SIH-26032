/**
 * Interpolates {paramName} placeholders in a translated string template.
 * Uses split/join rather than regex so replacement values containing `$`
 * are inserted literally.
 */
export function interpolateTemplate(template, params) {
  if (!params || typeof template !== 'string') return template;
  return Object.keys(params).reduce(
    (str, k) => str.split(`{${k}}`).join(params[k]),
    template
  );
}
