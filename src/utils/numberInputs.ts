/**
 * Quita los ceros a la izquierda de los campos numéricos mientras se escribe: si el campo tenía 0 y se
 * escribe 5, el navegador muestra «05» (React no lo corrige porque el número es el mismo). Escucha en
 * captura, antes que React, así React ya lee el valor limpio. «0», «0.5» y «0,5» no se tocan.
 */
export function stripLeadingZeros() {
  document.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || el.type !== 'number') return;
      const v = el.value;
      const clean = v.replace(/^(-?)0+(?=\d)/, '$1');
      if (clean !== v) el.value = clean;
    },
    true,
  );
}
