import { expect, it } from 'vitest';
import {
  DIAGNOSTICS,
  EXIT_CODES,
  GavetaError,
  diagnosticCodes,
  exitCodeFor,
  formatDiagnostic,
  isDiagnosticCode,
  isErrorCode,
  isWarningCode,
} from './index.ts';

const expected = {
  E_ARG_INVALID: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'El argumento falta o está fuera de rango.',
    hint: 'Consulta gaveta guide para ver los valores que admite el comando.',
  },
  E_VAULT_NOT_FOUND: {
    severity: 'error',
    exitCode: 4,
    escalatesToError: false,
    message: 'No se ha encontrado un vault.',
    hint: 'Indica --vault, define GAVETA_VAULT o sitúate en un directorio que contenga .gaveta/.',
  },
  E_REF_NOT_FOUND: {
    severity: 'error',
    exitCode: 4,
    escalatesToError: false,
    message: 'No hay ninguna nota que coincida con esa referencia.',
    hint: 'Comprueba el id, la ruta o el título, o busca con gaveta search.',
  },
  E_REF_AMBIGUOUS: {
    severity: 'error',
    exitCode: 4,
    escalatesToError: false,
    message: 'El título o el alias coincide con varias notas.',
    hint: 'Usa el id o la ruta. Los candidatos están en details.candidates.',
  },
  E_LINK_UNRESOLVED: {
    severity: 'error',
    exitCode: 4,
    escalatesToError: false,
    message: "No existe '{title}'.",
    hint: "¿Quisiste decir '{suggestion}'?",
  },
  E_LINK_BROKEN: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'El enlace apunta a un id que no existe en el vault.',
    hint: 'Corrige data-g-to o crea la nota destino. gaveta doctor --fix no repara enlaces rotos.',
  },
  E_META_MISSING: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'Falta un metadato obligatorio.',
    hint: 'La nota necesita title, gaveta:id, gaveta:type y gaveta:created.',
  },
  E_ID_DUPLICATE: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'Hay dos archivos con el mismo gaveta:id.',
    hint: 'gaveta doctor lista los dos. Deja un único archivo con ese id.',
  },
  E_HTML_INVALID: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'El HTML no se puede interpretar o tiene un elemento fuera del contrato.',
    hint: 'Consulta los elementos permitidos con gaveta guide.',
  },
  E_TYPE_STRUCTURE: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La estructura no corresponde al tipo de la nota.',
    hint: 'Una nota slides necesita al menos un section.slide; una nota doc, un article; una nota todo, un ul.tasks; dashboard, design y artifact tienen reglas propias (gaveta guide).',
  },
  E_ARTIFACT_SANDBOX: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'El iframe del artefacto no usa el sandbox permitido.',
    hint: 'Solo se admite sandbox="allow-scripts", sin allow-same-origin ni otras banderas.',
  },
  E_ARTIFACT_CSP: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La política CSP del srcdoc del artefacto no coincide con la nota.',
    hint: 'Vuelve a importar con --allow-cdn o quita los scripts remotos del HTML original.',
  },
  E_ARTIFACT_IFRAME: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La nota artifact debe tener un único iframe con srcdoc y sin src.',
    hint: 'Los scripts van solo dentro del srcdoc; no añadas más iframes ni atributos distintos.',
  },
  E_AUTH_REQUIRED: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'Falta el token de sesión del servidor local.',
    hint: 'Usa la URL que imprime gaveta serve o la cabecera Authorization: Bearer <token>.',
  },
  E_ORIGIN_INVALID: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'La cabecera Origin o Host no coincide con este servidor.',
    hint: 'Solo se aceptan peticiones dirigidas a 127.0.0.1 en el puerto de esta sesión.',
  },
  E_TASK_INVALID: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La tarea tiene atributos incorrectos.',
    hint: 'data-g-due tiene que ser una fecha ISO 8601 y data-g-priority uno de low, medium o high.',
  },
  E_UNSAFE_SCRIPT: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La nota contiene un script, que no está permitido.',
    hint: 'Hay que quitarlo. Gaveta no ejecuta código dentro de las notas.',
  },
  E_UNSAFE_HANDLER: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La nota contiene un atributo de evento (on*), que no está permitido.',
    hint: 'Hay que quitar los atributos que empiezan por on.',
  },
  E_UNSAFE_URL: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La nota contiene una URL javascript:, que no está permitida.',
    hint: 'Hay que usar una ruta relativa o una URL https.',
  },
  E_UNSAFE_ELEMENT: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La nota contiene un elemento no permitido por seguridad.',
    hint: 'No se admiten iframe, object, embed, form ni base.',
  },
  E_PATH_OUTSIDE_VAULT: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'La ruta sale del vault.',
    hint: 'Hay que usar una ruta dentro del vault, sin .. ni enlaces simbólicos que salgan de él.',
  },
  E_CONFIG_INVALID: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'config.json no es válido: {detail}.',
    hint: 'Corrige .gaveta/config.json. Las claves desconocidas y los tipos incorrectos se rechazan.',
  },
  E_PATH_EXISTS: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'El destino ya existe.',
    hint: 'Hay que elegir otra ruta.',
  },
  E_SKILL_PATH: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'La ruta de instalación de la skill no es válida.',
    hint: 'No uses .. ni enlaces simbólicos que salgan del directorio del proyecto o del usuario.',
  },
  E_SKILL_MODIFIED: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'La skill instalada fue modificada manualmente.',
    hint: 'Vuelve a instalar con --force si quieres sobrescribirla.',
  },
  E_HAS_BACKLINKS: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La nota tiene enlaces entrantes y no se puede borrar.',
    hint: 'Revisa los afectados o repite el comando con --force para convertirlos en pendientes.',
  },
  E_CONFLICT: {
    severity: 'error',
    exitCode: 3,
    escalatesToError: false,
    message: 'La nota ha cambiado desde la última lectura.',
    hint: 'Hay que volver a leer la nota y reintentar con el hash actual en --if-match.',
  },
  E_IF_MATCH_REQUIRED: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'Falta el hash de la nota en If-Match.',
    hint: 'Lee la nota con gaveta read o la API de lectura y reenvía su hash en If-Match.',
  },
  E_SECTION_NOT_FOUND: {
    severity: 'error',
    exitCode: 4,
    escalatesToError: false,
    message: 'No hay ninguna sección con ese id.',
    hint: 'Usa gaveta read --as outline para ver los ids de sección.',
  },
  E_PATCH_NOT_FOUND: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'old_string del parche no aparece exactamente una vez en el ámbito.',
    hint: 'Vuelve a leer la nota (o la sección) y coincide el HTML byte a byte.',
  },
  E_PATCH_AMBIGUOUS: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'old_string del parche coincide más de una vez en el ámbito.',
    hint: 'Acota el ámbito con section_id o añade más contexto alrededor.',
  },
  E_TASK_NOT_FOUND: {
    severity: 'error',
    exitCode: 4,
    escalatesToError: false,
    message: 'No hay ninguna tarea con ese id en la nota.',
    hint: 'Usa gaveta todo list <ref> para ver los ids de tarea.',
  },
  W_LINK_PENDING: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se ha creado un enlace pendiente.',
    hint: 'Crea la nota que falta o elige una de las sugerencias por similitud.',
  },
  W_LINK_HREF_STALE: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'El href no coincide con data-g-to.',
    hint: 'Ejecuta gaveta doctor --fix para recalcular la ruta relativa.',
  },
  W_NOTE_ORPHAN: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'La nota no tiene enlaces entrantes ni salientes.',
    hint: 'Enlázala con otra nota o bórrala si ya no hace falta.',
  },
  W_THEME_HREF: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'La ruta del tema no corresponde a la profundidad de la nota.',
    hint: 'Ejecuta gaveta doctor --fix para apuntar al tema con la ruta relativa correcta.',
  },
  W_MERMAID_ASSET_MISSING: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Faltan los scripts de Mermaid en .gaveta/ del vault.',
    hint: 'Ejecuta gaveta init en el vault o copia mermaid.min.js y mermaid-boot.js desde un vault nuevo.',
  },
  W_EMBED_CYCLE: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Transclusión detenida: la nota {targetId} ya está en la cadena de embeds.',
    hint: 'Elimina la referencia circular en gaveta-embed.',
  },
  W_EMBED_DEPTH: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se alcanzó el límite de profundidad de transclusión.',
    hint: 'Reduce el número de gaveta-embed anidados.',
  },
  W_EMBED_TARGET_MISSING: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'No se encontró la nota de transclusión {targetId}.',
    hint: 'Corrige data-g-to o restaura la nota destino.',
  },
  W_EMBED_SECTION_MISSING: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'No se encontró la sección {sectionId} en la nota embebida.',
    hint: 'Corrige data-g-section o añade la sección en la nota destino.',
  },
  W_REL_UNKNOWN: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: true,
    message: 'El rel no está en el vocabulario del vault.',
    hint: 'Añádelo a la configuración o usa uno de los sugeridos. Con rel.strict esto pasa a ser un error.',
  },
  W_REMOTE_RESOURCE: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se ha bloqueado un recurso remoto.',
    hint: 'Se puede descargar con --fetch-assets o permitir el dominio en remoteAllowlist.',
  },
  W_INLINE_STYLE_REMOVED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se han eliminado {count} estilos en línea.',
    hint: 'El aspecto lo pone el tema del vault, no el atributo style.',
  },
  W_CLAUDE_DROPPED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se ha omitido contenido del HTML de Claude ({detail}).',
    hint: 'Scripts, estilos en línea y etiquetas fuera del contrato no se conservan en tipos declarativos.',
  },
  W_CLASS_REMOVED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se han eliminado {count} clases fuera del contrato.',
    hint: 'Solo se conservan las clases del contrato.',
  },
  W_UNSAFE_REMOVED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se ha eliminado contenido inseguro al guardar.',
    hint: 'El archivo guardado ya no lo contiene.',
  },
  E_IMPORT_PARSE: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'No se ha podido interpretar el Markdown.',
    hint: 'Revisa el front matter YAML y la sintaxis del archivo.',
  },
  E_IMPORT_ABORTED: {
    severity: 'error',
    exitCode: 2,
    escalatesToError: false,
    message: 'La importación se ha abortado y no se ha escrito nada.',
    hint: 'Corrige el error o usa --continue-on-error.',
  },
  W_IMPORT_UNSUPPORTED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Hay sintaxis Markdown sin equivalente en el contrato.',
    hint: 'Se ha conservado como bloque HTML.',
  },
  W_IMPORT_SKIPPED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Se ha omitido un archivo.',
    hint: 'Es el resultado de --on-conflict skip o de --exclude.',
  },
  W_EXPORT_LOSSY: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Parte de la nota no se puede representar en Markdown y se ha degradado.',
    hint: 'La salida JSON lista, por archivo, qué se ha degradado.',
  },
  E_RUNTIME_UNSUPPORTED: {
    severity: 'error',
    exitCode: 5,
    escalatesToError: false,
    message:
      'Este entorno no es compatible: Node {version} detectado; se requiere Node {minimum} o superior.',
    hint: 'Instala una versión reciente de Node (por ejemplo `nvm install 22` o `brew install node`) y vuelve a ejecutar gaveta.',
  },
  E_INDEX_CORRUPT: {
    severity: 'error',
    exitCode: 5,
    escalatesToError: false,
    message: 'El índice SQLite está dañado y no se ha podido rehacer.',
    hint: 'Borra .gaveta/index.sqlite y ejecuta gaveta reindex. Los archivos de las notas no cambian.',
  },
  E_UPDATE_DIRTY: {
    severity: 'error',
    exitCode: 3,
    escalatesToError: false,
    message: 'El checkout de git tiene cambios sin confirmar.',
    hint: 'Confirma o descarta los cambios locales antes de ejecutar gaveta update.',
  },
  E_UPDATE_BRANCH: {
    severity: 'error',
    exitCode: 3,
    escalatesToError: false,
    message: 'El checkout de git no está en la rama main.',
    hint: 'Cambia a main (git switch main) y vuelve a intentar gaveta update.',
  },
  E_UPDATE_NOT_FAST_FORWARD: {
    severity: 'error',
    exitCode: 3,
    escalatesToError: false,
    message: 'La actualización requeriría un merge que no es fast-forward.',
    hint: 'Haz un rebase o merge manual en el checkout de git; gaveta update nunca fuerza ni resetea.',
  },
  E_UPDATE_REMOTE: {
    severity: 'error',
    exitCode: 3,
    escalatesToError: false,
    message: 'El remoto origin no apunta al repositorio oficial de Gaveta.',
    hint: 'Configura origin con la URL de github.com/antonioaren/gaveta antes de actualizar.',
  },
  E_UPDATE_FAILED: {
    severity: 'error',
    exitCode: 5,
    escalatesToError: false,
    message: 'No se ha podido completar la actualización desde git.',
    hint: 'Comprueba que git y pnpm funcionan en el checkout y vuelve a intentarlo.',
  },
  E_UPDATE_UNSUPPORTED: {
    severity: 'error',
    exitCode: 1,
    escalatesToError: false,
    message: 'Este método de instalación no admite gaveta update automático.',
    hint: 'Sigue las instrucciones manuales que muestra el comando o consulta el README.',
  },
  W_INDEX_RECOVERED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'El índice estaba dañado o era incompatible y se ha creado de nuevo.',
    hint: 'Los archivos no se han modificado. gaveta reindex lo vuelve a llenar.',
  },
  W_SKILL_OUTDATED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'La skill instalada es más antigua que esta versión de la CLI.',
    hint: 'Ejecuta gaveta skill install para actualizarla.',
  },
  W_VAULT_ASSET_MODIFIED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Un archivo de .gaveta/ difiere del tema incluido en la CLI y no se ha sobrescrito.',
    hint: 'Copia manualmente los cambios que quieras del tema nuevo o restaura el archivo por defecto.',
  },
  W_VAULT_ASSETS_OUTDATED: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'Los assets de .gaveta/ son más antiguos que esta versión de la CLI.',
    hint: 'Ejecuta gaveta update dentro del vault o gaveta init para refrescar theme.css sin tocar las notas.',
  },
  W_WEB_VIEWER_MISSING: {
    severity: 'warning',
    exitCode: null,
    escalatesToError: false,
    message: 'El visor web no está compilado; solo corre la API de lectura.',
    hint: 'En la raíz del repositorio ejecuta `pnpm build:web` y vuelve a arrancar gaveta serve.',
  },
} as const;

it('lists every stable code in catalog order with metadata', () => {
  expect(diagnosticCodes()).toEqual(Object.keys(expected));
  for (const code of diagnosticCodes()) {
    const spec = expected[code];
    expect(DIAGNOSTICS[code]).toEqual({
      severity: spec.severity,
      exitCode: spec.exitCode,
      escalatesToError: spec.escalatesToError,
    });
  }
});

it('formats diagnostics in English when a locale is passed', () => {
  expect(formatDiagnostic('E_VAULT_NOT_FOUND', {}, 'en').message).toBe('No vault was found.');
  expect(formatDiagnostic('E_ARG_INVALID', {}, 'en').message).toBe(
    'The argument is missing or out of range.',
  );
});

it('keeps the CLI exit codes from the contract', () => {
  expect(EXIT_CODES).toEqual({
    ok: 0,
    usage: 1,
    validation: 2,
    conflict: 3,
    notFound: 4,
    internal: 5,
  });
});

it('treats only real catalog codes as diagnostics', () => {
  expect(isDiagnosticCode('E_CONFLICT')).toBe(true);
  expect(isDiagnosticCode('W_LINK_PENDING')).toBe(true);
  expect(isDiagnosticCode('E_NOT_A_CODE')).toBe(false);
  expect(isDiagnosticCode('toString')).toBe(false);
  expect(isDiagnosticCode('constructor')).toBe(false);
  expect(isErrorCode('E_TASK_INVALID')).toBe(true);
  expect(isErrorCode('W_EXPORT_LOSSY')).toBe(false);
  expect(isWarningCode('W_REL_UNKNOWN')).toBe(true);
  expect(isWarningCode('E_HTML_INVALID')).toBe(false);
});

it('maps exit codes and escalates an unknown rel only when the vault is strict', () => {
  expect(exitCodeFor('E_ARG_INVALID')).toBe(EXIT_CODES.usage);
  expect(exitCodeFor('E_PATH_OUTSIDE_VAULT')).toBe(EXIT_CODES.usage);
  expect(exitCodeFor('E_HTML_INVALID')).toBe(EXIT_CODES.validation);
  expect(exitCodeFor('E_CONFLICT')).toBe(EXIT_CODES.conflict);
  expect(exitCodeFor('E_REF_NOT_FOUND')).toBe(EXIT_CODES.notFound);
  expect(exitCodeFor('E_REF_AMBIGUOUS')).toBe(EXIT_CODES.notFound);
  expect(exitCodeFor('E_LINK_UNRESOLVED')).toBe(EXIT_CODES.notFound);
  expect(exitCodeFor('E_VAULT_NOT_FOUND')).toBe(EXIT_CODES.notFound);
  expect(exitCodeFor('W_LINK_PENDING')).toBeNull();
  expect(exitCodeFor('W_REL_UNKNOWN')).toBeNull();
  expect(exitCodeFor('W_REL_UNKNOWN', { strictRel: true })).toBe(EXIT_CODES.validation);
  expect(exitCodeFor('W_LINK_PENDING', { strictRel: true })).toBeNull();
  expect(exitCodeFor('E_CONFLICT', { strictRel: true })).toBe(EXIT_CODES.conflict);
  expect(exitCodeFor('E_RUNTIME_UNSUPPORTED')).toBe(EXIT_CODES.internal);
  expect(exitCodeFor('E_INDEX_CORRUPT')).toBe(EXIT_CODES.internal);
  expect(exitCodeFor('W_INDEX_RECOVERED')).toBeNull();
});

it('fills the message templates used by the CLI contract', () => {
  expect(
    formatDiagnostic('E_LINK_UNRESOLVED', { title: 'Roadmap', suggestion: 'Gaveta roadmap' }),
  ).toEqual({
    message: "No existe 'Roadmap'.",
    hint: "¿Quisiste decir 'Gaveta roadmap'?",
  });
  expect(formatDiagnostic('W_INLINE_STYLE_REMOVED', { count: 2 })).toEqual({
    message: 'Se han eliminado 2 estilos en línea.',
    hint: 'El aspecto lo pone el tema del vault, no el atributo style.',
  });
  expect(formatDiagnostic('E_META_MISSING')).toEqual({
    message: expected.E_META_MISSING.message,
    hint: expected.E_META_MISSING.hint,
  });
  expect(formatDiagnostic('E_LINK_UNRESOLVED', { title: 'Roadmap' }).hint).toBe(
    "¿Quisiste decir '{suggestion}'?",
  );
  expect(formatDiagnostic('E_CONFIG_INVALID', { detail: 'no es JSON' })).toEqual({
    message: 'config.json no es válido: no es JSON.',
    hint: expected.E_CONFIG_INVALID.hint,
  });
});

it('builds a GavetaError from the catalog', () => {
  const error = new GavetaError('E_VAULT_NOT_FOUND');
  expect(error).toBeInstanceOf(Error);
  expect(error.name).toBe('GavetaError');
  expect(error.code).toBe('E_VAULT_NOT_FOUND');
  expect(error.message).toBe(expected.E_VAULT_NOT_FOUND.message);
  expect(error.hint).toBe(expected.E_VAULT_NOT_FOUND.hint);
});
