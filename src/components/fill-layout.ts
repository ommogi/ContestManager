/**
 * Tablas que caben en la tarjeta principal (escritorio, `lg`).
 *
 * El contenido de cada página vive en un contenedor con scroll propio. Para que una tabla no lo haga
 * crecer, la página (`fillPage`) toma su alto y cada envoltorio hasta la tabla (`fillChain`) pasa a ser
 * una columna flexible que reparte el alto restante. Solo se activa si dentro hay un bloque con
 * `data-fill` (un `Panel` con `fill`): sin tabla (p. ej. un estado vacío) la página se comporta como
 * siempre. Los demás hijos no encogen; la tabla toma lo que sobra y pagina según su alto.
 */
export const fillChain =
  "lg:has-[[data-fill]]:flex lg:has-[[data-fill]]:min-h-0 lg:has-[[data-fill]]:flex-1 lg:has-[[data-fill]]:flex-col lg:has-[[data-fill]]:*:shrink-0";

/** Raíz de una página con tabla: además ocupa el alto del área de contenido. */
export const fillPage = `${fillChain} lg:has-[[data-fill]]:h-full`;
